import { Hono } from "hono";
import { and, asc, eq } from "drizzle-orm";
import { garmentTypes } from "../db/schema";
import type { GarmentType } from "../../shared/schemas";
import type { AppEnv } from "../types";

export const garmentRoutes = new Hono<AppEnv>();

garmentRoutes.get("/", async (c) => {
  const rows = await c.var.db
    .select()
    .from(garmentTypes)
    .where(and(eq(garmentTypes.shopId, c.var.auth.shopId), eq(garmentTypes.active, 1)))
    .orderBy(asc(garmentTypes.sortOrder));
  return c.json<GarmentType[]>(
    rows.map((r) => ({
      id: r.id,
      key: r.key,
      labelMr: r.labelMr,
      labelHi: r.labelHi,
      labelEn: r.labelEn,
      fields: JSON.parse(r.fieldsJson),
      sortOrder: r.sortOrder,
    })),
  );
});
