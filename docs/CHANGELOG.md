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

## 10 Dec 2026: Kunal's feedback: faster order form, required fields, bill picture/PDF, clothes setting, staff work
- **Own design in one tap:** the "Draw own" tile opens the drawing pad straight away. On Done the design is named by itself ("Meena – Front neck (own)", cut to 40 letters, name dropped first), and can be renamed or drawn again.
- **Required fields:** each cloth has must-fill measurements (marked *; blouse: length, shoulder, chest, waist; kurti adds hip; salwar: length, waist; pant adds seat; shirt: length, shoulder, chest, sleeve; custom: its name + at least one number). Due date (today or later on a new order) and Total (when payments are on) are required. Each cloth card shows "Complete" or "N to fill"; Save lists what is missing and jumps to it. Phones get a fixed Save bar with "N things left". Form steps are numbered 1–4 with ticks. Checked in the app only (the API still accepts old-style orders).
- **Calendar** for the due date (the +3/+7/+10 chips are gone); each day shows how many clothes are already due (`GET /due-load?month=`).
- **In-app pop-ups** replace every browser confirm, with rules: no edits on a cancelled order (API returns 409 too); a warning before editing a delivered one; cancelling shows any advance to return; removing a cloth says which measurements/photos go with it; changing a cloth type warns that its design is cleared; leaving the form or the drawing pad with unsaved work asks first; removing a staff member shows their unfinished pieces.
- **Bill:** "Send bill on WhatsApp" shares a bill picture through the phone's share sheet (fallback: saves it and opens the chat); "Download PDF" (one-page PDF written in the browser, `src/pdf.ts`); Print and "send as text" stay. No new dependencies.
- **Clothes you stitch** (migration `0006_shop_garments`: `shops.garments`): Ladies / Gents / Both on the setup screen, plus cloth-by-cloth switches in Settings. Only those show in the clothes pop-up, 3D view and customer measurement tabs; Custom is always there.
- **Home:** big "New order" button; date range moved to a small button in the corner, with Today / This week / This month / own dates (`range=custom&from=&to=`, up to a year; remembered on the phone).
- **Customers:** list shows order count and business (₹, cancelled left out); customer page shows Orders · Business · Due.
- **Staff screen** (`/staff`, from Settings): per person in pieces: in work, late, stitched & waiting, delivered, done this month, total; plus clothes not given to anyone. "See orders" opens Orders filtered to that person (`GET /staff/work`).
- Fixed: an impossible date like `2026-13-01` crashed date checks. 102 tests.
- **Own cloth names** (migration `0007_shop_custom_garments`: `shops.custom_garments`): Settings → Clothes you stitch → "Your own clothes": up to 3 names (e.g. Frock, Lehenga), no repeats. Each shows as its own ready-named tile in the clothes pop-up (a custom garment with that name, so its measurements save per name) and as a tab on the customer page. Plain "Custom" stays. Fixed: with many clothes the pop-up squeezed the tiles and hid the − / + counters. 103 tests.

## 10 Dec 2026: editable bill, own designs shown in their design tile
- **Bill can be edited** (Bill → Edit): a price per cloth (qty × rate), the cloth's name as printed, extra charges (quick chips: fall-pico, lining, padding, urgent, alteration; or any name), discount, advance and a note. Live totals. Without per-cloth prices there is one total for everything. Saving (`PUT /orders/:id/bill`) stores `orders.bill` (JSON) and sets the order's total and advance from it. If the order's total is changed later in the order form, the per-cloth prices are cleared and the new total is kept. Cancelled orders can't be edited. The bill picture, PDF and text message show Rate / Amount columns, subtotal, discount and the note.
- The Bill button now shows on every order when payments are on, even before a total is entered.
- **Own design drawings** are tied to their design option (`order_photos.design_key`). The drawing shows inside the design tile (order form and order page) instead of in the Sketch list. A tap opens it full screen with "Draw again" and "Delete". Drawing again replaces the old picture, so it doesn't use another photo slot.
- All photo thumbnails now open full screen inside the app instead of a new browser tab.
- Migration `0008_bill_and_design_sketch` (applied locally). **Before deploying, the remote DB needs `0006`, `0007` and `0008`.** 111 tests.

## 10 Dec 2026: data safety, security, faster measurements, tailoring look
- **No lost work:** the new-order form is copied to the phone on every change; after a crash, a closed tab or a phone call, New order offers "Continue" (photos excluded). Cleared on save, "Start new", leaving on purpose, and logout.
- **One order per Save:** the app makes the order id up front (`orderCreateSchema.id`). A repeated or retried Save returns the same order (200), never a second one.
- **No silent overwrite:** order edits and bill saves carry `baseUpdatedAt`. If the order changed in between, the server answers 409 `edited_elsewhere` and the app says so. The check is also in the UPDATE itself.
- **Photo trash:** deleted photos and logos move to `trash/` in R2 for 30 days (`worker/trash.ts`).
- **Backups:** an hourly cron (`worker/backup.ts`) copies up to 5 shops per run that weren't copied in 20 h to `backups/<shop>/<date>.json.gz`, kept 30 days. It also empties old trash and deletes expired sessions. Restore with `scripts/restore-backup.mjs` (upserts). Guide: `docs/DATA-SAFETY.md`. Migration `0009_shop_backup` (`shops.last_backup_at`).
- **Security:** a strict Content-Security-Policy and other headers for pages (`public/_headers`) and API (`hono/secure-headers`). Writes from another site are refused (Origin / Sec-Fetch-Site → 403). Bodies are limited to 128 KB (photos: their own limit).
- **Measurements:** the keyboard's Next/OK jumps to the next box with its old number selected; the last box shows Done and closes the keyboard. "14,5" reads as 14.5.
- **Tailoring look (CSS only):** measuring-tape strip under top bars and the Home header, stitched seams inside cards, a gold-stitched New order button, a faint cotton-weave background, tape progress for "Measured 4/9", a needle-and-thread loader, a stitched tick on finished steps, filled measurement boxes tinted, and buttons that press in. Respects "reduce motion".
- 121 tests. Remote needs migrations `0006`–`0009` before deploying.

## 10 Dec 2026: history (audit log) and PC backups
- **History:** new `audit_log` table (migration `0010`) records old → new values for order created, edited (money, due date, notes, clothes added or removed, quantity, stitcher, design, each measurement), status, bill, photos, WhatsApp, customer name/phone/notes, saved measurements, and staff. Shown as a collapsed "History" section on the order and customer pages (`GET /orders/:id/history`, `GET /customers/:id/history`). Only ever added to; included in backups.
- **PC backups:** admin routes `backup-status`, `backup-now`, `objects` and `object` (admin secret only; backups, photos and trash only). `scripts/pull-backup.mjs` makes fresh backups, downloads only new files, checks each backup opens, and writes `LAST-RUN.txt`. It refuses to save inside the repo. Optional `--full-sql`. Setup and a daily Windows task are in `docs/DATA-SAFETY.md`.
- Settings shows the shop "Your data is backed up safely. Last copy: …".
- 132 tests. Remote needs migrations `0006`–`0010`.

## 10 Dec 2026 — Cloth pictures
- Six AI-made cloth pictures (blouse, kurti, salwar, pant, shirt, custom) in `public/garments/*.webp`, 320 px, 4–11 KB each, background made pure white so they blend into any tile (`mix-blend-multiply`).
- Used by `GarmentArt` everywhere a cloth shows: clothes picker, Settings / first setup (Ladies / Gents / Both tiles pair two pictures), order form cloth cards, order page cloth cards, 3D figure picker. The drawing pad still traces the line drawing (`outline`); if a picture fails to load, the line drawing shows.

## 10 Dec 2026 — Orders calendar
- Orders screen has **List / Calendar** buttons (the choice is remembered on the phone). Calendar = one month by due date: each day shows how many orders are due; red = late (past day, not ready yet), green ✓ = all ready or delivered. Tap a day → its orders below (page scrolls to them). Search, status and stitcher filters still apply.
- API: `GET /orders?month=YYYY-MM` (sorted by due date; bad month → 400). 133 tests.

## 11 Dec 2026 — Live
- First deploy: https://kantex-tailor.kunal-sonawane.workers.dev (D1 `kantex-tailor` be1c2665…, R2 `kantex-tailor-photos`, hourly cron `17 * * * *`). Migrations 0000–0010 applied remotely.
- Checked live: security headers (CSP, HSTS, frame-ancestors none), `/api/me` 401 without login, cross-site POST 403, admin 404 until `ADMIN_SECRET` is set.

## 11 Dec 2026 — Renamed to Shilai
- App name the tailor sees: **Shilai** (शिलाई in Marathi): home-screen name, tab title, login heading.
- Worker renamed `kantex-tailor` → `shilai`: https://shilai.kunal-sonawane.workers.dev. Database and photo bucket keep their internal names (`kantex-tailor`, `kantex-tailor-photos`).

## 12 Dec 2026 — Customer mobile optional
- A customer can be saved without a mobile number (label "Mobile (optional)"). Stored as `""`; if typed it must still be a valid 10-digit number, unique within the shop.
- Migration `0011_customer_phone_optional`: the per-shop unique index on phone now skips `""` (index swap only, no table rebuild — D1 can't rebuild `customers` while orders point at it).
- No number: Call/WhatsApp buttons hidden on the customer page; WhatsApp messages and bills open WhatsApp's contact picker instead.

## 12 Dec 2026 — Admin dashboard
- `/#/admin`: Kantex's own dashboard, unlocked with `ADMIN_SECRET` (kept in the tab only). Lazy-loaded; not in the tailor's bundle.
- Shows health (errors in 24 h, backups, shops active today, orders this week), 30-day activity chart, free-plan usage, and one card per shop: plan and days left, last opened / last change, phones logged in, counts, orders by status, which features they use, backup and errors. Plus recent errors and the latest activity feed.
- Counts, times and error names only: no customer names, numbers or amounts (tested).
- New: `error_log` table (server errors, crashes on the tailor's phone via `POST /api/client-error`, hourly-job failures; name + route only, 30 days, max 30 app errors a shop an hour). `sessions.last_seen_at` (written at most every 10 min). Index on `audit_log.at`. Migration `0012_admin_dashboard` (adds only).

## 27 Dec 2026 — Stitch Art trial extended by 15 days
- Pilot shop's trial had ended on 26 Dec (app read-only). In the live D1 its row was set to `plan = 'trial'`, `trial_ends_at` = 11 Jan 2027, 13:46 IST. That shop only; no code change.
- `TRIAL_DAYS` stays 15 for new shops. The trial end date is stored per shop in the database, so changing that constant does not extend an existing shop.

## 29 Dec 2026 — Upper chest + lower chest (Stitch Art's request)
- Blouse, kurti and custom clothes: "Chest" is replaced by **अप्पर चेस्ट / Upper chest** (new, optional) and **लोअर चेस्ट / Lower chest** (required on blouse and kurti). Shirt keeps one "छाती / Chest".
- Lower chest is the old measurement with a new label: its stored key stays `chest`, so saved numbers show under Lower chest. No migration. All shops get this.

## 1 Jan 2027 — Camera button + back measurement
- Sketch and fabric photos (new order + order page): two buttons, **कॅमेरा / Camera** (opens the back camera) and **गॅलरी / Gallery**. Before, newer Android phones opened only the gallery. The shop logo stays one button.
- New optional measurement **मागची पाठ / Back** (stored key `back`), last on blouse and kurti, and under Back neck on custom clothes. No migration.
