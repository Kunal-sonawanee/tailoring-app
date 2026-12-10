import { describe, expect, it } from "vitest";
import { env } from "cloudflare:workers";
import { api, item, newCustomer, newOrder, newShop } from "./helpers";
import { canMove, priority } from "../shared/orders";
import type { CustomerDetail, OrderDetail, OrderListItem } from "../shared/schemas";

describe("create order", () => {
  it("numbers orders per shop from 1001, never reused", async () => {
    const a = await newShop();
    const b = await newShop();
    const ca = await newCustomer(a.cookie);
    const cb = await newCustomer(b.cookie);
    expect((await newOrder(a.cookie, ca.id)).orderNo).toBe(1001);
    expect((await newOrder(a.cookie, ca.id)).orderNo).toBe(1002);
    expect((await newOrder(b.cookie, cb.id)).orderNo).toBe(1001);
    // Cancelling doesn't free the number.
    const o = await newOrder(a.cookie, ca.id);
    await api("POST", `/orders/${o.id}/status`, { cookie: a.cookie, body: { status: "cancelled" } });
    expect((await newOrder(a.cookie, ca.id)).orderNo).toBe(1004);
  });

  it("gives distinct numbers to orders created at the same moment", async () => {
    const { cookie } = await newShop();
    const { id } = await newCustomer(cookie);
    const all = await Promise.all([1, 2, 3, 4, 5].map(() => newOrder(cookie, id)));
    expect(new Set(all.map((o) => o.orderNo)).size).toBe(5);
  });

  it("snapshots measurements: later master edits don't change the order", async () => {
    const { cookie } = await newShop();
    const { id } = await newCustomer(cookie);
    await api("PUT", `/customers/${id}/measurements`, { cookie, body: { measurements: { length: 14, chest: 34 } } });
    const o = await newOrder(cookie, id, { measurements: { length: 14, chest: 34, inseam: 30 } });
    expect(o.items[0].measurements).toEqual({ length: 14, chest: 34 }); // inseam isn't a blouse field

    await api("PUT", `/customers/${id}/measurements`, { cookie, body: { measurements: { length: 99 } } });
    const again = (await (await api("GET", `/orders/${o.id}`, { cookie })).json()) as OrderDetail;
    expect(again.items[0].measurements).toEqual({ length: 14, chest: 34 });
  });

  it("always saves the order's measurements to the customer, under the garment type", async () => {
    const { cookie } = await newShop();
    const { id } = await newCustomer(cookie);
    await api("PUT", `/customers/${id}/measurements`, { cookie, body: { measurements: { length: 14, ankle: 6 } } });
    await newOrder(cookie, id, { measurements: { length: 15, chest: 35 }, saveToMaster: false }); // the flag is ignored now
    const c = (await (await api("GET", `/customers/${id}`, { cookie })).json()) as CustomerDetail;
    expect(c.garmentMeasurements).toEqual({ blouse: { length: 15, chest: 35 } });
    expect(c.measurements).toEqual({ length: 14, ankle: 6 }); // the older single set is left as it was
    expect(c.measurementsUpdatedAt).toMatch(/^\d{4}-/);
  });

  it("checks design options against the garment; values can be the tailor's own text", async () => {
    const { cookie } = await newShop();
    const { id } = await newCustomer(cookie);
    const ok = await newOrder(cookie, id, { design: { front_neck: "boat", back_neck: "मोराचा आकार", lining: "yes" } });
    expect(ok.items[0].design).toEqual({ front_neck: "boat", back_neck: "मोराचा आकार", lining: "yes" });
    const post = (i: Record<string, unknown>) => api("POST", "/orders", { cookie, body: { customerId: id, items: [item(i)], dueDate: "2026-12-20" } });
    expect((await post({ design: { collar: "mandarin" } })).status).toBe(400); // blouse has no collar option
    expect((await post({ design: { sleeve: "x".repeat(41) } })).status).toBe(400);
    expect((await post({ design: { sleeve: "  " } })).status).toBe(400);
  });

  it("takes several garments in one order, each with its own snapshot", async () => {
    const { cookie } = await newShop();
    const { id } = await newCustomer(cookie);
    const res = await api("POST", "/orders", {
      cookie,
      body: {
        customerId: id,
        dueDate: "2026-12-20",
        saveToMaster: true,
        items: [
          item({ garment: "blouse", measurements: { length: 14, chest: 34, seat: 40 }, color: "#d32f2f" }),
          item({ garment: "kurti", quantity: 2, measurements: { length: 40, hip: 38 }, design: { fit: "anarkali" } }),
          item({ garment: "custom", name: "Frock", measurements: { length: 30 } }),
        ],
      },
    });
    expect(res.status).toBe(201);
    const o = (await res.json()) as OrderDetail;
    expect(o.orderNo).toBe(1001);
    expect(o.items.map((i) => [i.garment, i.name, i.quantity])).toEqual([
      ["blouse", null, 1],
      ["kurti", null, 2],
      ["custom", "Frock", 1],
    ]);
    expect(o.items[0]).toMatchObject({ measurements: { length: 14, chest: 34 }, staffId: null, staffName: null });
    expect(o.items[0]).not.toHaveProperty("color"); // fabric colour was dropped: it's in the fabric photo
    // Each garment type keeps its own numbers: the blouse's length doesn't overwrite the kurti's.
    const c = (await (await api("GET", `/customers/${id}`, { cookie })).json()) as CustomerDetail;
    expect(c.garmentMeasurements).toEqual({
      blouse: { length: 14, chest: 34 },
      kurti: { length: 40, hip: 38 },
      "custom:frock": { length: 30 },
    });
    expect(o.items.map((i) => i.letter)).toEqual(["A", "B", "C"]);
    expect(c.orders[0].items).toEqual([
      { garment: "blouse", name: null, quantity: 1, staffName: null },
      { garment: "kurti", name: null, quantity: 2, staffName: null },
      { garment: "custom", name: "Frock", quantity: 1, staffName: null },
    ]);
  });

  it("needs a name for a custom garment, at least one garment and unique ids", async () => {
    const { cookie } = await newShop();
    const { id } = await newCustomer(cookie);
    const post = (items: object[]) => api("POST", "/orders", { cookie, body: { customerId: id, items, dueDate: "2026-12-20" } });
    expect((await post([item({ garment: "custom" })])).status).toBe(400);
    expect((await post([])).status).toBe(400);
    const one = item();
    expect((await post([one, one])).status).toBe(400);
  });

  it("stores amounts only when the shop uses payments", async () => {
    const { cookie } = await newShop();
    const { id } = await newCustomer(cookie);
    expect(await newOrder(cookie, id, { totalAmount: 1250, advanceAmount: 500 })).toMatchObject({
      totalAmount: 1250,
      advanceAmount: 500,
    });
    await api("PATCH", "/shop", { cookie, body: { usesPayments: false } });
    expect(await newOrder(cookie, id, { totalAmount: 1250 })).toMatchObject({ totalAmount: null });
  });
});

describe("edit order", () => {
  it("edits due date, notes, amounts and garments", async () => {
    const { cookie } = await newShop();
    const { id } = await newCustomer(cookie);
    const o = await newOrder(cookie, id, { totalAmount: 1000 });
    const kurti = item({ garment: "kurti", measurements: { length: 40 } });
    const res = await api("PATCH", `/orders/${o.id}`, {
      cookie,
      body: {
        dueDate: "2026-12-25",
        notes: "Urgent",
        advanceAmount: 300,
        items: [{ ...o.items[0], quantity: 2, measurements: { length: 15 } }, kurti],
      },
    });
    expect(res.status).toBe(200);
    const edited = (await res.json()) as OrderDetail;
    expect(edited).toMatchObject({ dueDate: "2026-12-25", notes: "Urgent", totalAmount: 1000, advanceAmount: 300 });
    expect(edited.items.map((i) => [i.id, i.quantity, i.measurements])).toEqual([
      [o.items[0].id, 2, { length: 15 }],
      [kurti.id, 1, { length: 40 }],
    ]);
    expect((await api("PATCH", `/orders/${o.id}`, { cookie, body: { advanceAmount: 2000 } })).status).toBe(400);
  });
});

describe("status steps", () => {
  it("moves one step at a time and stamps ready_at / delivered_at", async () => {
    const { cookie } = await newShop();
    const { id } = await newCustomer(cookie);
    const o = await newOrder(cookie, id);
    const move = (status: string) => api("POST", `/orders/${o.id}/status`, { cookie, body: { status } });

    expect((await move("ready")).status).toBe(409); // can't skip Stitching
    expect((await move("stitching")).status).toBe(200);
    const ready = (await (await move("ready")).json()) as OrderDetail;
    expect(ready.readyAt).toBeTruthy();
    const delivered = (await (await move("delivered")).json()) as OrderDetail;
    expect(delivered.deliveredAt).toBeTruthy();
    expect((await move("cancelled")).status).toBe(409); // delivered can't be cancelled

    const back = (await (await move("ready")).json()) as OrderDetail;
    expect(back.deliveredAt).toBeNull();
    expect(back.readyAt).toBe(ready.readyAt);
    const back2 = (await (await move("stitching")).json()) as OrderDetail;
    expect(back2.readyAt).toBeNull();
  });

  it("a double tap moves the order only once", async () => {
    const { cookie } = await newShop();
    const { id } = await newCustomer(cookie);
    const o = await newOrder(cookie, id);
    const results = await Promise.all(
      [1, 2].map(() => api("POST", `/orders/${o.id}/status`, { cookie, body: { status: "stitching" } })),
    );
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    const row = await env.DB.prepare("SELECT status FROM orders WHERE id = ?").bind(o.id).first<{ status: string }>();
    expect(row!.status).toBe("stitching");
  });

  it("canMove rules", () => {
    expect(canMove("received", "stitching")).toBe(true);
    expect(canMove("stitching", "received")).toBe(true);
    expect(canMove("received", "delivered")).toBe(false);
    expect(canMove("ready", "cancelled")).toBe(true);
    expect(canMove("cancelled", "received")).toBe(false);
  });
});

describe("priority colour (Asia/Kolkata)", () => {
  const today = "2026-12-10";
  it("follows the spec's table", () => {
    expect(priority("received", "2026-12-09", today)).toBe("red");
    expect(priority("stitching", "2026-12-10", today)).toBe("orange");
    expect(priority("received", "2026-12-11", today)).toBe("orange");
    expect(priority("received", "2026-12-12", today)).toBe("yellow");
    expect(priority("received", "2026-12-13", today)).toBe("yellow");
    expect(priority("received", "2026-12-14", today)).toBe("green");
    expect(priority("ready", "2026-12-01", today)).toBe("grey");
    expect(priority("cancelled", "2026-12-01", today)).toBe("grey");
  });
});

describe("order list", () => {
  it("filters by status and searches name, phone or order number", async () => {
    const { cookie } = await newShop();
    const a = await newCustomer(cookie, "Asha");
    const b = await newCustomer(cookie, "Bina");
    const o1 = await newOrder(cookie, a.id);
    await newOrder(cookie, b.id);
    await api("POST", `/orders/${o1.id}/status`, { cookie, body: { status: "stitching" } });

    const list = async (qs: string) =>
      ((await (await api("GET", `/orders${qs}`, { cookie })).json()) as OrderListItem[]).map((o) => o.customerName);
    expect(await list("?status=stitching")).toEqual(["Asha"]);
    expect(await list("?q=bin")).toEqual(["Bina"]);
    expect(await list("?q=1001")).toEqual(["Asha"]);
    expect(await list(`?q=${b.phone}`)).toEqual(["Bina"]);
    expect((await api("GET", "/orders?status=lost", { cookie })).status).toBe(400);
  });

  it("lists one month by due date for the calendar", async () => {
    const { cookie } = await newShop();
    const c = await newCustomer(cookie);
    await newOrder(cookie, c.id, { dueDate: "2027-01-20" });
    await newOrder(cookie, c.id, { dueDate: "2027-01-05" });
    await newOrder(cookie, c.id, { dueDate: "2027-02-01" });
    const res = await api("GET", "/orders?month=2027-01", { cookie });
    expect(((await res.json()) as OrderListItem[]).map((o) => o.dueDate)).toEqual(["2027-01-05", "2027-01-20"]);
    expect((await api("GET", "/orders?month=2027-13", { cookie })).status).toBe(400);
    expect((await api("GET", "/orders?month=2027-01%25", { cookie })).status).toBe(400);
  });
});
