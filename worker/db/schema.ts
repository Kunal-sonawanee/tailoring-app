import { sqliteTable, text, integer, index, uniqueIndex } from "drizzle-orm/sqlite-core";

// Conventions:
// - ids are ULIDs (TEXT), generated on the client for anything the user creates.
// - timestamps are UTC milliseconds (INTEGER). Calendar dates (due_date) are 'YYYY-MM-DD' in IST.
// - money is whole rupees (INTEGER). Measurements are inches (REAL) inside values_json.
// - every table except shops has shop_id, and every query filters by it.

export const shops = sqliteTable("shops", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  nameMr: text("name_mr").notNull(),
  phone: text("phone"),
  defaultLang: text("default_lang", { enum: ["mr", "hi", "en"] }).notNull().default("mr"),
  settingsJson: text("settings_json").notNull().default("{}"),
  createdAt: integer("created_at").notNull(),
});

export const users = sqliteTable(
  "users",
  {
    id: text("id").primaryKey(),
    shopId: text("shop_id").notNull().references(() => shops.id),
    name: text("name").notNull(),
    role: text("role", { enum: ["owner", "staff"] }).notNull(),
    pinHash: text("pin_hash").notNull(),
    pinSalt: text("pin_salt").notNull(),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
    disabledAt: integer("disabled_at"),
  },
  (t) => [index("users_shop").on(t.shopId)],
);

export const sessions = sqliteTable(
  "sessions",
  {
    // SHA-256 (hex) of the random cookie token. The raw token is never stored.
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => users.id),
    shopId: text("shop_id").notNull().references(() => shops.id),
    expiresAt: integer("expires_at").notNull(),
    createdAt: integer("created_at").notNull(),
    lastSeenAt: integer("last_seen_at").notNull(),
  },
  (t) => [index("sessions_user").on(t.userId)],
);

export const loginAttempts = sqliteTable(
  "login_attempts",
  {
    id: text("id").primaryKey(),
    shopId: text("shop_id").notNull(),
    userId: text("user_id").notNull(),
    ip: text("ip").notNull(),
    ok: integer("ok").notNull(), // 1 = success, 0 = wrong PIN
    at: integer("at").notNull(),
  },
  (t) => [index("login_attempts_user_at").on(t.userId, t.at), index("login_attempts_shop_at").on(t.shopId, t.at)],
);

export const customers = sqliteTable(
  "customers",
  {
    id: text("id").primaryKey(),
    shopId: text("shop_id").notNull().references(() => shops.id),
    customerNo: integer("customer_no").notNull(),
    name: text("name").notNull(),
    // lowercase / NFC / single-spaced copy of name, used for search
    nameNorm: text("name_norm").notNull(),
    phone: text("phone"), // 91XXXXXXXXXX or null
    area: text("area").notNull().default(""),
    notes: text("notes").notNull().default(""),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
    deletedAt: integer("deleted_at"),
  },
  (t) => [
    uniqueIndex("customers_shop_no").on(t.shopId, t.customerNo),
    index("customers_shop_phone").on(t.shopId, t.phone),
    index("customers_shop_name").on(t.shopId, t.nameNorm),
    index("customers_shop_updated").on(t.shopId, t.updatedAt),
  ],
);

export const garmentTypes = sqliteTable(
  "garment_types",
  {
    id: text("id").primaryKey(),
    shopId: text("shop_id").notNull().references(() => shops.id),
    key: text("key").notNull(),
    labelMr: text("label_mr").notNull(),
    labelHi: text("label_hi").notNull(),
    labelEn: text("label_en").notNull(),
    // [{ key, label_mr, label_hi, label_en, hidden }] in display order. Field keys never change.
    fieldsJson: text("fields_json").notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
    active: integer("active").notNull().default(1),
    updatedAt: integer("updated_at").notNull(),
  },
  (t) => [uniqueIndex("garment_types_shop_key").on(t.shopId, t.key)],
);

export const measurements = sqliteTable(
  "measurements",
  {
    id: text("id").primaryKey(),
    shopId: text("shop_id").notNull().references(() => shops.id),
    customerId: text("customer_id").notNull().references(() => customers.id),
    garmentTypeId: text("garment_type_id").notNull().references(() => garmentTypes.id),
    valuesJson: text("values_json").notNull(), // { fieldKey: inches }
    notes: text("notes").notNull().default(""),
    takenAt: integer("taken_at").notNull(),
    createdBy: text("created_by").notNull(),
    updatedAt: integer("updated_at").notNull(),
    deletedAt: integer("deleted_at"),
  },
  (t) => [index("measurements_customer_garment_taken").on(t.customerId, t.garmentTypeId, t.takenAt)],
);

// --- Phase 2 (created now so the first migration holds the whole model) ---

export const orders = sqliteTable(
  "orders",
  {
    id: text("id").primaryKey(),
    shopId: text("shop_id").notNull().references(() => shops.id),
    orderNo: integer("order_no").notNull(),
    customerId: text("customer_id").notNull().references(() => customers.id),
    dueDate: text("due_date").notNull(), // YYYY-MM-DD (IST)
    amount: integer("amount").notNull(), // total, whole rupees
    status: text("status", { enum: ["stitching", "ready", "delivered", "cancelled"] }).notNull(),
    notes: text("notes").notNull().default(""),
    readyAt: integer("ready_at"),
    deliveredAt: integer("delivered_at"),
    createdBy: text("created_by").notNull(),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
    deletedAt: integer("deleted_at"),
  },
  (t) => [
    uniqueIndex("orders_shop_no").on(t.shopId, t.orderNo),
    index("orders_shop_status_due").on(t.shopId, t.status, t.dueDate),
    index("orders_customer").on(t.customerId),
  ],
);

export const orderItems = sqliteTable(
  "order_items",
  {
    id: text("id").primaryKey(),
    shopId: text("shop_id").notNull().references(() => shops.id),
    orderId: text("order_id").notNull().references(() => orders.id),
    garmentTypeId: text("garment_type_id").notNull().references(() => garmentTypes.id),
    qty: integer("qty").notNull().default(1),
    amount: integer("amount").notNull().default(0),
    notes: text("notes").notNull().default(""),
  },
  (t) => [index("order_items_order").on(t.orderId)],
);

export const payments = sqliteTable(
  "payments",
  {
    id: text("id").primaryKey(),
    shopId: text("shop_id").notNull().references(() => shops.id),
    orderId: text("order_id").notNull().references(() => orders.id),
    amount: integer("amount").notNull(),
    method: text("method", { enum: ["cash", "upi"] }).notNull(),
    note: text("note").notNull().default(""),
    paidAt: integer("paid_at").notNull(),
    createdBy: text("created_by").notNull(),
    updatedAt: integer("updated_at").notNull(),
    deletedAt: integer("deleted_at"), // payments are voided, never edited
  },
  (t) => [index("payments_order").on(t.orderId)],
);
