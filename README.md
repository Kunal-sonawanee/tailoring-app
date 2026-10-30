# The Stitch Art — Tailoring Register

A phone-first app that replaces the paper measurement register at The Stitch Art (Nashik). Marathi / Hindi / English.

## Run it locally

Needs Node 22.18 or newer.

```bash
npm install
npm install-scripts approve esbuild workerd   # npm 12 blocks these by default; both are needed
npm run db:migrate:local
npm run db:seed:local
npm run dev
```

Open http://localhost:5173 and pick **मालक (Owner)**, PIN **1234**. The helper's PIN is **5678**. These demo PINs only exist in `seed/dev.sql`.

To try it on your phone over Wi-Fi, open the `Network:` URL that `npm run dev` prints. Plain `http://192.168…` drops Secure cookies, so first copy `.dev.vars.example` to `.dev.vars` and set `DEV_INSECURE_COOKIE=1`.

| Command | What it does |
|---|---|
| `npm run dev` | App + API with a local D1 database |
| `npm test` | All tests (they run inside the real Workers runtime) |
| `npm run build` | Typecheck + production build |
| `npm run db:migrate:local` | Apply `migrations/*.sql` to the local database |
| `npm run db:seed:local` | Load garment types + demo customers |
| `npm run db:reset:local` | Wipe the **local** database and reload it |
| `npm run db:generate` | After changing `worker/db/schema.ts`: create a new migration |
| `npm run set-pin -- --target local --user usr_owner --pin 4821` | Change a PIN (add `--name "…" --role staff` to create a user) |
| `npm run deploy:preview` | Deploy the **staging** Worker (separate database from production) |

## Preview deploy (staging)

Staging has its own D1 database, so demo data can never reach production.

1. `npx wrangler login`. If you see `code: 9109 "Cannot use the access token from location"`, your saved API token is IP-restricted: run `npx wrangler logout`, then log in again.
2. `npx wrangler d1 create stitch-art-staging`. Paste the printed `database_id` into `wrangler.jsonc` → `env.staging.d1_databases[0].database_id`.
3. Run `npm run db:migrate:staging`, then `npm run db:seed:staging` (demo data + demo PINs).
4. `npm run deploy:preview` → `https://stitch-art-staging.<your-subdomain>.workers.dev`
5. Before giving it to the client, change both PINs:
   `npm run set-pin -- --target staging --user usr_owner --pin <new>` (and the same for `usr_helper`).

Production (`stitch-art` Worker, `stitch-art` D1) is set up in Phase 4, only after explicit approval.

## Data safety and privacy

- **Backups.** D1 Time Travel can restore the database to any minute in the last 30 days: `npx wrangler d1 time-travel restore stitch-art --timestamp=<ISO time>`. This overwrites the current data, so it's a last resort. A manual JSON/CSV export comes in Settings (Phase 3).
- **Deleting a customer** hides them right away. A nightly job (03:00 IST) permanently removes them and all their measurements and orders after 30 days. Because of Time Travel, a deleted customer can still be restored from a backup for up to 30 more days.
- No analytics or third-party scripts. Search text is sent in POST bodies, never in URLs. Server logs record only the route and error type.
- PINs are hashed with PBKDF2-SHA256 (100,000 iterations, which is the Workers maximum) with a per-user salt. Sessions are random tokens, stored hashed. A user is locked out for 15 minutes after 5 wrong PINs, and the whole shop after 30 wrong PINs in an hour.

## Project docs
- `CLAUDE.md`: rules, conventions and gotchas for anyone (or any AI session) working on the code.
- `PROGRESS.md`: phase status and decisions.
