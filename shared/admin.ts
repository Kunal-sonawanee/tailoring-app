// What GET /api/admin/overview returns: the admin dashboard's numbers. Counts, times and error names only:
// no customer names, phone numbers or money from a shop's register.
import type { Status } from "./orders";
import type { Plan } from "./plan";

/** How many days the charts cover (today and the 29 before it, IST). */
export const ADMIN_DAYS = 30;

export type AdminShop = {
  id: string;
  name: string;
  ownerName: string;
  /** The owner's login mobile: how Kantex reaches the shop. */
  phone: string;
  plan: Plan;
  locked: boolean;
  daysLeft: number | null;
  createdAt: string;
  /** Last time any of the shop's phones used the app (to within 10 minutes). */
  lastSeenAt: string | null;
  /** Last saved change (order, customer, staff). */
  lastActionAt: string | null;
  /** Phones logged in right now. */
  devices: number;
  staff: number;
  customers: number;
  orders: number;
  ordersWeek: number;
  /** Not ready yet and past the due date. */
  overdue: number;
  status: Record<Status, number>;
  ordersWithPhotos: number;
  /** Orders with at least one WhatsApp message sent. */
  waSent: number;
  billsEdited: number;
  photos: number;
  photoBytes: number;
  lastBackupAt: string | null;
  backupLate: boolean;
  errors7d: number;
  /** Saved changes per day, same order as AdminOverview.days. */
  daily: number[];
};

export type AdminError = { at: string; source: "api" | "app" | "cron"; route: string; name: string; shopId: string | null };

export type AdminEvent = { at: string; shopId: string; entity: string; action: string };

export type AdminOverview = {
  generatedAt: string;
  /** IST dates, oldest first. */
  days: string[];
  totals: {
    shops: number;
    activeToday: number;
    active7d: number;
    customers: number;
    orders: number;
    ordersWeek: number;
    photos: number;
    photoBytes: number;
    /** D1 database size. */
    dbBytes: number;
    errors24h: number;
    errors7d: number;
    backupsLate: number;
  };
  /** All shops together, same order as days. */
  daily: { orders: number[]; actions: number[]; errors: number[] };
  shops: AdminShop[];
  /** Newest first, up to 50. */
  errors: AdminError[];
  /** Newest first, up to 60: what shops did, without the details. */
  feed: AdminEvent[];
};

/** Free-plan limits the dashboard measures against (Cloudflare, late 2026). */
export const FREE_DB_BYTES = 5 * 1024 ** 3;
export const FREE_R2_BYTES = 10 * 1024 ** 3;
