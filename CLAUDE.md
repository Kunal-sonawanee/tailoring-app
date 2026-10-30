# The Stitch Art — tailoring register

Phone-first web app that replaces a ladies' tailor's paper register (Nashik). The user is the shop owner: non-technical, limited literacy, Marathi first, low/mid Android phone on slow 3G/4G. Product owner: Kunal (Kantex Technologies).

## Working rules
- Work in phases (see `PROGRESS.md`). After each phase: `npm test`, `npm run build`, update `PROGRESS.md`, commit, **stop** and summarise + what to test on the phone.
- Ask before adding any dependency.
- Never run destructive or remote commands without Kunal's explicit "yes" in chat: `--remote` migrations/executes, `wrangler deploy`, deleting data. Local DB commands are fine.
- No secrets in the repo: `.dev.vars` locally, `wrangler secret` remotely.
- Boring, simple code. One person must be able to maintain it.

## Stack
Cloudflare Workers (one Worker) + Workers Static Assets · Hono · D1 + Drizzle (migrations in `/migrations`, applied by wrangler) · Zod in `shared/` · React 19 + Vite + Tailwind v4 + React Router + TanStack Query · `@cloudflare/vite-plugin` (one dev server for Worker + app) · Vitest via `@cloudflare/vitest-plugin` (tests run in workerd with a real D1) · ULIDs via `ulidx` · lucide-react icons · @fontsource Noto Sans + Noto Sans Devanagari. Node 22.18+.

## Layout
- `worker/` — Hono API under `/api`. `db/schema.ts` (Drizzle), `auth/` (PBKDF2 PIN, sessions, lockout), `routes/`, `cleanup.ts` (nightly cron).
- `shared/` — code used by both sides: Zod schemas + API types, IST dates, fraction parsing, phone, money, search, WhatsApp text. **No platform code here.** Keep `zod` out of anything the client imports at runtime (client imports only types from `schemas.ts`).
- `src/` — React app. `i18n/{en,mr,hi}.ts` dictionaries, `screens/`, `components/`, `api/hooks.ts`.
- `seed/garments.sql` (shop + garment types, all envs), `seed/dev.sql` (demo data, never production).
- `test/` — Vitest. `helpers.ts` seeds shops A and B.

## Commands
```
npm run dev                 # app + API on http://localhost:5173
npm test                    # all tests
npm run build               # typecheck + build
npm run db:generate         # SQL migration from worker/db/schema.ts changes
npm run db:migrate:local    # apply migrations to local D1
npm run db:seed:local       # garments + demo data
npm run db:reset:local      # wipe local D1, migrate, seed
npm run set-pin -- --target local --user usr_owner --pin 1234
npm run deploy:preview      # staging Worker (needs Kunal's yes)
```

## Conventions (domain rules — get these right)
- **Every table except `shops` has `shop_id`; every query filters by `c.var.auth.shopId`.** Add a case to `test/isolation.test.ts` for every new route.
- IDs: ULIDs made on the client. Writes are `PUT /api/<thing>/:id` and safe to repeat (needed for the Phase 3 offline outbox).
- Time: timestamps = UTC ms integers. "Today/late/due" = **IST** via `shared/dates.ts` (`todayIST()`), never `new Date().toISOString()`. `due_date` is `YYYY-MM-DD` IST.
- Digits: always 0–9. Format with `en-IN` / `-u-nu-latn`. Never write Devanagari digits in dictionaries (a test checks).
- Money: whole rupees (integer), `formatMoney()` → `₹1,250`.
- Measurements: inches, `parseMeasure()` accepts `14½`, `14 1/2`, `14.25`; range 0–80 warns, never blocks. **Never overwrite** a measurement — every save is a new row.
- Phone: stored as `91XXXXXXXXXX` or null. Duplicate phone = warning only.
- Garment fields are data (`garment_types.fields_json`); field `key`s never change, labels can.
- Privacy: no analytics/third-party scripts; no personal data in URLs or logs (search is POST). `onError` logs only route + error name.
- UI: icon **and** text on every button; colour **and** word for every status; tap targets ≥ 48px; body ≥ 17px, numbers ≥ 22px; works at 360px wide.
- i18n: add every string to `en.ts` first, then `mr.ts` and `hi.ts` (TypeScript enforces all keys).

## Gotchas
- Workers caps PBKDF2 at 100,000 iterations — that's what we use.
- A `postcss.config.mjs` exists in the parent `Projects/` folder; `vite.config.ts` sets `css.postcss: {}` so it's ignored.
- With the Vite plugin, the Wrangler environment is chosen at **build** time: `CLOUDFLARE_ENV=staging vite build` (see `scripts/deploy-preview.mjs`).
- `npm install` on npm 12 blocks install scripts: `esbuild` and `workerd` are approved via `npm install-scripts approve`.
- On Windows Git Bash, Devanagari in curl command-line args gets mangled; send JSON from a UTF-8 file instead.
