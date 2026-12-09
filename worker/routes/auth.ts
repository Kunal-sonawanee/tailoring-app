import { Hono } from "hono";
import { eq, sql } from "drizzle-orm";
import { shops, users } from "../db/schema";
import { loginSchema, signupSchema } from "../../shared/schemas";
import { trialEndsAt } from "../../shared/plan";
import { hashPin, newSalt, verifyPin } from "../auth/crypto";
import { endSession, startSession } from "../auth/session";
import { readJson } from "../validate";
import { isUniqueError } from "../db/errors";
import type { AppEnv } from "../types";

export const MAX_FAILED_PINS = 5;
export const LOCK_MINUTES = 15;

export const authRoutes = new Hono<AppEnv>();

// Sign-up: creates the shop and its owner, then logs in. No OTP in v1.
authRoutes.post("/signup", async (c) => {
  const input = await readJson(c, signupSchema);
  if (!input.ok) return input.res;
  const { phone, pin, shopName, ownerName } = input.data;
  const db = c.var.db;

  const [taken] = await db.select({ id: users.id }).from(users).where(eq(users.phone, phone)).limit(1);
  if (taken) return c.json({ error: "phone_taken" }, 409);

  const now = new Date();
  const shopId = crypto.randomUUID();
  const userId = crypto.randomUUID();
  const salt = newSalt();
  try {
    await db.batch([
      db.insert(shops).values({
        id: shopId,
        name: shopName,
        ownerName,
        phone,
        trialEndsAt: trialEndsAt(now),
        createdAt: now.toISOString(),
      }),
      db.insert(users).values({
        id: userId,
        shopId,
        name: ownerName,
        phone,
        pinHash: await hashPin(pin, salt),
        pinSalt: salt,
        role: "owner",
        createdAt: now.toISOString(),
      }),
    ]);
  } catch (e) {
    // Two sign-ups with the same phone at once: the UNIQUE index catches the second.
    if (isUniqueError(e)) return c.json({ error: "phone_taken" }, 409);
    throw e;
  }

  await startSession(c, userId, shopId);
  return c.json({ ok: true }, 201);
});

// Login: phone + PIN. 5 wrong PINs lock that phone for 15 minutes.
authRoutes.post("/login", async (c) => {
  const input = await readJson(c, loginSchema);
  if (!input.ok) return input.res;
  const { phone, pin } = input.data;
  const db = c.var.db;

  const [user] = await db.select().from(users).where(eq(users.phone, phone)).limit(1);
  if (!user) {
    // Same work and answer as a wrong PIN, so the response doesn't reveal which phones exist.
    await hashPin(pin, "00000000000000000000000000000000");
    return c.json({ error: "wrong_pin", remaining: MAX_FAILED_PINS }, 401);
  }

  const now = Date.now();
  if (user.lockedUntil && Date.parse(user.lockedUntil) > now) {
    return c.json({ error: "locked", retryAfterSec: Math.ceil((Date.parse(user.lockedUntil) - now) / 1000) }, 429);
  }

  if (await verifyPin(pin, user.pinSalt, user.pinHash)) {
    if (user.failedAttempts > 0 || user.lockedUntil) {
      await db.update(users).set({ failedAttempts: 0, lockedUntil: null }).where(eq(users.id, user.id));
    }
    await startSession(c, user.id, user.shopId);
    return c.json({ ok: true });
  }

  // Count in SQL so two wrong PINs sent at once both count.
  const [{ failedAttempts }] = await db
    .update(users)
    .set({ failedAttempts: sql`${users.failedAttempts} + 1` })
    .where(eq(users.id, user.id))
    .returning({ failedAttempts: users.failedAttempts });
  if (failedAttempts >= MAX_FAILED_PINS) {
    const lockedUntil = new Date(now + LOCK_MINUTES * 60_000).toISOString();
    await db.update(users).set({ failedAttempts: 0, lockedUntil }).where(eq(users.id, user.id));
    return c.json({ error: "locked", retryAfterSec: LOCK_MINUTES * 60 }, 429);
  }
  return c.json({ error: "wrong_pin", remaining: MAX_FAILED_PINS - failedAttempts }, 401);
});

authRoutes.post("/logout", async (c) => {
  await endSession(c);
  return c.json({ ok: true });
});
