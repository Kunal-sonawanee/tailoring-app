// Writes history entries (shared/audit.ts). `auditStmt` gives a statement to put in the same D1 batch as the
// change itself, so the change and its history are saved together; `audit` runs one on its own.
import type { Context } from "hono";
import { and, desc, eq, sql } from "drizzle-orm";
import { auditLog } from "./db/schema";
import type { AuditAction, AuditChange, AuditEntity, AuditEvent } from "../shared/audit";
import type { AppEnv } from "./types";

type Entry = { entity: AuditEntity; entityId: string; action: AuditAction; changes?: AuditChange[] };

export function auditStmt(c: Context<AppEnv>, e: Entry, at = new Date().toISOString()): D1PreparedStatement {
  return c.env.DB.prepare(
    "INSERT INTO audit_log (id, shop_id, entity, entity_id, action, changes, user_id, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
  ).bind(crypto.randomUUID(), c.var.auth.shopId, e.entity, e.entityId, e.action, JSON.stringify(e.changes ?? []), c.var.auth.userId, at);
}

/** Saves one entry. An "edited" entry with no changes is skipped (nothing really changed). */
export async function audit(c: Context<AppEnv>, e: Entry): Promise<void> {
  if (e.action === "edited" && !e.changes?.length) return;
  await auditStmt(c, e).run();
}

/** Newest first, this shop only. */
export async function history(c: Context<AppEnv>, entity: AuditEntity, entityId: string): Promise<AuditEvent[]> {
  const rows = await c.var.db
    .select({ id: auditLog.id, at: auditLog.at, action: auditLog.action, changes: auditLog.changes })
    .from(auditLog)
    .where(and(eq(auditLog.shopId, c.var.auth.shopId), eq(auditLog.entity, entity), eq(auditLog.entityId, entityId)))
    .orderBy(desc(auditLog.at), sql`rowid DESC`)
    .limit(200);
  return rows.map((r) => ({ id: r.id, at: r.at, action: r.action as AuditAction, changes: safeParse(r.changes) }));
}

function safeParse(s: string): AuditChange[] {
  try {
    const v = JSON.parse(s);
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}
