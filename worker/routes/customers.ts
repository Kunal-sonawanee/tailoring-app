import { Hono } from "hono";
import { and, asc, eq, or, sql, type AnyColumn, type SQL } from "drizzle-orm";
import { customers } from "../db/schema";
import {
  customerCreateSchema,
  customerPatchSchema,
  putMeasurementsSchema,
  type CustomerDetail,
  type CustomerListItem,
} from "../../shared/schemas";
import { toLatinDigits } from "../../shared/phone";
import type { Measurements } from "../../shared/garments";
import { readJson } from "../validate";
import { isUniqueError } from "../db/errors";
import { listOrders } from "./orders";
import type { AppEnv } from "../types";

export const customerRoutes = new Hono<AppEnv>();

/** LIKE pattern for "contains", with %, _ and \ in the search text taken literally. */
export function containsPattern(s: string): string {
  return `%${s.replace(/[\\%_]/g, (ch) => `\\${ch}`)}%`;
}
export const likeEsc = (col: AnyColumn, pattern: string) => sql`${col} LIKE ${pattern} ESCAPE '\\'`;

export function parseMeasurements(json: string | null): Measurements {
  if (!json) return {};
  try {
    return JSON.parse(json) as Measurements;
  } catch {
    return {};
  }
}

// Search by name or phone. Empty q lists everyone (A–Z).
customerRoutes.get("/", async (c) => {
  const shopId = c.var.auth.shopId;
  const q = (c.req.query("q") ?? "").trim().slice(0, 50);
  const digits = toLatinDigits(q).replace(/\D/g, "");
  const match: SQL[] = [];
  if (q) match.push(likeEsc(customers.name, containsPattern(q)));
  if (digits.length >= 3) match.push(likeEsc(customers.phone, containsPattern(digits)));
  const rows = await c.var.db
    .select({ id: customers.id, name: customers.name, phone: customers.phone })
    .from(customers)
    .where(and(eq(customers.shopId, shopId), match.length ? or(...match) : undefined))
    .orderBy(asc(sql`lower(${customers.name})`))
    .limit(50);
  return c.json<CustomerListItem[]>(rows);
});

customerRoutes.post("/", async (c) => {
  const input = await readJson(c, customerCreateSchema);
  if (!input.ok) return input.res;
  const row = {
    id: crypto.randomUUID(),
    shopId: c.var.auth.shopId,
    name: input.data.name,
    phone: input.data.phone,
    notes: input.data.notes || null,
    createdAt: new Date().toISOString(),
  };
  try {
    await c.var.db.insert(customers).values(row);
  } catch (e) {
    if (isUniqueError(e)) return c.json({ error: "phone_taken" }, 409);
    throw e;
  }
  return c.json<CustomerListItem>({ id: row.id, name: row.name, phone: row.phone }, 201);
});

customerRoutes.get("/:id", async (c) => {
  const shopId = c.var.auth.shopId;
  const [row] = await c.var.db
    .select()
    .from(customers)
    .where(and(eq(customers.id, c.req.param("id")), eq(customers.shopId, shopId)))
    .limit(1);
  if (!row) return c.json({ error: "not_found" }, 404);
  return c.json<CustomerDetail>({
    id: row.id,
    name: row.name,
    phone: row.phone,
    notes: row.notes,
    measurements: parseMeasurements(row.measurements),
    measurementsUpdatedAt: row.measurementsUpdatedAt,
    orders: await listOrders(c.var.db, shopId, { customerId: row.id }),
  });
});

customerRoutes.patch("/:id", async (c) => {
  const input = await readJson(c, customerPatchSchema);
  if (!input.ok) return input.res;
  const { notes, ...rest } = input.data;
  const changes = { ...rest, ...(notes !== undefined ? { notes: notes || null } : {}) };
  const where = and(eq(customers.id, c.req.param("id")), eq(customers.shopId, c.var.auth.shopId));
  try {
    const [row] = Object.keys(changes).length
      ? await c.var.db.update(customers).set(changes).where(where).returning()
      : await c.var.db.select().from(customers).where(where).limit(1);
    if (!row) return c.json({ error: "not_found" }, 404);
    return c.json<CustomerListItem>({ id: row.id, name: row.name, phone: row.phone });
  } catch (e) {
    if (isUniqueError(e)) return c.json({ error: "phone_taken" }, 409);
    throw e;
  }
});

// Replaces the whole master measurement set.
customerRoutes.put("/:id/measurements", async (c) => {
  const input = await readJson(c, putMeasurementsSchema);
  if (!input.ok) return input.res;
  const now = new Date().toISOString();
  const [row] = await c.var.db
    .update(customers)
    .set({ measurements: JSON.stringify(input.data.measurements), measurementsUpdatedAt: now })
    .where(and(eq(customers.id, c.req.param("id")), eq(customers.shopId, c.var.auth.shopId)))
    .returning({ id: customers.id });
  if (!row) return c.json({ error: "not_found" }, 404);
  return c.json({ measurements: input.data.measurements, measurementsUpdatedAt: now });
});
