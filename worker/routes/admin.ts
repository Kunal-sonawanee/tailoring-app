// Kantex-only routes: manual PIN reset and plan changes (v1 has no OTP and no online payments), backups, and the
// admin dashboard's numbers (GET /overview).
// Call with header `Authorization: Bearer <ADMIN_SECRET>`. Without the secret set, these routes don't exist.
import { Hono } from "hono";
import { eq } from "drizzle-orm";
import { sessions, shops, users } from "../db/schema";
import { adminResetPinSchema, adminSetPlanSchema } from "../../shared/schemas";
import { hashPin, newSalt, safeEqual } from "../auth/crypto";
import { readJson } from "../validate";
import { backupShop } from "../backup";
import { ADMIN_DAYS, type AdminError, type AdminOverview, type AdminShop } from "../../shared/admin";
import { DAY_MS, addDays, istDayStartUTC, todayIST } from "../../shared/dates";
import { STATUSES, type Status } from "../../shared/orders";
import { planState, type Plan } from "../../shared/plan";
import type { AppEnv } from "../types";

export const adminRoutes = new Hono<AppEnv>();

adminRoutes.use("*", async (c, next) => {
  const secret = c.env.ADMIN_SECRET;
  const given = (c.req.header("authorization") ?? "").replace(/^Bearer /, "");
  if (!secret || secret.length < 20 || !safeEqual(given, secret)) return c.json({ error: "not_found" }, 404);
  await next();
});

// New PIN for a phone. Clears the lockout and logs out every device.
adminRoutes.post("/reset-pin", async (c) => {
  const input = await readJson(c, adminResetPinSchema);
  if (!input.ok) return input.res;
  const db = c.var.db;
  const [user] = await db.select({ id: users.id }).from(users).where(eq(users.phone, input.data.phone)).limit(1);
  if (!user) return c.json({ error: "not_found" }, 404);
  const salt = newSalt();
  await db.batch([
    db
      .update(users)
      .set({ pinHash: await hashPin(input.data.pin, salt), pinSalt: salt, failedAttempts: 0, lockedUntil: null })
      .where(eq(users.id, user.id)),
    db.delete(sessions).where(eq(sessions.userId, user.id)),
  ]);
  return c.json({ ok: true });
});

// After a manual UPI payment: plan = active, paid_until = payment date + 1 month.
adminRoutes.post("/set-plan", async (c) => {
  const input = await readJson(c, adminSetPlanSchema);
  if (!input.ok) return input.res;
  const { phone, plan, paidUntil } = input.data;
  const db = c.var.db;
  const [user] = await db.select({ shopId: users.shopId }).from(users).where(eq(users.phone, phone)).limit(1);
  if (!user) return c.json({ error: "not_found" }, 404);
  if (plan === "active" && !paidUntil) return c.json({ error: "invalid_input", fields: ["paidUntil"] }, 400);
  const [shop] = await db
    .update(shops)
    .set({ plan, ...(paidUntil !== undefined ? { paidUntil } : {}) })
    .where(eq(shops.id, user.shopId))
    .returning({ id: shops.id, name: shops.name, plan: shops.plan, paidUntil: shops.paidUntil });
  return c.json(shop);
});

// ---- Backups to Kantex's own computer (scripts/pull-backup.mjs) ----
// The PC copy is the independent one: it survives even if the Cloudflare account is lost.

/** A shop whose last backup is older than this is "late" (the hourly job should copy each shop daily). */
export const BACKUP_LATE_HOURS = 26;

adminRoutes.get("/backup-status", async (c) => {
  const { results } = await c.env.DB.prepare("SELECT id, name, last_backup_at AS lastBackupAt FROM shops ORDER BY created_at")
    .all<{ id: string; name: string; lastBackupAt: string | null }>();
  const lateBefore = Date.now() - BACKUP_LATE_HOURS * 60 * 60 * 1000;
  return c.json({
    shops: results.map((s) => ({ ...s, late: !s.lastBackupAt || Date.parse(s.lastBackupAt) < lateBefore })),
  });
});

/** A fresh backup of one shop now (the PC script asks for each shop before downloading). */
adminRoutes.post("/backup-now", async (c) => {
  const shopId = c.req.query("shop") ?? "";
  const shop = await c.env.DB.prepare("SELECT id FROM shops WHERE id = ?").bind(shopId).first();
  if (!shop) return c.json({ error: "not_found" }, 404);
  return c.json({ key: await backupShop(c.env, shopId) });
});

/** Only these parts of the bucket can be listed or downloaded: backups, photos/logos, trash. */
const READABLE = ["backups/", "shops/", "trash/"];
const readable = (key: string) => READABLE.some((p) => key.startsWith(p)) && !key.includes("..");

adminRoutes.get("/objects", async (c) => {
  const prefix = c.req.query("prefix") ?? "";
  if (!readable(prefix)) return c.json({ error: "invalid_input", fields: ["prefix"] }, 400);
  const page = await c.env.PHOTOS.list({ prefix, cursor: c.req.query("cursor") || undefined, limit: 1000 });
  return c.json({
    objects: page.objects.map((o) => ({ key: o.key, size: o.size, uploaded: o.uploaded.toISOString() })),
    cursor: page.truncated ? page.cursor : null,
  });
});

adminRoutes.get("/object", async (c) => {
  const key = c.req.query("key") ?? "";
  if (!readable(key)) return c.json({ error: "invalid_input", fields: ["key"] }, 400);
  const obj = await c.env.PHOTOS.get(key);
  if (!obj) return c.json({ error: "not_found" }, 404);
  return new Response(obj.body, { headers: { "content-type": "application/octet-stream", "content-length": String(obj.size) } });
});


// ---- Admin dashboard (src/admin/) ----
// Counts, times and error names across all shops. No customer names, numbers or money (shared/admin.ts).

const IST_DAY = "substr(datetime(at, '+330 minutes'), 1, 10)";

adminRoutes.get("/overview", async (c) => {
  const now = new Date();
  const nowIso = now.toISOString();
  const today = todayIST(now);
  const days = Array.from({ length: ADMIN_DAYS }, (_, i) => addDays(today, i - ADMIN_DAYS + 1));
  const from = istDayStartUTC(days[0]);
  const weekFrom = istDayStartUTC(addDays(today, -6));
  const dayAgo = new Date(now.getTime() - DAY_MS).toISOString();
  const db = c.env.DB;
  const q = (sql: string, ...args: unknown[]) => db.prepare(sql).bind(...args);

  const res = await db.batch([
    q("SELECT id, name, owner_name, phone, plan, trial_ends_at, paid_until, created_at, last_backup_at FROM shops ORDER BY created_at"),
    q("SELECT shop_id, count(*) AS n FROM customers GROUP BY shop_id"),
    q(
      `SELECT shop_id, status, count(*) AS n,
         sum(created_at >= ?) AS week,
         sum(status IN ('received', 'stitching') AND due_date < ?) AS overdue,
         sum(wa_received_at IS NOT NULL OR wa_ready_at IS NOT NULL) AS wa,
         sum(bill IS NOT NULL) AS bills
       FROM orders GROUP BY shop_id, status`,
      weekFrom,
      today,
    ),
    q("SELECT shop_id, count(*) AS n, coalesce(sum(bytes), 0) AS bytes, count(DISTINCT order_id) AS orders FROM order_photos GROUP BY shop_id"),
    q("SELECT shop_id, count(*) AS n FROM staff WHERE active = 1 GROUP BY shop_id"),
    q("SELECT shop_id, count(*) AS n, max(last_seen_at) AS seen FROM sessions WHERE expires_at > ? GROUP BY shop_id", nowIso),
    q("SELECT shop_id, max(at) AS at FROM audit_log GROUP BY shop_id"),
    q(
      `SELECT shop_id, ${IST_DAY} AS d, count(*) AS n, sum(entity = 'order' AND action = 'created') AS orders
       FROM audit_log WHERE at >= ? GROUP BY shop_id, d`,
      from,
    ),
    q(`SELECT ${IST_DAY} AS d, count(*) AS n FROM error_log WHERE at >= ? GROUP BY d`, from),
    q("SELECT shop_id, count(*) AS n FROM error_log WHERE at >= ? AND shop_id IS NOT NULL GROUP BY shop_id", weekFrom),
    q("SELECT count(*) AS n FROM error_log WHERE at >= ?", dayAgo),
    q("SELECT at, source, route, name, shop_id FROM error_log ORDER BY at DESC LIMIT 50"),
    q("SELECT at, shop_id, entity, action FROM audit_log ORDER BY at DESC LIMIT 60"),
  ]);
  type R = Record<string, unknown>;
  const rows = (i: number) => (res[i].results ?? []) as R[];
  const byShop = (i: number) => new Map(rows(i).map((r) => [r.shop_id as string, r]));
  const num = (v: unknown) => Number(v ?? 0);

  const customers = byShop(1);
  const photos = byShop(3);
  const staffN = byShop(4);
  const sessionsN = byShop(5);
  const lastAction = byShop(6);
  const errors7d = byShop(9);
  const dayIndex = new Map(days.map((d, i) => [d, i]));
  const lateBefore = now.getTime() - BACKUP_LATE_HOURS * 60 * 60 * 1000;

  const shopsOut: AdminShop[] = rows(0).map((s) => {
    const id = s.id as string;
    const state = planState({ plan: s.plan as Plan, trialEndsAt: s.trial_ends_at as string, paidUntil: (s.paid_until as string) ?? null }, now);
    const status = Object.fromEntries(STATUSES.map((k) => [k, 0])) as Record<Status, number>;
    let week = 0, overdue = 0, wa = 0, bills = 0;
    for (const o of rows(2).filter((r) => r.shop_id === id)) {
      status[o.status as Status] = num(o.n);
      week += num(o.week);
      overdue += num(o.overdue);
      wa += num(o.wa);
      bills += num(o.bills);
    }
    const daily = days.map(() => 0);
    for (const a of rows(7).filter((r) => r.shop_id === id)) {
      const i = dayIndex.get(a.d as string);
      if (i !== undefined) daily[i] = num(a.n);
    }
    const lastBackupAt = (s.last_backup_at as string) ?? null;
    return {
      id,
      name: s.name as string,
      ownerName: s.owner_name as string,
      phone: s.phone as string,
      plan: state.plan,
      locked: state.locked,
      daysLeft: state.daysLeft,
      createdAt: s.created_at as string,
      lastSeenAt: (sessionsN.get(id)?.seen as string) ?? null,
      lastActionAt: (lastAction.get(id)?.at as string) ?? null,
      devices: num(sessionsN.get(id)?.n),
      staff: num(staffN.get(id)?.n),
      customers: num(customers.get(id)?.n),
      orders: Object.values(status).reduce((a, b) => a + b, 0),
      ordersWeek: week,
      overdue,
      status,
      ordersWithPhotos: num(photos.get(id)?.orders),
      waSent: wa,
      billsEdited: bills,
      photos: num(photos.get(id)?.n),
      photoBytes: num(photos.get(id)?.bytes),
      lastBackupAt,
      backupLate: !lastBackupAt || Date.parse(lastBackupAt) < lateBefore,
      errors7d: num(errors7d.get(id)?.n),
      daily,
    };
  });

  const daily = { orders: days.map(() => 0), actions: days.map(() => 0), errors: days.map(() => 0) };
  for (const a of rows(7)) {
    const i = dayIndex.get(a.d as string);
    if (i === undefined) continue;
    daily.actions[i] += num(a.n);
    daily.orders[i] += num(a.orders);
  }
  for (const e of rows(8)) {
    const i = dayIndex.get(e.d as string);
    if (i !== undefined) daily.errors[i] = num(e.n);
  }
  const sum = (f: (s: AdminShop) => number) => shopsOut.reduce((a, s) => a + f(s), 0);
  const activeSince = (iso: string) => shopsOut.filter((s) => [s.lastSeenAt, s.lastActionAt].some((t) => t && t >= iso)).length;

  return c.json<AdminOverview>({
    generatedAt: nowIso,
    days,
    totals: {
      shops: shopsOut.length,
      activeToday: activeSince(istDayStartUTC(today)),
      active7d: activeSince(weekFrom),
      customers: sum((s) => s.customers),
      orders: sum((s) => s.orders),
      ordersWeek: sum((s) => s.ordersWeek),
      photos: sum((s) => s.photos),
      photoBytes: sum((s) => s.photoBytes),
      dbBytes: num(res[0].meta?.size_after),
      errors24h: num(rows(10)[0]?.n),
      errors7d: daily.errors.slice(-7).reduce((a, b) => a + b, 0),
      backupsLate: shopsOut.filter((s) => s.backupLate).length,
    },
    daily,
    shops: shopsOut,
    errors: rows(11).map((e) => ({
      at: e.at as string,
      source: e.source as AdminError["source"],
      route: e.route as string,
      name: e.name as string,
      shopId: (e.shop_id as string) ?? null,
    })),
    feed: rows(12).map((a) => ({ at: a.at as string, shopId: a.shop_id as string, entity: a.entity as string, action: a.action as string })),
  });
});
