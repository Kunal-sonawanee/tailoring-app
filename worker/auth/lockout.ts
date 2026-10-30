import { and, desc, eq, gt } from "drizzle-orm";
import { ulid } from "ulidx";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import { loginAttempts } from "../db/schema";
import type * as schema from "../db/schema";

export const MAX_USER_FAILURES = 5; // per user, then locked
export const LOCK_MS = 15 * 60 * 1000;
export const MAX_SHOP_FAILURES_PER_HOUR = 30; // stops guessing across users / many IPs
const HOUR_MS = 60 * 60 * 1000;

type Db = DrizzleD1Database<typeof schema>;

export type LockState = { locked: false; remaining: number } | { locked: true; retryAfterMs: number };

/** Lock state for a user: 5 wrong PINs since the last success, within 15 minutes → locked. */
export async function getLockState(db: Db, shopId: string, userId: string, now = Date.now()): Promise<LockState> {
  const shopFails = await db
    .select({ at: loginAttempts.at })
    .from(loginAttempts)
    .where(and(eq(loginAttempts.shopId, shopId), eq(loginAttempts.ok, 0), gt(loginAttempts.at, now - HOUR_MS)))
    .orderBy(loginAttempts.at)
    .limit(MAX_SHOP_FAILURES_PER_HOUR);
  if (shopFails.length >= MAX_SHOP_FAILURES_PER_HOUR) {
    return { locked: true, retryAfterMs: shopFails[0].at + HOUR_MS - now };
  }

  const recent = await db
    .select({ ok: loginAttempts.ok, at: loginAttempts.at })
    .from(loginAttempts)
    .where(and(eq(loginAttempts.userId, userId), gt(loginAttempts.at, now - LOCK_MS)))
    .orderBy(desc(loginAttempts.at))
    .limit(MAX_USER_FAILURES);
  let fails = 0;
  for (const a of recent) {
    if (a.ok) break;
    fails++;
  }
  if (fails >= MAX_USER_FAILURES) {
    // The lock ends 15 minutes after the newest failure.
    return { locked: true, retryAfterMs: recent[0].at + LOCK_MS - now };
  }
  return { locked: false, remaining: MAX_USER_FAILURES - fails };
}

export async function recordAttempt(db: Db, a: { shopId: string; userId: string; ip: string; ok: boolean; at?: number }) {
  await db.insert(loginAttempts).values({
    id: ulid(),
    shopId: a.shopId,
    userId: a.userId,
    ip: a.ip,
    ok: a.ok ? 1 : 0,
    at: a.at ?? Date.now(),
  });
}
