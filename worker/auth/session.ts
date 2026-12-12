import { and, eq, gt } from "drizzle-orm";
import { getCookie, setCookie, deleteCookie } from "hono/cookie";
import { createMiddleware } from "hono/factory";
import type { Context } from "hono";
import { sessions, shops, users } from "../db/schema";
import { randomToken, sha256Hex } from "./crypto";
import { planState } from "../../shared/plan";
import type { AppEnv } from "../types";

export const COOKIE_NAME = "kt_session";
export const SESSION_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;
const SEEN_EVERY_MS = 10 * 60 * 1000;

function cookieOpts(c: Context<AppEnv>) {
  return {
    httpOnly: true,
    secure: c.env.DEV_INSECURE_COOKIE !== "1",
    sameSite: "Lax" as const,
    path: "/",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  };
}

/** New session: the cookie holds the token, the database holds only its SHA-256 hash. */
export async function startSession(c: Context<AppEnv>, userId: string, shopId: string): Promise<void> {
  const token = randomToken();
  await c.var.db.insert(sessions).values({
    tokenHash: await sha256Hex(token),
    userId,
    shopId,
    expiresAt: new Date(Date.now() + SESSION_DAYS * DAY_MS).toISOString(),
  });
  setCookie(c, COOKIE_NAME, token, cookieOpts(c));
}

export async function endSession(c: Context<AppEnv>): Promise<void> {
  const token = getCookie(c, COOKIE_NAME);
  if (token) await c.var.db.delete(sessions).where(eq(sessions.tokenHash, await sha256Hex(token)));
  deleteCookie(c, COOKIE_NAME, { path: "/" });
}

/**
 * Tenancy middleware. 401 without a live session. Otherwise sets c.var.auth (shopId from the
 * session) and c.var.shop. Every route after this must filter its queries by c.var.auth.shopId.
 */
export const requireSession = createMiddleware<AppEnv>(async (c, next) => {
  const token = getCookie(c, COOKIE_NAME);
  if (!token) return c.json({ error: "unauthorized" }, 401);
  const tokenHash = await sha256Hex(token);
  const [row] = await c.var.db
    .select({ s: sessions, role: users.role, shop: shops })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .innerJoin(shops, eq(shops.id, sessions.shopId))
    .where(and(eq(sessions.tokenHash, tokenHash), gt(sessions.expiresAt, new Date().toISOString())))
    .limit(1);
  if (!row) {
    deleteCookie(c, COOKIE_NAME, { path: "/" });
    return c.json({ error: "unauthorized" }, 401);
  }
  c.set("auth", { userId: row.s.userId, shopId: row.s.shopId, role: row.role, tokenHash });
  c.set("shop", row.shop);
  // "Last opened the app" for the admin dashboard. At most one write per device every 10 minutes (free tier).
  const now = Date.now();
  if (!row.s.lastSeenAt || now - Date.parse(row.s.lastSeenAt) > SEEN_EVERY_MS) {
    await c.var.db.update(sessions).set({ lastSeenAt: new Date(now).toISOString() }).where(eq(sessions.tokenHash, tokenHash));
  }
  await next();
});

/**
 * Read-only lock. A trial past trial_ends_at, or a paid plan past paid_until, becomes plan = locked.
 * Reading still works; every write returns 402.
 */
export const planGuard = createMiddleware<AppEnv>(async (c, next) => {
  const shop = c.var.shop;
  const state = planState(shop);
  if (state.locked && shop.plan !== "locked") {
    await c.var.db.update(shops).set({ plan: "locked" }).where(eq(shops.id, shop.id));
    c.set("shop", { ...shop, plan: "locked" });
  }
  const isWrite = !["GET", "HEAD", "OPTIONS"].includes(c.req.method);
  if (state.locked && isWrite) return c.json({ error: "shop_locked" }, 402);
  await next();
});
