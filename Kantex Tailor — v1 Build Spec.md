# Kantex Tailor — v1 Build Spec

Dec 7, 2026 · @kunal Sonawane

## Overview

Kantex Tailor replaces the paper register in a tailoring shop. Customers, measurements, orders, due dates and payments all live in one phone app. v1 ships to one pilot tailor in CIDCO, Nashik on Dec 10, 2026. After that it is sold to more Nashik tailors as a monthly subscription with a 15-day free trial.

- **Primary user:** the shop owner, who is not technical and uses an Android phone
- **Secondary user:** shop staff (v2)
- **v1 success:** the pilot tailor enters every new order in the app for 14 days in a row

## Design principles

Every screen must work for a tailor who rarely types, with one hand, on a mid-range Android phone.

- **Phone first:** designed at 360 × 800 px; the laptop layout is the same column, centred
- **Tap, don't type:** chips, date picker, number pad; free text only for name and notes
- **Sizes:** touch targets at least 48 × 48 px, body text 16 px, key numbers 20 px or larger
- **One main action per screen;** + Order and + Customer are reachable from Home in 1 tap
- **No help paragraphs:** icon + 1–2 word Marathi label; optional fields fold under "अधिक" (More)
- **Colour always comes with a word** (for example red + "उशीर" / late), so it is never the only signal
- **Light on slow networks:** JS bundle under 300 KB gzipped; images compressed before upload

## Tech stack and architecture

Everything runs on Cloudflare's free tier: one React app, one Worker API, one database and one image bucket.

| Layer | Choice |
| --- | --- |
| Frontend | React + Vite + Tailwind CSS, installable PWA |
| Hosting | Cloudflare Pages |
| API | Cloudflare Workers + Hono, TypeScript |
| Database | Cloudflare D1 (SQLite) with Drizzle ORM |
| Images | Cloudflare R2, private bucket |
| Validation | Zod schemas shared by frontend and API |
| Translation | react-i18next |

&#91;embedded content: architecture · 6 parts, all on Cloudflare except WhatsApp\]

The phone never talks to D1 or R2 directly; the Worker checks the session's shop on every call.

## Auth and multi-tenancy

Users log in with a 10-digit mobile number and a 4-digit PIN. Every record belongs to exactly one shop, from day one.

- **Sign-up:** phone + PIN (entered twice) + shop name + owner name; no OTP in v1
- **PIN storage:** PBKDF2-SHA256 via Web Crypto, 100,000 iterations, random 16-byte salt per user; the PIN itself is never stored
- **Session:** random 32-byte token in an `HttpOnly; Secure; SameSite=Lax` cookie; only its SHA-256 hash is stored in `sessions`; expires after 30 days
- **Brute-force guard:** 5 wrong PINs lock that phone for 15 minutes
- **PIN reset (v1):** done manually by Kantex through an admin route protected by `ADMIN_SECRET`; OTP reset in v2
- **Tenancy rule:** middleware reads `shop_id` from the session and adds it to every query. The client never sends `shop_id`. A record from another shop returns 404.
- **Roles:** `owner` in v1; `staff` (can't see payments or settings) in v2

## Onboarding

Setup is 3 screens and only the first is required. The trial clock starts when it finishes.

1. **Account (required):** mobile number, PIN, PIN again, shop name, owner name
2. **Shop details (skippable):** address, language (Marathi preselected), measurement unit (inches preselected), "Use payments?" toggle (on)
3. **First customer (skippable):** the normal Add customer form, or "नंतर" (Later)

After screen 3 the owner lands on the dashboard and `trial_ends_at` = now + 15 days. Staff setup moves to Settings in v2.

## Dashboard

Home answers one question: what needs attention now. Overdue and due-soon orders sit at the top of the list.

**Layout, top to bottom**

1. Header: shop name, bell icon with a count badge
2. Two big buttons, full width: **+ ऑर्डर** and **+ ग्राहक**
3. Range chips: Today / This week / This month (default: This week)
4. Six number cards in a 2 × 3 grid (definitions below)
5. Search: customer name, phone or order number
6. Order list, sorted by colour then due date (oldest first)
7. Bottom nav: Home, Orders, Customers, Settings

**Card definitions** (dates in Asia/Kolkata)

| Card | Counts orders where |
| --- | --- |
| Due today | `due_date` = today and status is Received or Stitching |
| Overdue | `due_date` < today and status is Received or Stitching |
| In progress | status is Received or Stitching and `due_date` is inside the range |
| Ready, not picked up | status is Ready (any date) |
| Delivered | `delivered_at` is inside the range |
| Balance pending ₹ | sum of total − advance for orders not Delivered; hidden when payments are off |

**Order list row:** colour bar on the left, #order no., customer name, garment, due date, status chip, WhatsApp icon. Tapping the row opens the order; tapping the status chip moves it one step forward.

## Customers and measurements

Each customer has one master measurement set. Every new order starts from it, so repeat orders take seconds.

**Customer fields**

- Name (required)
- Mobile (required, 10 digits, unique within the shop)
- Notes (optional)

**Master measurement fields** (decimal, 0.25 steps, in the shop's unit: inches by default)

- Upper body: length, shoulder, bust/chest, waist, hip, sleeve length, sleeve round, armhole, front neck depth, back neck depth, neck round
- Lower body: bottom length, waist, seat, thigh, knee, bottom/ankle, inseam

All fields are optional, so the tailor fills only what they measured. The screen shows "Updated on dd/mm/yyyy" so an old set is easy to spot.

**Customer page:** details, Call and WhatsApp buttons, measurements (edit in place), order history newest first, + Order for this customer.

## Orders

An order is one garment type for one customer, with a due date. Only customer, garment and due date are required.

| Field | Required | Behaviour |
| --- | --- | --- |
| Order no. | auto | Per shop, starts at 1001, never reused |
| Customer | yes | Search by name or phone, or add inline |
| Garment | yes | Template chips (see next section) |
| Design choices | no | Chips defined by the garment template |
| Measurements | prefilled | Copied from the customer's master set; edits can be saved back to the master |
| Quantity | default 1 | Number stepper |
| Photos | no | 0–4: fabric, sketch, reference |
| Notes | no | Free text |
| Due date | yes | Quick chips +3 / +7 / +10 days, or date picker |
| Total ₹, Advance ₹ | no | Shown only when payments are on; balance = total − advance |

Measurements are saved as a snapshot on the order, so later edits to the master set don't change old orders. For several garments, the form shows "+ Another garment for this customer" after saving.

**Status steps** (one tap moves forward; back one step is allowed; Cancel is in the ⋮ menu)

1. Received (मिळाली)
2. Stitching (शिलाई चालू)
3. Ready (तयार)
4. Delivered (दिली)

**Priority colour** (by date in Asia/Kolkata; only Received and Stitching orders get a colour)

| Colour | Rule | Label |
| --- | --- | --- |
| Red | due date before today | उशीर (late) |
| Orange | due today or tomorrow | लवकर (soon) |
| Yellow | due in 2–3 days | — |
| Green | due in 4 or more days | — |
| Grey | Ready, Delivered or Cancelled | status name |

## Design templates, photos and sketches

v1 ships 6 built-in garment templates. Each one sets which measurement fields show and which design chips appear. Templates live as a JSON config in code; custom templates come in v2.

| Garment | Measurement fields | Design chips |
| --- | --- | --- |
| Blouse | length, shoulder, bust, waist, sleeve length, sleeve round, armhole, front neck, back neck | Front neck: round, V, boat, sweetheart, square · Back neck: round, deep U, V, dori · Sleeve: sleeveless, short, elbow, 3/4, full · Lining: yes/no · Padding: yes/no |
| Kurti | length, shoulder, bust, waist, hip, sleeve length, sleeve round, armhole, front neck | Neck: round, V, collar, boat · Sleeve: sleeveless, short, elbow, 3/4, full · Fit: straight, A-line, anarkali · Side slit: yes/no |
| Salwar / Churidar | bottom length, waist, hip, thigh, knee, bottom | Style: salwar, churidar, palazzo, pant · Waist: nada, elastic |
| Pant | bottom length, waist, seat, thigh, knee, bottom, inseam | Fit: regular, slim · Pleats: yes/no |
| Shirt | length, shoulder, chest, waist, sleeve length, sleeve round, neck round | Collar: regular, mandarin · Sleeve: half, full · Fit: regular, slim |
| Other | all fields | Notes only |

**Photo rules**

- Up to 4 photos per order, each tagged fabric, sketch or reference
- Compressed in the browser before upload: longest side 1280 px, JPEG quality 0.7, target 200 KB or less; originals over 10 MB are refused
- Stored in a private R2 bucket at `shops/{shopId}/orders/{orderId}/{uuid}.jpg`; the database keeps only the key
- Served through the Worker after a shop check, never by a public URL

**Drawing canvas (v1.5, free):** `signature_pad` on a 360 × 360 white canvas, 2 px black pen, Undo and Clear buttons. Export to PNG, compress with the same rules, and save as a photo tagged sketch. Until then, the tailor photographs a paper sketch.

## Notifications and WhatsApp

Reminders are shown inside the app only; there are no phone push notifications in v1. WhatsApp messages go through prefilled links, with no API costs.

**In-app bell**

- Recomputed every time the app opens or Home refreshes
- Lists Received and Stitching orders that are overdue or due within the next 2 days, overdue first
- The badge shows the count; tapping an item opens the order

**WhatsApp buttons**

- Link format: `https://wa.me/91{mobile}?text={urlencoded message}`
- "ऑर्डर मिळाली" button on Received orders; "तयार आहे" button on Ready orders
- Each tap saves `wa_received_at` / `wa_ready_at`, so the order shows "sent" (it records the tap, not delivery)
- The message uses the shop's language

| Stage | Marathi (default) | English |
| --- | --- | --- |
| Received | नमस्कार {customer}, {shop} मध्ये तुमची ऑर्डर #{orderNo} ({garment}) मिळाली आहे. डिलिव्हरी तारीख: {dueDate}. धन्यवाद! | Hello {customer}, {shop} has received your order #{orderNo} ({garment}). Delivery date: {dueDate}. Thank you! |
| Ready | नमस्कार {customer}, तुमची ऑर्डर #{orderNo} ({garment}) तयार आहे. कृपया {shop} मधून घेऊन जा. बाकी रक्कम: ₹{balance} | Hello {customer}, your order #{orderNo} ({garment}) is ready. Please collect it from {shop}. Balance: ₹{balance} |

The balance sentence is left out when payments are off or the balance is 0.

## Languages

The app uses Marathi by default and switches to English in Settings. Hindi comes in v2.

- `react-i18next`, with all text in `locales/mr.json` and `locales/en.json` (`hi.json` in v2); no hard-coded strings in components
- Garment names, design chips, statuses and WhatsApp templates are all translated
- Numbers use 0–9 digits in both languages; dates show as dd/mm/yyyy; money as ₹1,250
- Language is a shop setting, saved on the server, so it stays the same on every device

## Data model (D1)

Six tables, and every one except `sessions` carries `shop_id`. IDs are UUID strings, timestamps are ISO-8601 UTC, and due dates are `YYYY-MM-DD` in Asia/Kolkata. Money is whole rupees.

```sql
CREATE TABLE shops (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  owner_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  address TEXT,
  language TEXT NOT NULL DEFAULT 'mr',      -- mr | en | hi
  unit TEXT NOT NULL DEFAULT 'in',          -- in | cm
  uses_payments INTEGER NOT NULL DEFAULT 1,
  next_order_no INTEGER NOT NULL DEFAULT 1001,
  plan TEXT NOT NULL DEFAULT 'trial',       -- trial | active | locked
  trial_ends_at TEXT NOT NULL,
  paid_until TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE users (
  id TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL REFERENCES shops(id),
  name TEXT NOT NULL,
  phone TEXT NOT NULL UNIQUE,
  pin_hash TEXT NOT NULL,
  pin_salt TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'owner',       -- owner | staff
  failed_attempts INTEGER NOT NULL DEFAULT 0,
  locked_until TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  shop_id TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

CREATE TABLE customers (
  id TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL REFERENCES shops(id),
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  notes TEXT,
  measurements TEXT,                        -- JSON {field: number}
  measurements_updated_at TEXT,
  created_at TEXT NOT NULL,
  UNIQUE (shop_id, phone)
);

CREATE TABLE orders (
  id TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL REFERENCES shops(id),
  order_no INTEGER NOT NULL,
  customer_id TEXT NOT NULL REFERENCES customers(id),
  garment TEXT NOT NULL,                    -- template key
  quantity INTEGER NOT NULL DEFAULT 1,
  design TEXT,                              -- JSON {option: value}
  measurements TEXT NOT NULL,               -- JSON snapshot
  notes TEXT,
  due_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'received',  -- received | stitching | ready | delivered | cancelled
  assigned_user_id TEXT REFERENCES users(id), -- v2
  total_amount INTEGER,
  advance_amount INTEGER,
  wa_received_at TEXT,
  wa_ready_at TEXT,
  ready_at TEXT,
  delivered_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (shop_id, order_no)
);

CREATE TABLE order_photos (
  id TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL REFERENCES shops(id),
  order_id TEXT NOT NULL REFERENCES orders(id),
  kind TEXT NOT NULL,                       -- fabric | sketch | reference
  r2_key TEXT NOT NULL,
  bytes INTEGER NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX idx_orders_shop_status_due ON orders(shop_id, status, due_date);
CREATE INDEX idx_customers_shop_name ON customers(shop_id, name);
```

The order number is taken by reading and incrementing `shops.next_order_no` in the same D1 batch as the order insert.

## API routes

All routes are under `/api`, return JSON, and validate input with Zod. Only the auth routes work without a session. When a shop is locked, every write route returns `402`.

| Method | Path | Purpose |
| --- | --- | --- |
| POST | /auth/signup | Create shop + owner (phone, PIN, shop name, owner name) |
| POST | /auth/login | Phone + PIN → session cookie |
| POST | /auth/logout | Delete session |
| GET | /me | User, shop settings, trial status |
| PATCH | /shop | Update shop settings |
| GET | /dashboard?range=today\|week\|month | 6 card counts + sorted order list |
| GET | /notifications | Overdue and due within 2 days |
| GET | /customers?q= | Search by name or phone |
| POST | /customers | Create customer |
| GET | /customers/:id | Customer + measurements + orders |
| PATCH | /customers/:id | Update name, phone, notes |
| PUT | /customers/:id/measurements | Replace master measurements |
| GET | /orders?status=&range=&q= | List and filter orders |
| POST | /orders | Create order (takes next order no.) |
| GET | /orders/:id | Order + photos |
| PATCH | /orders/:id | Edit order fields |
| POST | /orders/:id/status | Set status; stamps `ready_at` / `delivered_at` |
| POST | /orders/:id/whatsapp | Log the tap for a stage; returns the wa.me URL |
| POST | /orders/:id/photos | Upload one compressed JPEG (max 4 per order) |
| GET | /photos/:id | Stream from R2 after the shop check |
| DELETE | /photos/:id | Remove from R2 and the database |

## Subscription and trial

Every shop gets 15 free days. After that, an unpaid shop goes read-only and its data is never deleted.

- **Days 1–11:** full access, no banners
- **Days 12–15:** banner on Home: "तुमचा ट्रायल {n} दिवसांत संपेल" (your trial ends in {n} days)
- **After day 15, unpaid:** `plan = locked`. Reading works; every write returns 402 and shows a Renew screen with Kantex's WhatsApp number.
- **Paid:** `plan = active` and `paid_until` = payment date + 1 month; a check on each request locks the shop after `paid_until`
- **Payment in v1:** manual UPI to Kantex; the admin route sets `plan` and `paid_until`. Razorpay subscriptions come in v2.
- **Open question:** the monthly price, to be decided before the pilot's trial ends

## Build plan

v1 goes live with the pilot tailor in 3 build days. Pilot feedback then shapes v1.5.

1. Dec 8, 2026 — Repo, Wrangler config, D1 schema and migrations, signup / login / sessions, tenancy middleware
2. Dec 9, 2026 — Customers, measurements, garment templates, order form, status steps, photo upload to R2
3. Dec 10, 2026 — Dashboard cards and list, bell, WhatsApp buttons, Marathi + English, deploy to Pages + Workers, install on the pilot tailor's phone
4. Dec 17, 2026 — v1.5: fixes from the pilot's first week, drawing canvas
5. Dec 24, 2026 — v1.5: trial banner and read-only lock, ready before the pilot's day 15

**Acceptance criteria for v1**

- [ ] A new owner signs up and reaches the dashboard in under 2 minutes
- [ ] An order for an existing customer takes under 60 seconds and 8 taps or fewer
- [ ] Measurements prefill from the customer's master set and are saved as a snapshot on the order
- [ ] Colour rules match the Orders table, using Asia/Kolkata dates
- [ ] Each WhatsApp button opens the chat with the right prefilled Marathi message
- [ ] Uploaded photos are 200 KB or less; another shop's session gets 404 for them
- [ ] Every string shows in Marathi, and the switch to English works
- [ ] Lighthouse mobile performance score is 80 or higher on a 4G profile

**Out of scope for v1:** staff and order assignment, Hindi, drawing canvas, OTP login, online payments, the WhatsApp Business API, offline mode, custom templates, several garments in one order, and export or reports.
