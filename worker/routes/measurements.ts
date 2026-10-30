import { Hono } from "hono";
import { and, desc, eq, isNull } from "drizzle-orm";
import { customers, garmentTypes, measurements } from "../db/schema";
import { measurementInputSchema, ulidSchema, type Measurement } from "../../shared/schemas";
import type { AppEnv } from "../types";

export const measurementRoutes = new Hono<AppEnv>();

export function toMeasurement(r: typeof measurements.$inferSelect): Measurement {
  return {
    id: r.id,
    customerId: r.customerId,
    garmentTypeId: r.garmentTypeId,
    values: JSON.parse(r.valuesJson),
    notes: r.notes,
    takenAt: r.takenAt,
    createdBy: r.createdBy,
  };
}

// History for one customer + garment, newest first. ?garment=<garmentTypeId>
measurementRoutes.get("/customer/:customerId", async (c) => {
  const { shopId } = c.var.auth;
  const garment = c.req.query("garment");
  const rows = await c.var.db
    .select()
    .from(measurements)
    .where(
      and(
        eq(measurements.shopId, shopId),
        eq(measurements.customerId, c.req.param("customerId")),
        garment ? eq(measurements.garmentTypeId, garment) : undefined,
        isNull(measurements.deletedAt),
      ),
    )
    .orderBy(desc(measurements.takenAt))
    .limit(100);
  return c.json<Measurement[]>(rows.map(toMeasurement));
});

// Measurements are never overwritten: every save is a new row. Re-sending the same id is a no-op.
measurementRoutes.put("/:id", async (c) => {
  const id = c.req.param("id");
  if (!ulidSchema.safeParse(id).success) return c.json({ error: "invalid_id" }, 400);
  const parsed = measurementInputSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "invalid_input", issues: parsed.error.issues }, 400);
  const input = parsed.data;
  const { shopId, userId } = c.var.auth;
  const db = c.var.db;

  const [existing] = await db.select().from(measurements).where(eq(measurements.id, id)).limit(1);
  if (existing) {
    if (existing.shopId !== shopId) return c.json({ error: "not_found" }, 404);
    return c.json<Measurement>(toMeasurement(existing));
  }

  const [cust] = await db
    .select({ id: customers.id })
    .from(customers)
    .where(and(eq(customers.id, input.customerId), eq(customers.shopId, shopId), isNull(customers.deletedAt)))
    .limit(1);
  if (!cust) return c.json({ error: "not_found" }, 404);

  const [garment] = await db
    .select({ fieldsJson: garmentTypes.fieldsJson })
    .from(garmentTypes)
    .where(and(eq(garmentTypes.id, input.garmentTypeId), eq(garmentTypes.shopId, shopId)))
    .limit(1);
  if (!garment) return c.json({ error: "not_found" }, 404);

  // Keep only known field keys, in the garment's order.
  const keys: string[] = JSON.parse(garment.fieldsJson).map((f: { key: string }) => f.key);
  const values: Record<string, number> = {};
  for (const k of keys) if (input.values[k] !== undefined) values[k] = input.values[k];
  if (Object.keys(values).length === 0 && !input.notes) return c.json({ error: "empty" }, 400);

  const now = Date.now();
  const row = {
    id,
    shopId,
    customerId: input.customerId,
    garmentTypeId: input.garmentTypeId,
    valuesJson: JSON.stringify(values),
    notes: input.notes,
    // takenAt from the client keeps the real time for offline saves; never in the future.
    takenAt: Math.min(input.takenAt ?? now, now),
    createdBy: userId,
    updatedAt: now,
  };
  await db.batch([
    db.insert(measurements).values(row),
    // Touch the customer so they appear at the top of "recent".
    db.update(customers).set({ updatedAt: now }).where(and(eq(customers.id, input.customerId), eq(customers.shopId, shopId))),
  ]);
  return c.json<Measurement>(toMeasurement({ ...row, deletedAt: null }), 201);
});
