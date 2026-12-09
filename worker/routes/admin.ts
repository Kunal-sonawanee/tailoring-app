// Kantex-only routes: manual PIN reset and plan changes (v1 has no OTP and no online payments).
// Call with header `Authorization: Bearer <ADMIN_SECRET>`. Without the secret set, these routes don't exist.
import { Hono } from "hono";
import { eq } from "drizzle-orm";
import { sessions, shops, users } from "../db/schema";
import { adminResetPinSchema, adminSetPlanSchema } from "../../shared/schemas";
import { hashPin, newSalt, safeEqual } from "../auth/crypto";
import { readJson } from "../validate";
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
