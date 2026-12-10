// Staff names the owner can tag on a garment ("who is stitching this"). No logins: that's v2.
// Nobody is deleted: a person who leaves is set inactive, so old orders keep their name.
import { Hono } from "hono";
import { and, asc, eq, inArray } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import type * as schema from "../db/schema";
import { staff, type StaffRow } from "../db/schema";
import { staffCreateSchema, staffPatchSchema, type Staff, type StaffWork } from "../../shared/schemas";
import { istDayStartUTC, todayIST } from "../../shared/dates";
import { readJson } from "../validate";
import type { AppEnv } from "../types";
import { audit } from "../audit";
import type { AuditChange } from "../../shared/audit";

export const staffRoutes = new Hono<AppEnv>();

type Db = DrizzleD1Database<typeof schema>;

const toStaff = (r: StaffRow): Staff => ({ id: r.id, name: r.name, active: r.active === 1 });

/** id → name for this shop's staff (active or not). */
export async function staffNames(db: Db, shopId: string, ids?: string[]): Promise<Map<string, string>> {
  if (ids && !ids.length) return new Map();
  const where = ids ? and(eq(staff.shopId, shopId), inArray(staff.id, ids)) : eq(staff.shopId, shopId);
  const rows = await db.select({ id: staff.id, name: staff.name }).from(staff).where(where);
  return new Map(rows.map((r) => [r.id, r.name]));
}

staffRoutes.get("/", async (c) => {
  const rows = await c.var.db
    .select()
    .from(staff)
    .where(eq(staff.shopId, c.var.auth.shopId))
    .orderBy(asc(staff.name));
  return c.json(rows.map(toStaff));
});

// Work per person, in pieces (a garment ×2 counts 2), from the garments tagged in orders.
// One row per person who has work, plus staffId null for garments nobody is tagged on.
staffRoutes.get("/work", async (c) => {
  const today = todayIST();
  const monthStart = istDayStartUTC(`${today.slice(0, 8)}01`);
  const { results } = await c.env.DB.prepare(
    `SELECT staffId,
       SUM(CASE WHEN status IN ('received','stitching') THEN q ELSE 0 END) AS working,
       SUM(CASE WHEN status IN ('received','stitching') AND due < ?1 THEN q ELSE 0 END) AS late,
       SUM(CASE WHEN status = 'ready' THEN q ELSE 0 END) AS ready,
       SUM(CASE WHEN status = 'delivered' THEN q ELSE 0 END) AS delivered,
       SUM(CASE WHEN status IN ('ready','delivered') AND ready_at >= ?2 THEN q ELSE 0 END) AS doneThisMonth,
       SUM(q) AS total
     FROM (SELECT json_extract(j.value, '$.staffId') AS staffId, COALESCE(json_extract(j.value, '$.quantity'), 1) AS q,
             o.status, o.due_date AS due, o.ready_at
           FROM orders o, json_each(o.items) j
           WHERE o.shop_id = ?3 AND o.status != 'cancelled')
     GROUP BY staffId`,
  )
    .bind(today, monthStart, c.var.auth.shopId)
    .all<StaffWork>();
  return c.json(results.map((r) => ({ ...r, staffId: r.staffId || null })));
});

staffRoutes.post("/", async (c) => {
  if (c.var.auth.role !== "owner") return c.json({ error: "not_found" }, 404);
  const input = await readJson(c, staffCreateSchema);
  if (!input.ok) return input.res;
  const [row] = await c.var.db
    .insert(staff)
    .values({ id: crypto.randomUUID(), shopId: c.var.auth.shopId, name: input.data.name, createdAt: new Date().toISOString() })
    .returning();
  await audit(c, { entity: "staff", entityId: row.id, action: "created", changes: [{ k: "name", from: "", to: row.name }] });
  return c.json(toStaff(row), 201);
});

staffRoutes.patch("/:id", async (c) => {
  if (c.var.auth.role !== "owner") return c.json({ error: "not_found" }, 404);
  const input = await readJson(c, staffPatchSchema);
  if (!input.ok) return input.res;
  const { name, active } = input.data;
  const changes: Partial<StaffRow> = {};
  if (name !== undefined) changes.name = name;
  if (active !== undefined) changes.active = active ? 1 : 0;
  const where = and(eq(staff.id, c.req.param("id")), eq(staff.shopId, c.var.auth.shopId));
  const [old] = await c.var.db.select().from(staff).where(where).limit(1);
  if (!old) return c.json({ error: "not_found" }, 404);
  const [row] = Object.keys(changes).length ? await c.var.db.update(staff).set(changes).where(where).returning() : [old];
  const diff: AuditChange[] = [];
  if (old.name !== row.name) diff.push({ k: "name", from: old.name, to: row.name });
  if (old.active !== row.active) diff.push({ k: "status", from: old.active ? "active" : "inactive", to: row.active ? "active" : "inactive" });
  await audit(c, { entity: "staff", entityId: row.id, action: "edited", changes: diff });
  return c.json(toStaff(row));
});
