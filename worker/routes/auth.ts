import { Hono } from "hono";
import { and, eq, isNull } from "drizzle-orm";
import { shops, users } from "../db/schema";
import { loginSchema, type LoginShop, type Me } from "../../shared/schemas";
import { verifyPin } from "../auth/pinHash";
import { getLockState, recordAttempt } from "../auth/lockout";
import { endSession, requireSession, startSession } from "../auth/session";
import type { AppEnv } from "../types";

export const authRoutes = new Hono<AppEnv>();

// Public: shop name + user names for the "tap your name" login screen.
authRoutes.get("/shop", async (c) => {
  const db = c.var.db;
  const [shop] = await db.select().from(shops).where(eq(shops.id, c.env.SHOP_ID)).limit(1);
  if (!shop) return c.json({ error: "shop_not_found" }, 404);
  const list = await db
    .select({ id: users.id, name: users.name })
    .from(users)
    .where(and(eq(users.shopId, shop.id), isNull(users.disabledAt)))
    .orderBy(users.createdAt);
  return c.json<LoginShop>({ name: shop.name, nameMr: shop.nameMr, defaultLang: shop.defaultLang, users: list });
});

authRoutes.post("/login", async (c) => {
  const parsed = loginSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "invalid_input" }, 400);
  const { userId, pin } = parsed.data;
  const shopId = c.env.SHOP_ID;
  const db = c.var.db;

  const [user] = await db
    .select()
    .from(users)
    .where(and(eq(users.id, userId), eq(users.shopId, shopId), isNull(users.disabledAt)))
    .limit(1);
  if (!user) return c.json({ error: "wrong_pin", remaining: 0 }, 401);

  const lock = await getLockState(db, shopId, userId);
  if (lock.locked) return c.json({ error: "locked", retryAfterMs: lock.retryAfterMs }, 429);

  const ip = c.req.header("cf-connecting-ip") ?? "local";
  const ok = await verifyPin(pin, user.pinSalt, user.pinHash);
  await recordAttempt(db, { shopId, userId, ip, ok });
  if (!ok) {
    const after = await getLockState(db, shopId, userId);
    if (after.locked) return c.json({ error: "locked", retryAfterMs: after.retryAfterMs }, 429);
    return c.json({ error: "wrong_pin", remaining: after.remaining }, 401);
  }

  await startSession(c, user.id, shopId);
  return c.json({ ok: true });
});

authRoutes.post("/logout", async (c) => {
  await endSession(c);
  return c.json({ ok: true });
});

authRoutes.get("/me", requireSession, async (c) => {
  const { userId, shopId } = c.var.auth;
  const [row] = await c.var.db
    .select({ user: users, shop: shops })
    .from(users)
    .innerJoin(shops, eq(shops.id, users.shopId))
    .where(and(eq(users.id, userId), eq(users.shopId, shopId)))
    .limit(1);
  if (!row) return c.json({ error: "unauthorized" }, 401);
  return c.json<Me>({
    user: { id: row.user.id, name: row.user.name, role: row.user.role },
    shop: { id: row.shop.id, name: row.shop.name, nameMr: row.shop.nameMr, defaultLang: row.shop.defaultLang },
  });
});
