# Changelog

## 18 Nov 2026
- Requirements written: `docs/SPEC.md` v0.1. Project context: `CLAUDE.md`. No code yet.

## 7 Dec 2026 — v1 Day 1 (spec build plan step 1)
- New source of truth: `Kantex Tailor — v1 Build Spec.md`; `docs/SPEC.md` marked superseded, `CLAUDE.md` rewritten.
- Fresh scaffold (React + Vite + Tailwind, one Worker + Hono, D1 + Drizzle, R2 binding, Zod, react-i18next). Migration `0000_init` = the spec's 6 tables.
- Sign-up / login / logout, PBKDF2 PINs, 30-day hashed sessions, 5-wrong-PIN lock, tenancy middleware, read-only lock (402) after trial, admin routes (PIN reset, set plan). Screens: login, sign-up, shop details, placeholder Home. 32 tests.

## 7 Dec 2026 — v1 Day 2 (spec build plan step 2)
- Customers: add / edit / search (name or phone), Call + WhatsApp buttons, master measurements edited in place with "Updated on".
- 6 garment templates in `shared/garments.ts` (fields + design chips, Marathi + English labels).
- Orders: form (customer search or inline add → garment → design chips → prefilled measurements → +3/+7/+10 due chips → total/advance → More: qty, photos, notes), measurement snapshot + optional save-back to master, per-shop order no. from 1001 in one D1 batch, edit, status steps (forward / back one / cancel) with ready_at / delivered_at.
- Photos: browser compression (1280 px, JPEG 0.7, ≤200 KB), private R2 at `shops/{shop}/orders/{order}/{uuid}.jpg`, max 4, served only after a shop check.
- Screens: Home (2 big buttons + latest orders), Orders (status filter + search), Customers, Settings. Bottom nav. 59 tests.

## 7 Dec 2026: order form rework (Kunal's pilot feedback; go-live moves to ~12 Dec)
- **Several garments in one order** (e.g. blouse + kurti): one order no., one bill, one due date, one status. Each garment keeps its own design, colour, measurements, sketch and fabric photos. Stored as `orders.items` JSON (migrations `0001_items`, `0002_drop_single_garment`; old rows copied into one item). Photos get `item_id`, max 4 per garment; removing a garment removes its photos.
- **Custom garment with a name** replaces "Other". Every design option also takes the tailor's own text ("स्वतःचे").
- **Design by picture:** many more neck / back / sleeve / fit / bottom styles, each drawn as a small line picture (`src/components/DesignArt.tsx`, no image files).
- **Drawing pad** (`DrawPad.tsx`, plain canvas, no package): pens, thin/thick, undo, clear, faint garment outline; saved as a sketch photo.
- **3D figure** (`src/three/`, three.js, loaded only when opened): plain white dress-form built from shapes (no model file). Tap neck / back / arm / body / legs → zooms in, shows those pictures + fabric colours; the garment on the figure changes with the choices; "Save as sketch" keeps a picture.
- **Measurements:** small figure beside the boxes; tapping a box lights where to measure, tapping a line jumps to its box.
- No "More" fold: sketch, fabric (photo + colour) and quantity are always shown; sections slide in on scroll.
- New dependency: `three` (+ `@types/three`), approved by Kunal. 62 tests.

## 7 Dec 2026: v1 Day 3, part 1 (dashboard, bell, WhatsApp)
- Home is now the spec's dashboard: bell with count, + Order / + Customer, Today / This week (Mon–Sun) / This month chips, six cards (Late, Due today, In progress, Ready not picked up, Delivered, Balance pending; balance hidden when payments are off), search (name, mobile, order #; any status), open orders sorted by colour then due date. `GET /api/dashboard?range=&q=`.
- Bell: Received/Stitching orders late or due within 2 days, late first; opens as a sheet. `GET /api/notifications`.
- WhatsApp: "ऑर्डर मिळाली" on Received and "तयार आहे" on Ready orders (order page button + icon on every list row). Spec's Marathi/English templates; garment list for multi-garment orders; balance line only when payments are on and balance > 0. The app opens the wa.me link itself (phones block links opened after a server wait) and `POST /api/orders/:id/whatsapp` records the tap → "Sent dd/mm/yyyy" and a ✓ on the row.
- 68 tests (dashboard counts, ranges, sorting, bell, WhatsApp stamp, isolation for the new routes).

## 9 Dec 2026: staff tags, fabric colour removed (Kunal's feedback)
- **Staff names** (new `staff` table, migration `0003_staff`). Owner adds/removes names in Settings → कारागीर; no staff logins yet (still v2). Each garment in an order gets "कोण शिवणार" (who stitches it); the name shows on the order page and in order lists, and the Orders screen filters by person (`GET /orders?staff=`). Removing someone only sets them inactive, so old orders keep the name. API: `GET/POST /staff`, `PATCH /staff/:id` (owner only). Tenancy cases added. 72 tests.
- **Fabric colour picker removed** (form, 3D view, order page, schema): the fabric/design photo carries the colour. Old orders' stored colour is ignored and dropped on the next edit. The 3D figure wears one neutral lavender.
- **Shop logo** (migration `0004_shop_logo`: `shops.logo_key`). Picked on the one-time Shop details screen, changeable in Settings, shown round next to the shop name on Home (first letter when none). Browser shrinks it to 512 px / ~80 KB JPEG; stored in private R2 at `shops/{shop}/logo/{uuid}.jpg`, old file deleted on replace. API: `GET/PUT/DELETE /shop/logo` (owner only for changes). 75 tests.
