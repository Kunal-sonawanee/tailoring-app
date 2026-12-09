import { Hono } from "hono";
import { and, asc, desc, eq, inArray, lte, or, sql, type SQL } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import type * as schema from "../db/schema";
import { customers, orderPhotos, orders, type OrderRow } from "../db/schema";
import {
  orderCreateSchema,
  orderPatchSchema,
  statusSchema,
  whatsappSchema,
  type OrderDetail,
  type OrderItem,
  type OrderItemInput,
  type OrderItemView,
  type OrderListItem,
} from "../../shared/schemas";
import { garmentByKey, type Measurements } from "../../shared/garments";
import { canMove, STATUSES, type Status } from "../../shared/orders";
import { readJson } from "../validate";
import { containsPattern, likeEsc } from "./customers";
import { staffNames } from "./staff";
import type { AppEnv } from "../types";

export const orderRoutes = new Hono<AppEnv>();

type Db = DrizzleD1Database<typeof schema>;

/** Orders of one shop, joined with the customer name. Newest first unless sorted by due date. */
export async function listOrders(
  db: Db,
  shopId: string,
  f: {
    customerId?: string;
    status?: Status;
    statuses?: Status[];
    dueTo?: string;
    q?: string;
    byDue?: boolean;
    /** Only orders with a garment tagged to this staff member. */
    staffId?: string;
  } = {},
): Promise<OrderListItem[]> {
  const where: (SQL | undefined)[] = [eq(orders.shopId, shopId)];
  if (f.customerId) where.push(eq(orders.customerId, f.customerId));
  if (f.status) where.push(eq(orders.status, f.status));
  if (f.statuses) where.push(inArray(orders.status, f.statuses));
  if (f.dueTo) where.push(lte(orders.dueDate, f.dueTo));
  if (f.staffId) {
    where.push(sql`EXISTS (SELECT 1 FROM json_each(${orders.items}) WHERE json_extract(value, '$.staffId') = ${f.staffId})`);
  }
  if (f.q) {
    const q = f.q.trim();
    const digits = q.replace(/\D/g, "");
    const match: SQL[] = [likeEsc(customers.name, containsPattern(q))];
    if (digits.length >= 3) match.push(likeEsc(customers.phone, containsPattern(digits)));
    if (/^\d+$/.test(q)) match.push(eq(orders.orderNo, Number(q)));
    where.push(or(...match));
  }
  const rows = await db
    .select({
      id: orders.id,
      orderNo: orders.orderNo,
      items: orders.items,
      dueDate: orders.dueDate,
      status: orders.status,
      customerId: orders.customerId,
      customerName: customers.name,
      customerPhone: customers.phone,
      totalAmount: orders.totalAmount,
      advanceAmount: orders.advanceAmount,
      waReceivedAt: orders.waReceivedAt,
      waReadyAt: orders.waReadyAt,
    })
    .from(orders)
    .innerJoin(customers, and(eq(customers.id, orders.customerId), eq(customers.shopId, orders.shopId)))
    .where(and(...where))
    .orderBy(...(f.byDue ? [asc(orders.dueDate), asc(orders.orderNo)] : [desc(orders.orderNo)]))
    .limit(200);
  const names = await staffNames(db, shopId);
  return rows.map((r) => ({
    ...r,
    items: parseItems(r.items).map((i) => ({
      garment: i.garment,
      name: i.name,
      quantity: i.quantity,
      staffName: (i.staffId && names.get(i.staffId)) || null,
    })),
  }));
}

export function parseItems(json: string): OrderItem[] {
  try {
    const v = JSON.parse(json) as OrderItem[];
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

/** Keeps only the fields this garment shows. */
function pickFields(garmentKey: string, m: Measurements): Measurements {
  const fields = garmentByKey(garmentKey)?.fields ?? [];
  return Object.fromEntries(Object.entries(m).filter(([k]) => (fields as readonly string[]).includes(k)));
}

/** Validated input → what we store. Design option keys were already checked by the schema. */
function cleanItems(input: OrderItemInput[]): OrderItem[] {
  return input.map((i) => ({
    id: i.id.toLowerCase(),
    garment: i.garment,
    name: i.garment === "custom" ? (i.name ?? null) : null,
    quantity: i.quantity ?? 1,
    design: i.design ?? {},
    staffId: i.staffId || null,
    measurements: pickFields(i.garment, i.measurements as Measurements),
  }));
}

/** All garments' measurements in one set (a later garment wins on the same field), for saving to the customer. */
function mergedMeasurements(items: OrderItem[]): Measurements {
  return Object.assign({}, ...items.map((i) => i.measurements));
}

/** True when every tagged staff id belongs to this shop. */
async function staffOk(db: Db, shopId: string, items: OrderItem[]): Promise<boolean> {
  const ids = [...new Set(items.map((i) => i.staffId).filter((x): x is string => !!x))];
  return (await staffNames(db, shopId, ids)).size === ids.length;
}

function badAdvance(total: number | null | undefined, advance: number | null | undefined) {
  return total != null && advance != null && advance > total;
}

/** Merges order measurements into the customer's master set, in SQL (json_patch). */
function saveToMasterStmt(env: AppEnv["Bindings"], shopId: string, customerId: string, m: Measurements, now: string) {
  return env.DB.prepare(
    `UPDATE customers SET measurements = json_patch(coalesce(measurements, '{}'), ?), measurements_updated_at = ?
     WHERE id = ? AND shop_id = ?`,
  ).bind(JSON.stringify(m), now, customerId, shopId);
}

async function loadDetail(db: Db, shopId: string, id: string): Promise<OrderDetail | null> {
  const [row] = await db
    .select({ o: orders, cName: customers.name, cPhone: customers.phone })
    .from(orders)
    .innerJoin(customers, eq(customers.id, orders.customerId))
    .where(and(eq(orders.id, id), eq(orders.shopId, shopId)))
    .limit(1);
  if (!row) return null;
  const photos = await db
    .select({ id: orderPhotos.id, kind: orderPhotos.kind, itemId: orderPhotos.itemId })
    .from(orderPhotos)
    .where(and(eq(orderPhotos.orderId, id), eq(orderPhotos.shopId, shopId)))
    .orderBy(asc(orderPhotos.createdAt));
  const o = row.o;
  const raw = parseItems(o.items);
  const names = await staffNames(db, shopId, [...new Set(raw.map((i) => i.staffId).filter((x): x is string => !!x))]);
  // Built field by field: older orders may carry fields we no longer use (e.g. a fabric colour).
  const items: OrderItemView[] = raw.map((i) => ({
    id: i.id,
    garment: i.garment,
    name: i.name,
    quantity: i.quantity,
    design: i.design,
    measurements: i.measurements,
    staffId: i.staffId ?? null,
    staffName: (i.staffId && names.get(i.staffId)) || null,
  }));
  return {
    id: o.id,
    orderNo: o.orderNo,
    items,
    notes: o.notes,
    dueDate: o.dueDate,
    status: o.status,
    totalAmount: o.totalAmount,
    advanceAmount: o.advanceAmount,
    readyAt: o.readyAt,
    deliveredAt: o.deliveredAt,
    waReceivedAt: o.waReceivedAt,
    waReadyAt: o.waReadyAt,
    createdAt: o.createdAt,
    customer: { id: o.customerId, name: row.cName, phone: row.cPhone },
    photos,
  };
}

orderRoutes.get("/", async (c) => {
  const status = c.req.query("status");
  if (status && !(STATUSES as readonly string[]).includes(status)) return c.json({ error: "invalid_input" }, 400);
  const q = (c.req.query("q") ?? "").trim().slice(0, 50);
  const staffId = c.req.query("staff")?.slice(0, 40);
  return c.json(
    await listOrders(c.var.db, c.var.auth.shopId, { status: status as Status | undefined, q: q || undefined, staffId: staffId || undefined }),
  );
});

// Create: takes the next order number from shops.next_order_no in the same D1 batch (one transaction).
orderRoutes.post("/", async (c) => {
  const input = await readJson(c, orderCreateSchema);
  if (!input.ok) return input.res;
  const d = input.data;
  const shopId = c.var.auth.shopId;
  if (badAdvance(d.totalAmount, d.advanceAmount)) return c.json({ error: "invalid_input", fields: ["advanceAmount"] }, 400);

  const [cust] = await c.var.db
    .select({ id: customers.id })
    .from(customers)
    .where(and(eq(customers.id, d.customerId), eq(customers.shopId, shopId)))
    .limit(1);
  if (!cust) return c.json({ error: "not_found" }, 404);

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const items = cleanItems(d.items);
  if (!(await staffOk(c.var.db, shopId, items))) return c.json({ error: "not_found" }, 404);
  const usesPayments = c.var.shop.usesPayments === 1;
  const stmts = [
    c.env.DB.prepare("UPDATE shops SET next_order_no = next_order_no + 1 WHERE id = ?").bind(shopId),
    c.env.DB.prepare(
      `INSERT INTO orders (id, shop_id, order_no, customer_id, items, notes,
         due_date, status, total_amount, advance_amount, created_at, updated_at)
       SELECT ?, id, next_order_no - 1, ?, ?, ?, ?, 'received', ?, ?, ?, ? FROM shops WHERE id = ?`,
    ).bind(
      id,
      d.customerId,
      JSON.stringify(items),
      d.notes || null,
      d.dueDate,
      usesPayments ? (d.totalAmount ?? null) : null,
      usesPayments ? (d.advanceAmount ?? null) : null,
      now,
      now,
      shopId,
    ),
  ];
  if (d.saveToMaster) stmts.push(saveToMasterStmt(c.env, shopId, d.customerId, mergedMeasurements(items), now));
  await c.env.DB.batch(stmts);

  return c.json(await loadDetail(c.var.db, shopId, id), 201);
});

orderRoutes.get("/:id", async (c) => {
  const detail = await loadDetail(c.var.db, c.var.auth.shopId, c.req.param("id"));
  return detail ? c.json(detail) : c.json({ error: "not_found" }, 404);
});

orderRoutes.patch("/:id", async (c) => {
  const input = await readJson(c, orderPatchSchema);
  if (!input.ok) return input.res;
  const shopId = c.var.auth.shopId;
  const id = c.req.param("id");
  const [cur] = await c.var.db
    .select()
    .from(orders)
    .where(and(eq(orders.id, id), eq(orders.shopId, shopId)))
    .limit(1);
  if (!cur) return c.json({ error: "not_found" }, 404);

  const d = input.data;
  const total = d.totalAmount !== undefined ? d.totalAmount : cur.totalAmount;
  const advance = d.advanceAmount !== undefined ? d.advanceAmount : cur.advanceAmount;
  if (badAdvance(total, advance)) return c.json({ error: "invalid_input", fields: ["advanceAmount"] }, 400);

  const now = new Date().toISOString();
  const changes: Partial<OrderRow> = { updatedAt: now };
  const items = d.items !== undefined ? cleanItems(d.items) : undefined;
  if (items && !(await staffOk(c.var.db, shopId, items))) return c.json({ error: "not_found" }, 404);
  if (items) changes.items = JSON.stringify(items);
  if (d.notes !== undefined) changes.notes = d.notes || null;
  if (d.dueDate !== undefined) changes.dueDate = d.dueDate;
  if (d.totalAmount !== undefined) changes.totalAmount = d.totalAmount;
  if (d.advanceAmount !== undefined) changes.advanceAmount = d.advanceAmount;

  await c.var.db.update(orders).set(changes).where(and(eq(orders.id, id), eq(orders.shopId, shopId)));
  if (d.saveToMaster && items) await saveToMasterStmt(c.env, shopId, cur.customerId, mergedMeasurements(items), now).run();
  // A garment taken out of the order takes its photos with it.
  if (items) {
    const keep = new Set(items.map((i) => i.id));
    const gone = (
      await c.var.db
        .select({ id: orderPhotos.id, r2Key: orderPhotos.r2Key, itemId: orderPhotos.itemId })
        .from(orderPhotos)
        .where(and(eq(orderPhotos.orderId, id), eq(orderPhotos.shopId, shopId)))
    ).filter((p) => p.itemId && !keep.has(p.itemId));
    for (const p of gone) {
      await c.env.PHOTOS.delete(p.r2Key);
      await c.var.db.delete(orderPhotos).where(and(eq(orderPhotos.id, p.id), eq(orderPhotos.shopId, shopId)));
    }
  }
  return c.json(await loadDetail(c.var.db, shopId, id));
});

// One step forward, one step back, or cancel. Stamps ready_at / delivered_at (and clears them on a step back).
orderRoutes.post("/:id/status", async (c) => {
  const input = await readJson(c, statusSchema);
  if (!input.ok) return input.res;
  const to = input.data.status;
  const shopId = c.var.auth.shopId;
  const id = c.req.param("id");
  const [cur] = await c.var.db
    .select({ status: orders.status })
    .from(orders)
    .where(and(eq(orders.id, id), eq(orders.shopId, shopId)))
    .limit(1);
  if (!cur) return c.json({ error: "not_found" }, 404);
  if (!canMove(cur.status, to)) return c.json({ error: "bad_status" }, 409);

  const now = new Date().toISOString();
  const changes: Partial<OrderRow> = { status: to, updatedAt: now };
  if (to === "ready") changes.readyAt = cur.status === "delivered" ? undefined : now;
  if (to === "delivered") changes.deliveredAt = now;
  if (cur.status === "delivered" && to === "ready") changes.deliveredAt = null;
  if (cur.status === "ready" && to === "stitching") changes.readyAt = null;

  // `status = cur.status` makes a double tap harmless: the second one changes nothing.
  const done = await c.var.db
    .update(orders)
    .set(changes)
    .where(and(eq(orders.id, id), eq(orders.shopId, shopId), eq(orders.status, cur.status)))
    .returning({ id: orders.id });
  if (!done.length) return c.json({ error: "bad_status" }, 409);
  return c.json(await loadDetail(c.var.db, shopId, id));
});


// The app opens WhatsApp itself (a link opened after waiting for the server is often blocked on phones);
// this records the tap so the order shows "sent". It records the tap, not delivery.
orderRoutes.post("/:id/whatsapp", async (c) => {
  const input = await readJson(c, whatsappSchema);
  if (!input.ok) return input.res;
  const shopId = c.var.auth.shopId;
  const id = c.req.param("id");
  const now = new Date().toISOString();
  const done = await c.var.db
    .update(orders)
    .set(input.data.stage === "received" ? { waReceivedAt: now } : { waReadyAt: now })
    .where(and(eq(orders.id, id), eq(orders.shopId, shopId)))
    .returning({ id: orders.id });
  if (!done.length) return c.json({ error: "not_found" }, 404);
  return c.json({ stage: input.data.stage, at: now });
});
