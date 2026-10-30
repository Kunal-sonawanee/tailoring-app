# Progress

## Status
| Phase | State |
|---|---|
| 0 — Plan & scaffold | ✅ done (2026-10-30) |
| 1 — The register | ✅ code done, tests pass (2026-10-30) · ⏳ preview deploy blocked (see below) |
| 2 — Orders & money | not started |
| 3 — Reliability (PWA, offline outbox, export) | not started |
| 4 — Hardening & launch | not started |

## Phase 0 + 1: what was built
- Repo scaffold: Worker + Vite plugin, D1 migration `0000_init.sql` (all tables, including Phase 2's `orders`, `order_items` and `payments`), seeds, Vitest in workerd.
- PIN login: tap your name, then the PIN pad. 90-day HttpOnly session. Lockout is 5 wrong PINs per user (15 min), plus 30 wrong PINs per shop per hour.
- i18n: Marathi (default), Hindi and English, with a switch on the login screen and in Settings. Digits are always 0–9.
- Customers: create, edit, owner-only delete (soft delete, hard delete by cron after 30 days). Customer no. is suggested as max+1 and editable. Mobile is optional. A duplicate mobile shows a warning with an "Open" link, and saving is still allowed. Area chips come from areas already used.
- Search: name (Devanagari or Latin), any 4+ digits of the mobile, or customer no., with a 200 ms debounce. The search text is sent in a POST body.
- Measurements: an in-app keypad (digits, `.`, `¼ ½ ¾`, ⌫, Next) with the previous value in grey (tap to copy and move to the next field), "copy all last values", a range warning outside 0–80, partial sets allowed, a note, and a sticky Save. Every save is a new row. History lives on its own screen.
- Customer profile: Call and WhatsApp buttons, garment tabs, the latest set in a 2-column grid with the "taken on" date, History, and "Send to karigar" (formatted WhatsApp text).
- Tests (101): fraction parsing, IST midnight edges, phone, money and digits, search ranking, i18n completeness and digits, login and lockout, roles, idempotent PUTs, never-overwrite, nightly cleanup, and **shop isolation on every route**.

## Decisions taken (defaults, since the Phase 0 questions weren't answered)
- **Order items:** the schema has `orders` + `order_items`, so one order can hold several garments. Tell me if you want one garment per order instead.
- **Keypad:** the app's own keypad replaces the phone keyboard for measurements. The `+¼ +½ +¾` chips from the brief are covered by the `¼ ½ ¾` keys, which add a fraction to the current number.
- **Login:** tap your name, then enter the PIN. User names are visible on the login screen without logging in.
- **Mobile:** optional.
- **Hindi:** built in full.
- **Field order on New customer:** Name → Mobile → Area → No. (pre-filled) → Notes. This is faster, because the number rarely needs changing.
- **PBKDF2:** exactly 100,000 iterations (the Workers maximum).
- **Node:** 22.18+ instead of 20, because Node 20 reached end of life in April 2026 and `scripts/set-pin.ts` runs TypeScript directly.
- **Test package:** `@cloudflare/vitest-plugin` replaces the deprecated `@cloudflare/vitest-pool-workers` (same package, renamed).

## Open items / blocked
- **Preview deploy not done.** Cloudflare rejected the saved wrangler token from this machine's IP (error 9109). Kunal needs to `wrangler login`, create the staging D1 and say "yes" to deploy. Exact steps are in README → Preview deploy.
- Section 9 of the brief (register photo, who enters data, demo feedback) and `reference/prototype.html` are still missing. The field order follows the brief's table.
- Font weight files load only when a script is used. The client JS is 109 KB gzipped. Lighthouse will be checked in Phase 4.

## Next: Phase 2
Orders and payments API + screens, balance, status flow with a 10-second undo, home tiles (late / due today / ready) and the due list, and the WhatsApp "ready" message.
