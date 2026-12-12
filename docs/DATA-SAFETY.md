# Data safety and recovery (Kantex only)

How a shop's data is protected, and what to do when something goes wrong. Everything here is on the Cloudflare free tier.

## Layers

| What can go wrong | What protects it |
|---|---|
| Tab closed, phone call, crash while taking an order | The new-order form is copied to the phone on every change (`src/orderDraft.ts`). Opening New order offers "Continue". Photos are not kept in the copy. |
| Slow network: Save tapped twice, or the answer is lost | The app makes the order id when the form opens. The server gives back the same order instead of a second one. |
| Two phones edit the same order | Each save says which version it started from (`baseUpdatedAt`). An older copy gets "changed on another phone" instead of overwriting. |
| A photo or logo deleted by mistake | Moved to `trash/` in R2 for 30 days, then emptied by the hourly job. |
| Bad data written, or a bug | **D1 Time Travel**: the whole database can go back to any minute of the last 7 days (free plan). |
| Older than 7 days, or one shop only | **Shop backups**: every shop is copied to R2 about once a day (`backups/<shopId>/<yyyy-mm-dd>.json.gz`) and kept 30 days. |

| Cloudflare account lost, locked, hacked, or a bucket deleted | **PC copy**: `scripts/pull-backup.mjs` downloads every shop's backup and every photo to Kunal's computer (and Google Drive). Kept forever. |
| Need to know what changed (a dispute, a mistake) | **History** (`audit_log`): every order, bill, status, photo, customer and staff change with old → new values. In backups too. |

Customers, orders and staff are never deleted by the app (orders get cancelled; staff are set inactive). Each shop sees "Your data is backed up safely. Last copy: …" in Settings.

## The PC copy (do this every day; it takes a minute)

One-time setup on Kunal's PC:
1. Make the admin secret long: `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`. Store it with `npx wrangler secret put ADMIN_SECRET` (with Kunal's yes) and in a password manager. Never put it in the repo.
2. Make a file **outside** the project, e.g. `C:\Users\<you>\KantexBackups\run.cmd`:
   ```
   @echo off
   set KANTEX_URL=https://<the app's address>
   set KANTEX_ADMIN_SECRET=<the secret>
   node "C:\Users\91997\OneDrive\Desktop\Projects\tailoring-system\scripts\pull-backup.mjs" "G:\My Drive\KantexBackups"
   ```
   The last part is the folder: a Google Drive folder gives a second copy off the PC as well. The PC needs a login password, because this file and the folder hold every shop's data.
3. Run it daily by itself: `schtasks /create /tn "Kantex backup" /tr "C:\Users\<you>\KantexBackups\run.cmd" /sc daily /st 21:00`.

What each run does:
- Asks for a fresh backup of every shop.
- Downloads new backups and new photos only.
- Opens every backup file to check it is whole.
- Writes `LAST-RUN.txt` with counts per shop and any problems.

Look at `LAST-RUN.txt` once a week. "the automatic backup is not running" means the hourly cron stopped: check Workers → shilai → Settings → Triggers, or the admin dashboard (`/#/admin`).

Add `--full-sql` once a week for a full database export as well (needs `npx wrangler login` on the PC).

**Restoring from the PC copy:**
- **Rows:** use step 2 below with the local `.json.gz` file instead of downloading it.
- **Photos:** `npx wrangler r2 object put kantex-tailor-photos/<key> --remote --file <local file>`, where the key is the file's path under the backup folder.

## Restore, from easiest

All of these are remote commands: run them only with Kunal's yes.

**1. Whole database, last 7 days** (undoes everything after that moment, for every shop):
```
npx wrangler d1 time-travel info kantex-tailor
npx wrangler d1 time-travel restore kantex-tailor --timestamp=2026-12-20T10:00:00+05:30
```

**2. One shop from its backup** (puts its rows back as they were; newer rows stay):
```
npx wrangler r2 object get kantex-tailor-photos/backups/<shopId>/<yyyy-mm-dd>.json.gz --remote --file backup.json.gz
node scripts/restore-backup.mjs backup.json.gz > restore.sql      # prints the row counts; changes nothing
npx wrangler d1 execute kantex-tailor --remote --file restore.sql
```

**3. A deleted photo:** list `trash/shops/<shopId>/` in R2 (dashboard or `wrangler r2 object get`). Each object carries `photoId`, `orderId` and `deletedAt`. Copy it back to its old key (without `trash/`). Then re-add its `order_photos` row from a backup taken before the delete.

## Before the first deploy
- Apply migrations `0006`–`0010` remotely.
- Set a long `ADMIN_SECRET` (above) and include `/api/admin/*` in the rate limiting rule.
- The hourly cron (`wrangler.jsonc` → `triggers`) starts with the deploy.
- In the Cloudflare dashboard (free): turn on **Always Use HTTPS**. Add one **rate limiting rule** for `/api/auth/*`, for example 20 requests a minute per IP. The app already locks a phone after 5 wrong PINs; the rule slows down guessing across many phones and bulk sign-ups.
- Once a month: download one backup and run step 2's middle command on it, to see that backups are being made and can be read.
