// Staff names the owner can tag on a garment ("who is stitching this"). No logins: that's v2.
// Nobody is deleted: a person who leaves is set inactive, so old orders keep their name.
import { Hono } from "hono";
import { and, asc, eq, inArray } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import type * as schema from "../db/schema";
import { staff, type StaffRow } from "../db/schema";
import { staffCreateSchema, staffPatchSchema, type Staff } from "../../shared/schemas";
import { readJson } from "../validate";
import type { AppEnv } from "../types";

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

staffRoutes.post("/", async (c) => {
  if (c.var.auth.role !== "owner") return c.json({ error: "not_found" }, 404);
  const input = await readJson(c, staffCreateSchema);
  if (!input.ok) return input.res;
  const [row] = await c.var.db
    .insert(staff)
    .values({ id: crypto.randomUUID(), shopId: c.var.auth.shopId, name: input.data.name, createdAt: new Date().toISOString() })
    .returning();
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
  const [row] = Object.keys(changes).length
    ? await c.var.db.update(staff).set(changes).where(where).returning()
    : await c.var.db.select().from(staff).where(where).limit(1);
  return row ? c.json(toStaff(row)) : c.json({ error: "not_found" }, 404);
});
