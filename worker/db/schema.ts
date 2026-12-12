// Drizzle mirror of the spec's "Data model (D1)" SQL. Run `npm run db:generate` after a change.
// IDs: UUID strings. Timestamps: ISO-8601 UTC. Due dates: YYYY-MM-DD in Asia/Kolkata. Money: whole rupees.
import { sql } from "drizzle-orm";
import { sqliteTable, text, integer, index, uniqueIndex } from "drizzle-orm/sqlite-core";

export const shops = sqliteTable("shops", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  ownerName: text("owner_name").notNull(),
  phone: text("phone").notNull(),
  address: text("address"),
  lastBackupAt: text("last_backup_at"), // when the nightly job last copied this shop to R2 (worker/backup.ts)
  logoKey: text("logo_key"), // R2 key of the shop's logo (JPEG); a new upload gets a new key
  language: text("language", { enum: ["mr", "en", "hi"] }).notNull().default("mr"),
  unit: text("unit", { enum: ["in", "cm"] }).notNull().default("in"),
  usesPayments: integer("uses_payments").notNull().default(1),
  garments: text("garments"), // JSON ["blouse","kurti"…]: clothes shown when taking orders; null = all
  customGarments: text("custom_garments"), // JSON ["Frock","Lehenga"]: the shop's own cloth names (up to 3)
  nextOrderNo: integer("next_order_no").notNull().default(1001),
  plan: text("plan", { enum: ["trial", "active", "locked"] }).notNull().default("trial"),
  trialEndsAt: text("trial_ends_at").notNull(),
  paidUntil: text("paid_until"),
  createdAt: text("created_at").notNull(),
});

export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  shopId: text("shop_id").notNull().references(() => shops.id),
  name: text("name").notNull(),
  phone: text("phone").notNull().unique(),
  pinHash: text("pin_hash").notNull(),
  pinSalt: text("pin_salt").notNull(),
  role: text("role", { enum: ["owner", "staff"] }).notNull().default("owner"),
  failedAttempts: integer("failed_attempts").notNull().default(0),
  lockedUntil: text("locked_until"),
  createdAt: text("created_at").notNull(),
});

export const sessions = sqliteTable("sessions", {
  tokenHash: text("token_hash").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id),
  shopId: text("shop_id").notNull(),
  expiresAt: text("expires_at").notNull(),
  lastSeenAt: text("last_seen_at"), // when this device last used the app (updated at most every 10 min); admin dashboard
});

// Karigars / helpers: just a name the owner can tag on a garment. They don't log in (that's v2).
// A person who leaves is set inactive, so old orders still show their name.
export const staff = sqliteTable(
  "staff",
  {
    id: text("id").primaryKey(),
    shopId: text("shop_id").notNull().references(() => shops.id),
    name: text("name").notNull(),
    active: integer("active").notNull().default(1),
    createdAt: text("created_at").notNull(),
  },
  (t) => [index("idx_staff_shop").on(t.shopId)],
);

export const customers = sqliteTable(
  "customers",
  {
    id: text("id").primaryKey(),
    shopId: text("shop_id").notNull().references(() => shops.id),
    name: text("name").notNull(),
    phone: text("phone").notNull(), // "" = no number saved (optional)
    notes: text("notes"),
    measurements: text("measurements"), // JSON {field: number}: the older single set, kept as a fallback
    // JSON {"blouse": {field: number}, "kurti": {…}, "custom:frock": {…}}: saved measurements per garment type.
    // Filled from every order and from the customer page.
    garmentMeasurements: text("garment_measurements"),
    measurementsUpdatedAt: text("measurements_updated_at"),
    createdAt: text("created_at").notNull(),
  },
  (t) => [
    // Unique per shop, but many customers may have no number ("").
    uniqueIndex("customers_shop_id_phone_unique").on(t.shopId, t.phone).where(sql`${t.phone} <> ''`),
    index("idx_customers_shop_name").on(t.shopId, t.name),
  ],
);

export const orders = sqliteTable(
  "orders",
  {
    id: text("id").primaryKey(),
    shopId: text("shop_id").notNull().references(() => shops.id),
    orderNo: integer("order_no").notNull(),
    customerId: text("customer_id").notNull().references(() => customers.id),
    // JSON [{id, garment, name, quantity, design, staffId, measurements}]: the garments in this order,
    // each with its own measurement snapshot. Always written whole (see shared/schemas.ts orderItemSchema).
    items: text("items").notNull().default("[]"),
    notes: text("notes"),
    dueDate: text("due_date").notNull(),
    status: text("status", { enum: ["received", "stitching", "ready", "delivered", "cancelled"] })
      .notNull()
      .default("received"),
    assignedUserId: text("assigned_user_id").references(() => users.id), // v2
    totalAmount: integer("total_amount"),
    advanceAmount: integer("advance_amount"),
    bill: text("bill"), // JSON Bill (shared/bill.ts) once the tailor edits the bill; null = made from the order
    waReceivedAt: text("wa_received_at"),
    waReadyAt: text("wa_ready_at"),
    readyAt: text("ready_at"),
    deliveredAt: text("delivered_at"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [
    uniqueIndex("orders_shop_id_order_no_unique").on(t.shopId, t.orderNo),
    index("idx_orders_shop_status_due").on(t.shopId, t.status, t.dueDate),
  ],
);

export const orderPhotos = sqliteTable("order_photos", {
  id: text("id").primaryKey(),
  shopId: text("shop_id").notNull().references(() => shops.id),
  orderId: text("order_id").notNull().references(() => orders.id),
  itemId: text("item_id"), // which garment in orders.items; null = the whole order
  kind: text("kind", { enum: ["fabric", "sketch", "reference"] }).notNull(),
  designKey: text("design_key"), // a drawn "own" design: which option it shows (e.g. front_neck); one per option
  r2Key: text("r2_key").notNull(),
  bytes: integer("bytes").notNull(),
  createdAt: text("created_at").notNull(),
});

export type ShopRow = typeof shops.$inferSelect;
export type UserRow = typeof users.$inferSelect;
export type StaffRow = typeof staff.$inferSelect;
export type OrderRow = typeof orders.$inferSelect;

// History of important changes (shared/audit.ts). Only ever added to; never edited by the app.
export const auditLog = sqliteTable(
  "audit_log",
  {
    id: text("id").primaryKey(),
    shopId: text("shop_id").notNull().references(() => shops.id),
    entity: text("entity", { enum: ["order", "customer", "staff"] }).notNull(),
    entityId: text("entity_id").notNull(),
    action: text("action").notNull(),
    changes: text("changes").notNull().default("[]"), // JSON AuditChange[]
    userId: text("user_id"),
    at: text("at").notNull(),
  },
  (t) => [index("idx_audit_shop_entity").on(t.shopId, t.entity, t.entityId, t.at), index("idx_audit_at").on(t.at)],
);

/**
 * Errors, for the admin dashboard: where (API route, app screen, hourly job) and the error's name only, never
 * request data or messages. shop_id is null when no shop was known. Kept 30 days (hourly job).
 */
export const errorLog = sqliteTable(
  "error_log",
  {
    id: text("id").primaryKey(),
    shopId: text("shop_id"),
    source: text("source", { enum: ["api", "app", "cron"] }).notNull(),
    route: text("route").notNull(),
    name: text("name").notNull(),
    at: text("at").notNull(),
  },
  (t) => [index("idx_error_log_at").on(t.at)],
);
