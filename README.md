# Kantex Tailor

Phone-first app that replaces a tailoring shop's paper register: customers, measurements, orders, due dates and payments. Built by Kantex Technologies.

- Spec (source of truth): [`Kantex Tailor — v1 Build Spec.md`](Kantex%20Tailor%20—%20v1%20Build%20Spec.md)
- Context for Claude Code and commands: [`CLAUDE.md`](CLAUDE.md)
- Change log: [`docs/CHANGELOG.md`](docs/CHANGELOG.md)

## Run locally
```
npm install
cp .dev.vars.example .dev.vars   # set ADMIN_SECRET
npm run db:migrate:local
npm run dev                      # http://localhost:5173
```

## Admin (Kantex only)
PIN reset and plan changes, with `Authorization: Bearer $ADMIN_SECRET`:
```
POST /api/admin/reset-pin  {"phone":"98XXXXXXXX","pin":"1234"}
POST /api/admin/set-plan   {"phone":"98XXXXXXXX","plan":"active","paidUntil":"2027-01-10T00:00:00Z"}
```
