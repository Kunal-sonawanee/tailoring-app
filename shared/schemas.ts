// Zod schemas shared by the app and the API, plus the API's response types.
import { z } from "zod";
import { normalizePhone, toLatinDigits } from "./phone";
import type { Plan } from "./plan";
import { ALL_FIELDS, GARMENT_KEYS, MAX_CUSTOM_TEXT, MAX_SHOP_CUSTOM, garmentByKey, garmentOfKey, type Measurements } from "./garments";
import { STATUSES, WA_STAGES, type Status } from "./orders";
import { isValidDate, type Range } from "./dates";
import { MAX_BILL_LINES, MAX_BILL_TEXT, type Bill } from "./bill";

const phone = z
  .string()
  .transform((s, ctx) => normalizePhone(s) ?? (ctx.addIssue({ code: "custom", message: "phone" }), z.NEVER));
/** A customer's mobile may be left empty (saved as ""); if typed, it must be a valid one. */
const optionalPhone = z
  .string()
  .nullable()
  .transform((s, ctx) =>
    !s || !s.trim() ? "" : (normalizePhone(s) ?? (ctx.addIssue({ code: "custom", message: "phone" }), z.NEVER)),
  );
const pin = z
  .string()
  .transform(toLatinDigits)
  .pipe(z.string().regex(/^\d{4}$/, "pin"));
const name = z.string().trim().min(1, "required").max(80);

export const signupSchema = z
  .object({ phone, pin, pin2: z.string().transform(toLatinDigits), shopName: name, ownerName: name })
  .refine((v) => v.pin === v.pin2, { message: "pin_mismatch", path: ["pin2"] });
export type SignupInput = z.input<typeof signupSchema>;

export const loginSchema = z.object({ phone, pin });
export type LoginInput = z.input<typeof loginSchema>;

export const shopPatchSchema = z
  .object({
    name,
    ownerName: name,
    address: z.string().trim().max(200).nullable(),
    language: z.enum(["mr", "en"]), // hi comes in v2
    unit: z.enum(["in", "cm"]),
    usesPayments: z.boolean(),
    /** Clothes shown when taking orders. "custom" is always added. */
    garments: z
      .array(z.enum(GARMENT_KEYS))
      .min(1)
      .max(GARMENT_KEYS.length)
      .refine((l) => l.some((k) => k !== "custom"), "garment"),
    /** The shop's own cloth names ("Frock"), shown as ready tiles when taking an order. No repeats. */
    customGarments: z
      .array(z.string().trim().min(1).max(MAX_CUSTOM_TEXT))
      .max(MAX_SHOP_CUSTOM)
      .refine((l) => new Set(l.map((n) => n.toLowerCase())).size === l.length, "duplicate"),
  })
  .partial();
export type ShopPatch = z.input<typeof shopPatchSchema>;

export const adminResetPinSchema = z.object({ phone, pin });
export const adminSetPlanSchema = z.object({
  phone, // the owner's login phone identifies the shop
  plan: z.enum(["trial", "active", "locked"]),
  paidUntil: z.iso.datetime().nullable().optional(),
});

/** An error on the tailor's phone: the screen (ids taken out) and the error's name. Nothing else. */
export const clientErrorSchema = z.object({
  route: z.string().max(100).regex(/^[\w/:.-]*$/),
  name: z.string().min(1).max(60).regex(/^[\w.$ -]+$/),
});

// ---- Customers ----

const notes = z.string().trim().max(500).nullable().optional();

export const customerCreateSchema = z.object({ name, phone: optionalPhone.optional(), notes });
export type CustomerCreate = z.input<typeof customerCreateSchema>;
export const customerPatchSchema = customerCreateSchema.partial();

const measure = z
  .number()
  .min(0)
  .max(300)
  .refine((n) => Number.isInteger(n * 4), "quarter");
export const measurementsSchema = z.partialRecord(z.enum(ALL_FIELDS), measure);
/** "blouse", "kurti"… or "custom:<name>" (see measureKey in shared/garments.ts). */
const measureKeySchema = z
  .string()
  .max(MAX_CUSTOM_TEXT + 7)
  .refine((k) => !!garmentOfKey(k) && k !== "custom" && k !== "custom:", "garment");
/**
 * Saves one garment's measurements for the customer (replaces that garment's set).
 * Without `garment` it replaces the older single set (kept for old app versions).
 */
export const putMeasurementsSchema = z
  .object({ garment: measureKeySchema.optional(), measurements: measurementsSchema })
  .refine((v) => !v.garment || Object.keys(v.measurements).every((f) => (garmentOfKey(v.garment!)!.fields as readonly string[]).includes(f)), {
    message: "bad_field",
    path: ["measurements"],
  });

// ---- Orders ----

const rupees = z.number().int().min(0).max(10_000_000).nullable().optional();
const dueDate = z.string().refine(isValidDate, "date");

const customText = z.string().trim().min(1).max(MAX_CUSTOM_TEXT);

/**
 * One garment in an order. `id` is made by the app (so photos can be tied to it before the order is saved).
 * Custom garments need a name. Design values are a template value or the tailor's own text.
 */
export const orderItemSchema = z
  .object({
    id: z.string().regex(/^[0-9a-f-]{8,40}$/i, "id"),
    garment: z.enum(GARMENT_KEYS),
    name: customText.nullable().optional(),
    quantity: z.number().int().min(1).max(99).optional(),
    design: z.record(z.string(), customText).optional(),
    staffId: z.string().min(1).max(40).nullable().optional(), // who stitches it; must be this shop's staff
    measurements: measurementsSchema,
  })
  .refine((i) => i.garment !== "custom" || !!i.name, { message: "required", path: ["name"] })
  .refine((i) => Object.keys(i.design ?? {}).every((k) => garmentByKey(i.garment)!.design.some((o) => o.key === k)), {
    message: "bad_design",
    path: ["design"],
  });
export type OrderItemInput = z.input<typeof orderItemSchema>;

const items = z
  .array(orderItemSchema)
  .min(1)
  .max(10)
  .refine((all) => new Set(all.map((i) => i.id)).size === all.length, { message: "duplicate_id" });

/** "Changed on another phone since you opened it": the updatedAt the form started from. */
const baseUpdatedAt = z.string().max(40).optional();

export const orderCreateSchema = z.object({
  /** Made by the app when the form opens, so a Save sent twice (slow network, double tap) makes one order. */
  id: z.uuid().optional(),
  customerId: z.string().min(1),
  items,
  /** Ignored: measurements are always saved to the customer (per garment). Kept so old app versions still work. */
  saveToMaster: z.boolean().optional(),
  notes,
  dueDate,
  totalAmount: rupees,
  advanceAmount: rupees,
});
export type OrderCreate = z.input<typeof orderCreateSchema>;

/** Edit: `items` replaces the whole list (keep ids to keep their photos). */
export const orderPatchSchema = z
  .object({ items, saveToMaster: z.boolean(), notes, dueDate, totalAmount: rupees, advanceAmount: rupees }) // saveToMaster: ignored
  .partial()
  .extend({ baseUpdatedAt });
export type OrderPatch = z.input<typeof orderPatchSchema>;

// ---- Staff ----

const staffName = z.string().trim().min(1, "required").max(MAX_CUSTOM_TEXT);
export const staffCreateSchema = z.object({ name: staffName });
export type StaffCreate = z.input<typeof staffCreateSchema>;
export const staffPatchSchema = z.object({ name: staffName, active: z.boolean() }).partial();
export type StaffPatch = z.input<typeof staffPatchSchema>;
export type Staff = { id: string; name: string; active: boolean };

// ---- Bill (edited by the tailor) ----

const billRupees = z.number().int().min(0).max(10_000_000);
export const billSchema = z
  .object({
    baseUpdatedAt,
    lines: z
      .array(
        z.object({
          id: z.string().min(1).max(60),
          itemId: z.string().max(40).nullable(),
          text: z.string().trim().max(MAX_BILL_TEXT).nullable(),
          qty: z.number().int().min(1).max(99),
          rate: billRupees.nullable(),
        }),
      )
      .min(1)
      .max(MAX_BILL_LINES),
    discount: billRupees,
    note: z.string().trim().max(200).nullable(),
    /** The total when no line has a rate. */
    subtotal: billRupees.nullable(),
    advance: billRupees.nullable(),
  })
  // An extra charge needs words.
  .refine((b) => b.lines.every((l) => l.itemId || l.text), { message: "required", path: ["lines"] });
export type BillInput = z.input<typeof billSchema>;

export const statusSchema = z.object({ status: z.enum(STATUSES) });
export const whatsappSchema = z.object({ stage: z.enum(WA_STAGES) });

export const PHOTO_KINDS = ["fabric", "sketch", "reference"] as const;
export type PhotoKind = (typeof PHOTO_KINDS)[number];
/** Per garment (or per order for photos not tied to a garment). */
export const MAX_PHOTOS = 4;
/** Logo: the browser shrinks it to 512 px; the server cap is the same as for photos. */
export const LOGO_SIDE = 512;
/** Server cap per photo. The browser aims for 200 KB; this leaves room for odd cases. */
export const MAX_PHOTO_BYTES = 400 * 1024;

// ---- Response types ----

/** phone "" = no number saved. */
export type CustomerListItem = { id: string; name: string; phone: string };

/** A row in the customer list: with how many orders and how much business (cancelled orders left out). */
export type CustomerRow = CustomerListItem & { orderCount: number; business: number };

/** What a list needs to name the garments: "Blouse, Kurti ×2", and who is stitching each. */
export type ItemSummary = { garment: string; name: string | null; quantity: number; staffName: string | null };

export type OrderListItem = {
  id: string;
  orderNo: number;
  items: ItemSummary[];
  dueDate: string;
  status: Status;
  customerId: string;
  customerName: string;
  customerPhone: string;
  totalAmount: number | null;
  advanceAmount: number | null;
  waReceivedAt: string | null;
  waReadyAt: string | null;
};

export type DashboardCards = {
  dueToday: number;
  overdue: number;
  inProgress: number;
  ready: number;
  delivered: number;
  /** null when the shop doesn't use payments */
  balance: number | null;
};

/** "custom" comes with from/to (YYYY-MM-DD, IST, both included). */
export type DashboardRange = Range | "custom";
/** Longest custom range on Home. */
export const MAX_RANGE_DAYS = 366;

export type Dashboard = { range: DashboardRange; from: string; to: string; cards: DashboardCards; orders: OrderListItem[] };

/** Due date picker: pieces (garments × quantity) still to stitch, per due date. */
export type DueLoad = Record<string, number>;

/**
 * One person's work, counted in pieces (a garment ×2 = 2). Cancelled orders don't count.
 * `staffId` null = garments nobody is tagged on.
 */
export type StaffWork = {
  staffId: string | null;
  /** Received or Stitching */
  working: number;
  /** Of `working`, past the due date */
  late: number;
  /** Stitched, waiting for the customer */
  ready: number;
  delivered: number;
  /** Stitched (marked Ready) this calendar month, IST */
  doneThisMonth: number;
  /** Everything ever tagged */
  total: number;
};

export type CustomerDetail = CustomerListItem & {
  notes: string | null;
  /** The older single set; used to fill a garment that has no saved set yet. */
  measurements: Measurements;
  /** Saved measurements per garment type: { blouse: {…}, kurti: {…}, "custom:frock": {…} }. */
  garmentMeasurements: Record<string, Measurements>;
  measurementsUpdatedAt: string | null;
  orders: OrderListItem[];
};

/** `designKey`: a drawn own design, shown in that design option's tile (e.g. "front_neck"). */
export type Photo = { id: string; kind: PhotoKind; itemId: string | null; designKey: string | null };

export type OrderItem = {
  id: string;
  /** A, B, C… shown as 1001A. Given by the server; never changes once given. */
  letter: string;
  garment: string;
  name: string | null;
  quantity: number;
  design: Record<string, string>;
  staffId: string | null;
  measurements: Measurements;
};

/** A garment as the API sends it: with the stitcher's current name (null when nobody is set). */
export type OrderItemView = OrderItem & { staffName: string | null };

export type OrderDetail = {
  id: string;
  orderNo: number;
  items: OrderItemView[];
  notes: string | null;
  dueDate: string;
  status: Status;
  totalAmount: number | null;
  advanceAmount: number | null;
  readyAt: string | null;
  deliveredAt: string | null;
  waReceivedAt: string | null;
  waReadyAt: string | null;
  createdAt: string;
  /** Changes on every save; sent back as baseUpdatedAt so an edit can't silently overwrite another phone's. */
  updatedAt: string;
  /** The bill as the tailor last saved it, or null (made from the order; see currentBill in shared/bill.ts). */
  bill: Bill | null;
  customer: CustomerListItem;
  photos: Photo[];
};

export type Language = "mr" | "en" | "hi";

export type Me = {
  user: { id: string; name: string; phone: string; role: "owner" | "staff" };
  shop: {
    id: string;
    name: string;
    ownerName: string;
    /** The shop's phone (the owner's login number), printed on bills. */
    phone: string;
    address: string | null;
    /** URL of the shop's logo, or null. Changes whenever a new logo is uploaded. */
    logoUrl: string | null;
    /** When this shop's data was last copied to the backup store (null: not yet). */
    lastBackupAt: string | null;
    language: Language;
    unit: "in" | "cm";
    usesPayments: boolean;
    /** Clothes shown when taking orders (always includes "custom"). */
    garments: string[];
    /** The shop's own cloth names (up to 3), e.g. ["Frock", "Lehenga"]. */
    customGarments: string[];
    plan: Plan;
    trialEndsAt: string;
    paidUntil: string | null;
  };
  access: { locked: boolean; daysLeft: number | null };
};

export type ApiError =
  | { error: "invalid_input"; fields?: string[] }
  | { error: "wrong_pin"; remaining: number }
  | { error: "locked"; retryAfterSec: number }
  | { error: "phone_taken" | "unauthorized" | "not_found" | "shop_locked" | "server_error" }
  | { error: "too_many_photos" | "photo_too_big" | "not_jpeg" | "bad_status" | "bad_design" | "bad_item" };
