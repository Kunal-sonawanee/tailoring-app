import { Hono } from "hono";
import { and, desc, eq, isNull, ne, sql } from "drizzle-orm";
import { customers, measurements } from "../db/schema";
import {
  checkPhoneSchema,
  customerInputSchema,
  searchSchema,
  ulidSchema,
  type Customer,
  type CustomerProfile,
} from "../../shared/schemas";
import { likeEscape, normalizeName, parseSearchQuery, rankMatch } from "../../shared/search";
import { normalizePhone } from "../../shared/phone";
import { requireOwner } from "../auth/session";
import { toMeasurement } from "./measurements";
import type { AppEnv } from "../types";

export const customerRoutes = new Hono<AppEnv>();

const SEARCH_LIMIT = 20;

function toCustomer(r: typeof customers.$inferSelect): Customer {
  return {
    id: r.id,
    customerNo: r.customerNo,
    name: r.name,
    phone: r.phone,
    area: r.area,
    notes: r.notes,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  };
}

const live = (shopId: string) => and(eq(customers.shopId, shopId), isNull(customers.deletedAt));

// POST, not GET: search text is names/phone numbers and must not end up in URLs or logs.
customerRoutes.post("/search", async (c) => {
  const parsed = searchSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "invalid_input" }, 400);
  const q = parseSearchQuery(parsed.data.q);
  if (!q) return c.json<Customer[]>([]);
  const { shopId } = c.var.auth;

  let match;
  if (q.digits) {
    const byNo = sql`${customers.customerNo} = ${Number(q.digits)}`;
    match =
      q.digits.length >= 4
        ? sql`(${byNo} OR ${customers.phone} LIKE ${`%${q.digits}%`})`
        : byNo;
  } else {
    match = sql`${customers.nameNorm} LIKE ${`%${likeEscape(q.text)}%`} ESCAPE '\\'`;
  }

  const rows = await c.var.db
    .select()
    .from(customers)
    .where(and(live(shopId), match))
    .orderBy(desc(customers.updatedAt))
    .limit(50);
  rows.sort((a, b) => rankMatch(a, q) - rankMatch(b, q));
  return c.json<Customer[]>(rows.slice(0, SEARCH_LIMIT).map(toCustomer));
});

customerRoutes.get("/recent", async (c) => {
  const rows = await c.var.db
    .select()
    .from(customers)
    .where(live(c.var.auth.shopId))
    .orderBy(desc(customers.updatedAt))
    .limit(15);
  return c.json<Customer[]>(rows.map(toCustomer));
});

customerRoutes.get("/next-no", async (c) => {
  // Includes soft-deleted rows: their numbers stay reserved until the hard delete.
  const [row] = await c.var.db
    .select({ max: sql<number | null>`MAX(${customers.customerNo})` })
    .from(customers)
    .where(eq(customers.shopId, c.var.auth.shopId));
  return c.json({ next: (row?.max ?? 0) + 1 });
});

customerRoutes.get("/areas", async (c) => {
  const rows = await c.var.db
    .select({ area: customers.area, n: sql<number>`COUNT(*)` })
    .from(customers)
    .where(and(live(c.var.auth.shopId), ne(customers.area, "")))
    .groupBy(customers.area)
    .orderBy(desc(sql`COUNT(*)`))
    .limit(12);
  return c.json(rows.map((r) => r.area));
});

customerRoutes.post("/check-phone", async (c) => {
  const parsed = checkPhoneSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "invalid_input" }, 400);
  const phone = normalizePhone(parsed.data.phone);
  if (!phone) return c.json<Customer[]>([]);
  const rows = await c.var.db
    .select()
    .from(customers)
    .where(
      and(
        live(c.var.auth.shopId),
        eq(customers.phone, phone),
        parsed.data.excludeId ? ne(customers.id, parsed.data.excludeId) : undefined,
      ),
    )
    .limit(5);
  return c.json<Customer[]>(rows.map(toCustomer));
});

customerRoutes.get("/:id", async (c) => {
  const { shopId } = c.var.auth;
  const id = c.req.param("id");
  const db = c.var.db;
  const [row] = await db
    .select()
    .from(customers)
    .where(and(eq(customers.id, id), live(shopId)))
    .limit(1);
  if (!row) return c.json({ error: "not_found" }, 404);

  const all = await db
    .select()
    .from(measurements)
    .where(and(eq(measurements.shopId, shopId), eq(measurements.customerId, id), isNull(measurements.deletedAt)))
    .orderBy(desc(measurements.takenAt));
  const latest = new Map<string, (typeof all)[number]>();
  const counts: Record<string, number> = {};
  for (const m of all) {
    if (!latest.has(m.garmentTypeId)) latest.set(m.garmentTypeId, m);
    counts[m.garmentTypeId] = (counts[m.garmentTypeId] ?? 0) + 1;
  }
  return c.json<CustomerProfile>({ customer: toCustomer(row), latest: [...latest.values()].map(toMeasurement), counts });
});

// Create or update. The client makes the ULID, so repeating the same request is harmless (needed for offline sync).
customerRoutes.put("/:id", async (c) => {
  const id = c.req.param("id");
  if (!ulidSchema.safeParse(id).success) return c.json({ error: "invalid_id" }, 400);
  const parsed = customerInputSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "invalid_input", issues: parsed.error.issues }, 400);
  const input = parsed.data;
  const { shopId } = c.var.auth;
  const db = c.var.db;

  const [existing] = await db.select().from(customers).where(eq(customers.id, id)).limit(1);
  if (existing && (existing.shopId !== shopId || existing.deletedAt)) return c.json({ error: "not_found" }, 404);

  const [clash] = await db
    .select({ id: customers.id })
    .from(customers)
    .where(and(eq(customers.shopId, shopId), eq(customers.customerNo, input.customerNo), ne(customers.id, id)))
    .limit(1);
  if (clash) return c.json({ error: "customer_no_taken" }, 409);

  const now = Date.now();
  const values = {
    customerNo: input.customerNo,
    name: input.name,
    nameNorm: normalizeName(input.name),
    phone: input.phone,
    area: input.area,
    notes: input.notes,
    updatedAt: now,
  };
  if (existing) {
    await db.update(customers).set(values).where(and(eq(customers.id, id), eq(customers.shopId, shopId)));
  } else {
    await db.insert(customers).values({ id, shopId, createdAt: now, ...values });
  }
  const [saved] = await db.select().from(customers).where(eq(customers.id, id)).limit(1);
  return c.json<Customer>(toCustomer(saved), existing ? 200 : 201);
});

// Soft delete (owner only). The nightly cron hard-deletes after 30 days.
customerRoutes.delete("/:id", requireOwner, async (c) => {
  const { shopId } = c.var.auth;
  const id = c.req.param("id");
  const res = await c.var.db
    .update(customers)
    .set({ deletedAt: Date.now(), updatedAt: Date.now() })
    .where(and(eq(customers.id, id), live(shopId)))
    .returning({ id: customers.id });
  if (res.length === 0) return c.json({ error: "not_found" }, 404);
  return c.json({ ok: true });
});
