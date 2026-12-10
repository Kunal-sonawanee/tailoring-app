import { Hono } from "hono";
import { and, asc, desc, eq, inArray, like, lte, or, sql, type SQL } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import type * as schema from "../db/schema";
import { customers, orderPhotos, orders, type OrderRow } from "../db/schema";
import { billForNewTotal, billTotals, type Bill } from "../../shared/bill";
import {
  billSchema,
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
import { garmentByKey, measureKey, type Measurements } from "../../shared/garments";
import { assignLetters, canMove, parseOrderRef, STATUSES, type Status } from "../../shared/orders";
import { readJson } from "../validate";
import { isUniqueError } from "../db/errors";
import { containsPattern, likeEsc } from "./customers";
import { staffNames } from "./staff";
import type { AppEnv } from "../types";
import { trashObject } from "../trash";
import { audit, auditStmt, history } from "../audit";
import { diffOrder, type AuditChange } from "../../shared/audit";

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
    /** YYYY-MM: only orders due in this month (calendar view). */
    month?: string;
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
  if (f.month) where.push(like(orders.dueDate, `${f.month}-%`));
  if (f.staffId) {
    where.push(sql`EXISTS (SELECT 1 FROM json_each(${orders.items}) WHERE json_extract(value, '$.staffId') = ${f.staffId})`);
  }
  if (f.q) {
    const q = f.q.trim();
    const digits = q.replace(/\D/g, "");
    const match: SQL[] = [likeEsc(customers.name, containsPattern(q))];
    if (digits.length >= 3) match.push(likeEsc(customers.phone, containsPattern(digits)));
    const ref = parseOrderRef(q); // "1001" or "1001B"
    if (ref) match.push(eq(orders.orderNo, ref.orderNo));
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

/** Stored items. Older orders have no letters yet: they get A, B, C… in order (saved on the next edit). */
export function parseItems(json: string): OrderItem[] {
  try {
    const v = JSON.parse(json) as OrderItem[];
    return Array.isArray(v) ? assignLetters(v) : [];
  } catch {
    return [];
  }
}

export function parseBill(json: string | null): Bill | null {
  try {
    return json ? (JSON.parse(json) as Bill) : null;
  } catch {
    return null;
  }
}

/** Keeps only the fields this garment shows. */
function pickFields(garmentKey: string, m: Measurements): Measurements {
  const fields = garmentByKey(garmentKey)?.fields ?? [];
  return Object.fromEntries(Object.entries(m).filter(([k]) => (fields as readonly string[]).includes(k)));
}

/**
 * Validated input → what we store. Design option keys were already checked by the schema.
 * Letters come from `prev` (the order as saved), so an item keeps its letter; new items get the next ones.
 */
function cleanItems(input: OrderItemInput[], prev: OrderItem[] = []): OrderItem[] {
  const prevLetter = new Map(prev.map((p) => [p.id, p.letter]));
  const lettered = assignLetters(input.map((i) => ({ i, letter: prevLetter.get(i.id.toLowerCase()) ?? null })));
  return lettered.map(({ i, letter }) => ({
    id: i.id.toLowerCase(),
    letter,
    garment: i.garment,
    name: i.garment === "custom" ? (i.name ?? null) : null,
    quantity: i.quantity ?? 1,
    design: i.design ?? {},
    staffId: i.staffId || null,
    measurements: pickFields(i.garment, i.measurements as Measurements),
  }));
}


/** True when every tagged staff id belongs to this shop. */
async function staffOk(db: Db, shopId: string, items: OrderItem[]): Promise<boolean> {
  const ids = [...new Set(items.map((i) => i.staffId).filter((x): x is string => !!x))];
  return (await staffNames(db, shopId, ids)).size === ids.length;
}

function badAdvance(total: number | null | undefined, advance: number | null | undefined) {
  return total != null && advance != null && advance > total;
}

/**
 * Saves the garments' measurements to the customer, per garment type ({ blouse: {…}, kurti: {…} }), merged
 * field by field in SQL (json_patch), so a blouse's numbers never overwrite a kurti's.
 * Returns null when there is nothing to save.
 */
function saveMeasurementsStmt(env: AppEnv["Bindings"], shopId: string, customerId: string, items: OrderItem[], now: string) {
  const patch: Record<string, Measurements> = {};
  for (const i of items) {
    if (!Object.keys(i.measurements).length) continue;
    const key = measureKey(i.garment, i.name);
    patch[key] = { ...patch[key], ...i.measurements };
  }
  if (!Object.keys(patch).length) return null;
  return env.DB.prepare(
    `UPDATE customers SET garment_measurements = json_patch(coalesce(garment_measurements, '{}'), ?),
       measurements_updated_at = ?
     WHERE id = ? AND shop_id = ?`,
  ).bind(JSON.stringify(patch), now, customerId, shopId);
}

function sameMeasurements(a: Measurements, b: Measurements): boolean {
  const ka = Object.keys(a) as (keyof Measurements)[];
  return ka.length === Object.keys(b).length && ka.every((k) => a[k] === b[k]);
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
    .select({ id: orderPhotos.id, kind: orderPhotos.kind, itemId: orderPhotos.itemId, designKey: orderPhotos.designKey })
    .from(orderPhotos)
    .where(and(eq(orderPhotos.orderId, id), eq(orderPhotos.shopId, shopId)))
    .orderBy(asc(orderPhotos.createdAt));
  const o = row.o;
  const raw = parseItems(o.items);
  const names = await staffNames(db, shopId, [...new Set(raw.map((i) => i.staffId).filter((x): x is string => !!x))]);
  // Built field by field: older orders may carry fields we no longer use (e.g. a fabric colour).
  const items: OrderItemView[] = raw.map((i) => ({
    id: i.id,
    letter: i.letter,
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
    updatedAt: o.updatedAt,
    bill: parseBill(o.bill),
    customer: { id: o.customerId, name: row.cName, phone: row.cPhone },
    photos,
  };
}

orderRoutes.get("/", async (c) => {
  const status = c.req.query("status");
  if (status && !(STATUSES as readonly string[]).includes(status)) return c.json({ error: "invalid_input" }, 400);
  const q = (c.req.query("q") ?? "").trim().slice(0, 50);
  const staffId = c.req.query("staff")?.slice(0, 40);
  const month = c.req.query("month");
  if (month !== undefined && !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return c.json({ error: "invalid_input", fields: ["month"] }, 400);
  return c.json(
    await listOrders(c.var.db, c.var.auth.shopId, {
      status: status as Status | undefined,
      q: q || undefined,
      staffId: staffId || undefined,
      month,
      byDue: !!month,
    }),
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

  // Same id sent again (the answer to the first Save was lost on a slow network): that order, not a second one.
  const id = d.id?.toLowerCase() ?? crypto.randomUUID();
  if (d.id) {
    const [seen] = await c.var.db.select({ shopId: orders.shopId }).from(orders).where(eq(orders.id, id)).limit(1);
    if (seen) return seen.shopId === shopId ? c.json(await loadDetail(c.var.db, shopId, id), 200) : c.json({ error: "invalid_input", fields: ["id"] }, 400);
  }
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
  // Measurements taken for an order are the customer's measurements: always saved, per garment.
  const save = saveMeasurementsStmt(c.env, shopId, d.customerId, items, now);
  if (save) stmts.push(save);
  stmts.push(auditStmt(c, { entity: "order", entityId: id, action: "created" }, now));
  try {
    await c.env.DB.batch(stmts);
  } catch (e) {
    // Two copies of the same Save at once: the second hits the primary key; answer with the first one's order.
    if (d.id && isUniqueError(e)) {
      const again = await loadDetail(c.var.db, shopId, id);
      if (again) return c.json(again, 200);
    }
    throw e;
  }

  return c.json(await loadDetail(c.var.db, shopId, id), 201);
});

// History of this order (newest first). Another shop's order: 404.
orderRoutes.get("/:id/history", async (c) => {
  const id = c.req.param("id");
  const [o] = await c.var.db
    .select({ id: orders.id })
    .from(orders)
    .where(and(eq(orders.id, id), eq(orders.shopId, c.var.auth.shopId)))
    .limit(1);
  if (!o) return c.json({ error: "not_found" }, 404);
  return c.json(await history(c, "order", id));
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
  // A cancelled order is closed: no more edits.
  if (cur.status === "cancelled") return c.json({ error: "bad_status" }, 409);
  if (input.data.baseUpdatedAt && input.data.baseUpdatedAt !== cur.updatedAt) return c.json({ error: "edited_elsewhere" }, 409);

  const d = input.data;
  const total = d.totalAmount !== undefined ? d.totalAmount : cur.totalAmount;
  const advance = d.advanceAmount !== undefined ? d.advanceAmount : cur.advanceAmount;
  if (badAdvance(total, advance)) return c.json({ error: "invalid_input", fields: ["advanceAmount"] }, 400);

  const now = new Date().toISOString();
  const changes: Partial<OrderRow> = { updatedAt: now };
  const prevItems = parseItems(cur.items);
  const items = d.items !== undefined ? cleanItems(d.items, prevItems) : undefined;
  if (items && !(await staffOk(c.var.db, shopId, items))) return c.json({ error: "not_found" }, 404);
  if (items) changes.items = JSON.stringify(items);
  if (d.notes !== undefined) changes.notes = d.notes || null;
  if (d.dueDate !== undefined) changes.dueDate = d.dueDate;
  if (d.totalAmount !== undefined) changes.totalAmount = d.totalAmount;
  // A new total on the order form wins: the edited bill keeps its words but drops its prices.
  const bill = parseBill(cur.bill);
  if (bill && d.totalAmount !== undefined && d.totalAmount !== cur.totalAmount) {
    changes.bill = JSON.stringify(billForNewTotal(bill, d.totalAmount));
  }
  if (d.advanceAmount !== undefined) changes.advanceAmount = d.advanceAmount;

  // Only if nobody saved in between (checked again in the same statement, so two saves can't both win).
  const saved = await c.var.db
    .update(orders)
    .set(changes)
    .where(and(eq(orders.id, id), eq(orders.shopId, shopId), eq(orders.updatedAt, cur.updatedAt)))
    .returning({ id: orders.id });
  if (!saved.length) return c.json({ error: "edited_elsewhere" }, 409);
  const after = { ...cur, ...changes, items: items ?? prevItems };
  const ids = [...new Set([...prevItems, ...(items ?? [])].map((i) => i.staffId).filter((x): x is string => !!x))];
  const names = await staffNames(c.var.db, shopId, ids);
  await audit(c, {
    entity: "order",
    entityId: id,
    action: "edited",
    changes: diffOrder({ ...cur, items: prevItems }, after, (sid) => (sid ? (names.get(sid) ?? null) : null)),
  });
  // Save only garments that are new or whose numbers changed, so editing an old order (e.g. its due date)
  // never puts old numbers back over the customer's newer ones.
  if (items) {
    const before = new Map(prevItems.map((p) => [p.id, p.measurements]));
    const changed = items.filter((i) => !before.has(i.id) || !sameMeasurements(before.get(i.id)!, i.measurements));
    const save = saveMeasurementsStmt(c.env, shopId, cur.customerId, changed, now);
    if (save) await save.run();
  }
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
      await trashObject(c.env.PHOTOS, p.r2Key, { photoId: p.id, orderId: id });
      await c.var.db.delete(orderPhotos).where(and(eq(orderPhotos.id, p.id), eq(orderPhotos.shopId, shopId)));
    }
  }
  return c.json(await loadDetail(c.var.db, shopId, id));
});

// The tailor's edited bill. Its total becomes the order's total; the advance is saved on the order too.
orderRoutes.put("/:id/bill", async (c) => {
  const input = await readJson(c, billSchema);
  if (!input.ok) return input.res;
  const shopId = c.var.auth.shopId;
  const id = c.req.param("id");
  const [cur] = await c.var.db
    .select({ status: orders.status, items: orders.items, updatedAt: orders.updatedAt, totalAmount: orders.totalAmount, advanceAmount: orders.advanceAmount, bill: orders.bill })
    .from(orders)
    .where(and(eq(orders.id, id), eq(orders.shopId, shopId)))
    .limit(1);
  if (!cur) return c.json({ error: "not_found" }, 404);
  if (cur.status === "cancelled") return c.json({ error: "bad_status" }, 409);

  const { advance, baseUpdatedAt: base, ...rest } = input.data;
  if (base && base !== cur.updatedAt) return c.json({ error: "edited_elsewhere" }, 409);
  const ids = new Set(parseItems(cur.items).map((i) => i.id));
  const lines = rest.lines.map((l) => ({ ...l, itemId: l.itemId?.toLowerCase() ?? null, text: l.text || null }));
  if (lines.some((l) => l.itemId && !ids.has(l.itemId))) return c.json({ error: "bad_item" }, 400);
  const bill: Bill = { lines, discount: rest.discount, note: rest.note || null, subtotal: rest.subtotal };
  const { subtotal, total } = billTotals(bill);
  if (bill.discount > subtotal) return c.json({ error: "invalid_input", fields: ["discount"] }, 400);
  if (advance !== null && advance > total) return c.json({ error: "invalid_input", fields: ["advance"] }, 400);

  const saved = await c.var.db
    .update(orders)
    .set({ bill: JSON.stringify(bill), totalAmount: total, advanceAmount: advance, updatedAt: new Date().toISOString() })
    .where(and(eq(orders.id, id), eq(orders.shopId, shopId), eq(orders.updatedAt, cur.updatedAt)))
    .returning({ id: orders.id });
  if (!saved.length) return c.json({ error: "edited_elsewhere" }, 409);
  const oldDiscount = parseBill(cur.bill)?.discount ?? 0;
  const changes: AuditChange[] = [];
  if (cur.totalAmount !== total) changes.push({ k: "total", from: cur.totalAmount, to: total });
  if (cur.advanceAmount !== advance) changes.push({ k: "advance", from: cur.advanceAmount, to: advance });
  if (oldDiscount !== bill.discount) changes.push({ k: "discount", from: oldDiscount, to: bill.discount });
  await audit(c, { entity: "order", entityId: id, action: "bill", changes });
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
  await audit(c, { entity: "order", entityId: id, action: "status", changes: [{ k: "status", from: cur.status, to }] });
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
  await audit(c, { entity: "order", entityId: id, action: "whatsapp", changes: [{ k: "whatsapp", stage: input.data.stage }] });
  return c.json({ stage: input.data.stage, at: now });
});
