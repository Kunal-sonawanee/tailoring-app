import { Hono } from "hono";
import { and, asc, eq, or, sql, type AnyColumn, type SQL } from "drizzle-orm";
import { parseOrderRef } from "../../shared/orders";
import { customers, orders } from "../db/schema";
import {
  customerCreateSchema,
  customerPatchSchema,
  putMeasurementsSchema,
  type CustomerDetail,
  type CustomerListItem,
  type CustomerRow,
} from "../../shared/schemas";
import { toLatinDigits } from "../../shared/phone";
import { garmentOfKey, type Measurements } from "../../shared/garments";
import { readJson } from "../validate";
import { isUniqueError } from "../db/errors";
import { listOrders } from "./orders";
import type { AppEnv } from "../types";
import { audit, history } from "../audit";
import { diffMeasurements, type AuditChange } from "../../shared/audit";

export const customerRoutes = new Hono<AppEnv>();

/** LIKE pattern for "contains", with %, _ and \ in the search text taken literally. */
export function containsPattern(s: string): string {
  return `%${s.replace(/[\\%_]/g, (ch) => `\\${ch}`)}%`;
}
export const likeEsc = (col: AnyColumn, pattern: string) => sql`${col} LIKE ${pattern} ESCAPE '\\'`;

function parseGarmentMeasurements(json: string | null): Record<string, Measurements> {
  if (!json) return {};
  try {
    return JSON.parse(json) as Record<string, Measurements>;
  } catch {
    return {};
  }
}

export function parseMeasurements(json: string | null): Measurements {
  if (!json) return {};
  try {
    return JSON.parse(json) as Measurements;
  } catch {
    return {};
  }
}

/** Digits typed in a search, without a +91 / 0 prefix: "+91 98220 11111" → "9822011111". */
export function searchDigits(q: string): string {
  const d = toLatinDigits(q).replace(/\D/g, "");
  if (d.length === 12 && d.startsWith("91")) return d.slice(2);
  if (d.length === 11 && d.startsWith("0")) return d.slice(1);
  return d;
}

// Search by name, mobile (any 3+ digits of it, with or without +91) or order number ("1001", "1001B").
// Empty q lists everyone (A–Z).
customerRoutes.get("/", async (c) => {
  const shopId = c.var.auth.shopId;
  const q = (c.req.query("q") ?? "").trim().slice(0, 50);
  const digits = searchDigits(q);
  const match: SQL[] = [];
  if (q) match.push(likeEsc(customers.name, containsPattern(q)));
  if (digits.length >= 3) match.push(likeEsc(customers.phone, containsPattern(digits)));
  const ref = parseOrderRef(toLatinDigits(q));
  if (ref) {
    match.push(
      sql`EXISTS (SELECT 1 FROM ${orders} WHERE ${orders.customerId} = ${customers.id}
            AND ${orders.shopId} = ${shopId} AND ${orders.orderNo} = ${ref.orderNo})`,
    );
  }
  const rows = await c.var.db
    .select({
      id: customers.id,
      name: customers.name,
      phone: customers.phone,
      // Cancelled orders don't count. Business = the orders' totals (whole rupees).
      // Written out in full: inside a one-table select, Drizzle leaves column names unqualified.
      orderCount: sql<number>`(SELECT COUNT(*) FROM orders o WHERE o.customer_id = customers.id
        AND o.shop_id = ${shopId} AND o.status != 'cancelled')`,
      business: sql<number>`(SELECT COALESCE(SUM(o.total_amount), 0) FROM orders o WHERE o.customer_id = customers.id
        AND o.shop_id = ${shopId} AND o.status != 'cancelled')`,
    })
    .from(customers)
    .where(and(eq(customers.shopId, shopId), match.length ? or(...match) : undefined))
    .orderBy(asc(sql`lower(${customers.name})`))
    .limit(50);
  return c.json<CustomerRow[]>(rows);
});

customerRoutes.post("/", async (c) => {
  const input = await readJson(c, customerCreateSchema);
  if (!input.ok) return input.res;
  const row = {
    id: crypto.randomUUID(),
    shopId: c.var.auth.shopId,
    name: input.data.name,
    phone: input.data.phone ?? "",
    notes: input.data.notes || null,
    createdAt: new Date().toISOString(),
  };
  try {
    await c.var.db.insert(customers).values(row);
  } catch (e) {
    if (isUniqueError(e)) return c.json({ error: "phone_taken" }, 409);
    throw e;
  }
  await audit(c, { entity: "customer", entityId: row.id, action: "created" });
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
    garmentMeasurements: parseGarmentMeasurements(row.garmentMeasurements),
    measurementsUpdatedAt: row.measurementsUpdatedAt,
    orders: await listOrders(c.var.db, shopId, { customerId: row.id }),
  });
});

// History of this customer: name/phone changes and saved measurements (newest first).
customerRoutes.get("/:id/history", async (c) => {
  const id = c.req.param("id");
  const [row] = await c.var.db
    .select({ id: customers.id })
    .from(customers)
    .where(and(eq(customers.id, id), eq(customers.shopId, c.var.auth.shopId)))
    .limit(1);
  if (!row) return c.json({ error: "not_found" }, 404);
  return c.json(await history(c, "customer", id));
});

customerRoutes.patch("/:id", async (c) => {
  const input = await readJson(c, customerPatchSchema);
  if (!input.ok) return input.res;
  const { notes, ...rest } = input.data;
  const changes = { ...rest, ...(notes !== undefined ? { notes: notes || null } : {}) };
  const where = and(eq(customers.id, c.req.param("id")), eq(customers.shopId, c.var.auth.shopId));
  try {
    const [old] = await c.var.db.select().from(customers).where(where).limit(1);
    if (!old) return c.json({ error: "not_found" }, 404);
    const [row] = Object.keys(changes).length ? await c.var.db.update(customers).set(changes).where(where).returning() : [old];
    if (!row) return c.json({ error: "not_found" }, 404);
    const diff: AuditChange[] = [];
    if (old.name !== row.name) diff.push({ k: "name", from: old.name, to: row.name });
    if (old.phone !== row.phone) diff.push({ k: "phone", from: old.phone, to: row.phone });
    if ((old.notes ?? null) !== (row.notes ?? null)) diff.push({ k: "notes", from: old.notes, to: row.notes });
    await audit(c, { entity: "customer", entityId: row.id, action: "edited", changes: diff });
    return c.json<CustomerListItem>({ id: row.id, name: row.name, phone: row.phone });
  } catch (e) {
    if (isUniqueError(e)) return c.json({ error: "phone_taken" }, 409);
    throw e;
  }
});

// Saves one garment's measurements (replaces that garment's set; other garments stay).
// Without `garment`: replaces the older single set (old app versions).
customerRoutes.put("/:id/measurements", async (c) => {
  const input = await readJson(c, putMeasurementsSchema);
  if (!input.ok) return input.res;
  const { garment, measurements } = input.data;
  const shopId = c.var.auth.shopId;
  const id = c.req.param("id");
  const now = new Date().toISOString();
  if (!garment) {
    const [row] = await c.var.db
      .update(customers)
      .set({ measurements: JSON.stringify(measurements), measurementsUpdatedAt: now })
      .where(and(eq(customers.id, id), eq(customers.shopId, shopId)))
      .returning({ id: customers.id });
    if (!row) return c.json({ error: "not_found" }, 404);
    return c.json({ measurements, measurementsUpdatedAt: now });
  }
  if (!garmentOfKey(garment)) return c.json({ error: "invalid_input", fields: ["garment"] }, 400);
  const [old] = await c.var.db
    .select({ gm: customers.garmentMeasurements })
    .from(customers)
    .where(and(eq(customers.id, id), eq(customers.shopId, shopId)))
    .limit(1);
  if (!old) return c.json({ error: "not_found" }, 404);
  // json_set with the key as a JSON path segment: replace this garment's whole set in one statement.
  const res = await c.env.DB.prepare(
    `UPDATE customers SET garment_measurements = json_set(coalesce(garment_measurements, '{}'), ?, json(?)),
       measurements_updated_at = ?
     WHERE id = ? AND shop_id = ?`,
  )
    .bind(`$."${garment.replace(/"/g, "")}"`, JSON.stringify(measurements), now, id, shopId)
    .run();
  if (!res.meta.changes) return c.json({ error: "not_found" }, 404);
  const before = parseGarmentMeasurements(old.gm)[garment] ?? {};
  await audit(c, { entity: "customer", entityId: id, action: "measurements", changes: diffMeasurements(null, before, measurements, garment) });
  return c.json({ garment, measurements, measurementsUpdatedAt: now });
});
