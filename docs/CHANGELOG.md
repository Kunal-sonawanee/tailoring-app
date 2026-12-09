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

## 9 Dec 2026: responsive layout + visual refresh
- **Responsive:** phones keep the bottom bar; tablets (768 px+) get an icon rail on the left; laptops (1024 px+) a full side menu with the shop logo and a "+ Order" button. Content widens to 1152 px with grids: stat tiles 2→3→6 across, order and customer lists in 2–3 columns, and the order page / order form get a sticky side column (summary, money, Save) beside the garments. Forms and Settings stay one readable column. Installed app may rotate (`orientation: any`).
- **Look:** violet + gold thread from the app icon, violet-tinted greys (`src/index.css` tokens), cards with soft shadows, Home header with logo, greeting and the two main buttons, stat tiles with icons, segmented controls, status chips with a dot, customer avatars (initials), empty states, skeleton loading, sign-in screens with a brand panel. Order rows give the customer name the full width on phones.
- No new dependencies; no logic changes. 75 tests.

## 9 Dec 2026: bill / invoice
- Order page → "बिल" (shown when the shop uses payments and the order has a total) opens `/orders/:id/invoice`: shop logo, name, address, phone; bill no. = order no.; bill date (today, IST) and order date; customer; garments with quantities; total, advance, balance or "Paid in full"; thank-you line.
- **Print / PDF** uses the phone's own print (Save as PDF); print CSS shows only the bill on A4. **WhatsApp** sends the same bill as text to the customer (wa.me, free). No new dependencies.
- `/me` now includes the shop phone. Prices stay per order (not per garment), so the bill has one total. 79 tests.

## 9 Dec 2026: measurements saved per cloth, clothes pop-up, 1001A numbers, search by mobile
- **Measurements save themselves to the customer, per cloth** (migration `0005_garment_measurements`: `customers.garment_measurements`, JSON keyed by garment, e.g. `blouse`, `kurti`, `custom:<name>`). Saving an order stores each garment's measurements on the customer; the next order of that cloth fills them in. Editing an old order saves only the garments whose measurements changed, so newer measurements are not overwritten. The customer page shows one tab per cloth (✓ = saved) and saves that cloth only. The old single measurement set stays as a fallback. The "save to customer" checkbox is gone (it is always on).
- **Clothes pop-up:** after picking the customer, one pop-up shows all clothes with − / + counts; "Add N clothes" makes one card per cloth (quantity = count), prefilled. Cards fold (one open at a time); the cloth type is changed from the card header. A new customer can be created inside the order form.
- **Item numbers:** each garment gets a letter (A, B, … Z, AA) given by the server and never changed; shown as 1001A, 1001B on the order page, form and bill. Old orders get letters in order.
- **Search:** customers by name, mobile (any 3+ digits; +91 / 0 ignored) or order number; orders by `1001` or `1001B`.
- 92 tests.
