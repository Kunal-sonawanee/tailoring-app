import { and, inArray, isNotNull, lt } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import { customers, loginAttempts, measurements, orderItems, orders, payments, sessions } from "./db/schema";
import type * as schema from "./db/schema";

const DAY_MS = 24 * 60 * 60 * 1000;
export const HARD_DELETE_AFTER_DAYS = 30;

/**
 * Nightly job (cron). Hard-deletes customers soft-deleted 30+ days ago, with all their data.
 * Note: D1 Time Travel can still restore the database to a point before this for up to 30 days.
 */
export async function nightlyCleanup(db: DrizzleD1Database<typeof schema>, now = Date.now()) {
  const gone = await db
    .select({ id: customers.id })
    .from(customers)
    .where(and(isNotNull(customers.deletedAt), lt(customers.deletedAt, now - HARD_DELETE_AFTER_DAYS * DAY_MS)))
    .limit(200);
  const ids = gone.map((r) => r.id);
  if (ids.length) {
    const orderIds = (await db.select({ id: orders.id }).from(orders).where(inArray(orders.customerId, ids))).map((r) => r.id);
    const stmts = [];
    if (orderIds.length) {
      stmts.push(db.delete(payments).where(inArray(payments.orderId, orderIds)));
      stmts.push(db.delete(orderItems).where(inArray(orderItems.orderId, orderIds)));
      stmts.push(db.delete(orders).where(inArray(orders.id, orderIds)));
    }
    stmts.push(db.delete(measurements).where(inArray(measurements.customerId, ids)));
    stmts.push(db.delete(customers).where(inArray(customers.id, ids)));
    await db.batch(stmts as [ (typeof stmts)[number], ...(typeof stmts)[number][] ]);
  }
  await db.delete(sessions).where(lt(sessions.expiresAt, now));
  await db.delete(loginAttempts).where(lt(loginAttempts.at, now - 7 * DAY_MS));
  return { hardDeleted: ids.length };
}
