import { and, eq, gt, isNull } from "drizzle-orm";
import { getCookie, setCookie, deleteCookie } from "hono/cookie";
import { createMiddleware } from "hono/factory";
import type { Context } from "hono";
import { sessions, users } from "../db/schema";
import { randomToken, sha256Hex } from "./pinHash";
import type { AppEnv } from "../types";

export const COOKIE_NAME = "sa_session";
export const SESSION_DAYS = 90;
const DAY_MS = 24 * 60 * 60 * 1000;

function cookieOpts(c: Context<AppEnv>) {
  return {
    httpOnly: true,
    secure: c.env.DEV_INSECURE_COOKIE !== "1",
    sameSite: "Lax" as const,
    path: "/",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  };
}

export async function startSession(c: Context<AppEnv>, userId: string, shopId: string): Promise<void> {
  const token = randomToken();
  const now = Date.now();
  await c.var.db.insert(sessions).values({
    id: await sha256Hex(token),
    userId,
    shopId,
    createdAt: now,
    lastSeenAt: now,
    expiresAt: now + SESSION_DAYS * DAY_MS,
  });
  setCookie(c, COOKIE_NAME, token, cookieOpts(c));
}

export async function endSession(c: Context<AppEnv>): Promise<void> {
  const token = getCookie(c, COOKIE_NAME);
  if (token) await c.var.db.delete(sessions).where(eq(sessions.id, await sha256Hex(token)));
  deleteCookie(c, COOKIE_NAME, { path: "/" });
}

/** Rejects with 401 unless there's a live session for an enabled user. Sets c.var.auth. */
export const requireSession = createMiddleware<AppEnv>(async (c, next) => {
  const token = getCookie(c, COOKIE_NAME);
  if (!token) return c.json({ error: "unauthorized" }, 401);
  const id = await sha256Hex(token);
  const now = Date.now();
  const [row] = await c.var.db
    .select({ s: sessions, role: users.role })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.id, id), gt(sessions.expiresAt, now), isNull(users.disabledAt)))
    .limit(1);
  if (!row) {
    deleteCookie(c, COOKIE_NAME, { path: "/" });
    return c.json({ error: "unauthorized" }, 401);
  }
  // Sliding expiry: refresh at most once a day.
  if (now - row.s.lastSeenAt > DAY_MS) {
    await c.var.db
      .update(sessions)
      .set({ lastSeenAt: now, expiresAt: now + SESSION_DAYS * DAY_MS })
      .where(eq(sessions.id, id));
    setCookie(c, COOKIE_NAME, token, cookieOpts(c));
  }
  c.set("auth", { userId: row.s.userId, shopId: row.s.shopId, role: row.role, sessionId: id });
  await next();
});

export const requireOwner = createMiddleware<AppEnv>(async (c, next) => {
  if (c.var.auth.role !== "owner") return c.json({ error: "forbidden" }, 403);
  await next();
});
