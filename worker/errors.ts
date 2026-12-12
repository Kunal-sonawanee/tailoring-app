// Error log for the admin dashboard (the `error_log` table). Only where it happened and the error's name:
// never request data, messages or customer details (CLAUDE.md rule 8). Writing it must never cause an error itself.
import type { Bindings } from "./types";

export const ERROR_DAYS = 30;
/** One shop's phones can't fill the table: past this many app errors in an hour, the rest are dropped. */
export const APP_ERRORS_PER_HOUR = 30;

export type ErrorEntry = { shopId: string | null; source: "api" | "app" | "cron"; route: string; name: string };

export async function logError(env: Bindings, e: ErrorEntry, now = new Date()): Promise<void> {
  try {
    await env.DB.prepare("INSERT INTO error_log (id, shop_id, source, route, name, at) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(crypto.randomUUID(), e.shopId, e.source, e.route.slice(0, 100), e.name.slice(0, 60) || "Error", now.toISOString())
      .run();
  } catch {
    // The log is a convenience; a failed write is not worth a second error.
  }
}

/** Hourly: errors older than ERROR_DAYS go. */
export async function pruneErrors(env: Bindings, now = new Date()): Promise<void> {
  const before = new Date(now.getTime() - ERROR_DAYS * 24 * 60 * 60 * 1000).toISOString();
  await env.DB.prepare("DELETE FROM error_log WHERE at < ?").bind(before).run();
}
