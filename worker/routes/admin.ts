// Kantex-only routes: manual PIN reset and plan changes (v1 has no OTP and no online payments).
// Call with header `Authorization: Bearer <ADMIN_SECRET>`. Without the secret set, these routes don't exist.
import { Hono } from "hono";
import { eq } from "drizzle-orm";
import { sessions, shops, users } from "../db/schema";
import { adminResetPinSchema, adminSetPlanSchema } from "../../shared/schemas";
import { hashPin, newSalt, safeEqual } from "../auth/crypto";
import { readJson } from "../validate";
import { backupShop } from "../backup";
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

