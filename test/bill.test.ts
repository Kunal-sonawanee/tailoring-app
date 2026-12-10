// Editable bill and drawn own designs tied to their design option.
import { describe, expect, it } from "vitest";
import { api, fakeJpeg, newCustomer, newOrder, newShop } from "./helpers";
import { app } from "../worker/index";
import { env } from "cloudflare:workers";
import { billTotals, currentBill, type Bill } from "../shared/bill";
import type { OrderDetail, Photo } from "../shared/schemas";

const put = (cookie: string, id: string, body: unknown) => api("PUT", `/orders/${id}/bill`, { cookie, body });

describe("bill helpers", () => {
  it("one total without prices; sum of lines with prices; discount", () => {
    const b: Bill = { lines: [{ id: "a", itemId: "x", text: null, qty: 2, rate: null }], discount: 0, note: null, subtotal: 900 };
    expect(billTotals(b)).toEqual({ subtotal: 900, total: 900 });
    b.lines[0].rate = 500;
    b.lines.push({ id: "b", itemId: null, text: "Fall-pico", qty: 1, rate: 50 });
    b.discount = 100;
    expect(billTotals(b)).toEqual({ subtotal: 1050, total: 950 });
  });

  it("follows the order's clothes: removed ones go, new ones come", () => {
    const saved: Bill = {
      lines: [
        { id: "l1", itemId: "a", text: "Silk blouse", qty: 1, rate: 600 },
        { id: "l2", itemId: "gone", text: null, qty: 1, rate: 300 },
        { id: "l3", itemId: null, text: "Urgent", qty: 1, rate: 100 },
      ],
      discount: 0,
      note: null,
      subtotal: null,
    };
    const b = currentBill({ items: [{ id: "a", quantity: 1 }, { id: "b", quantity: 2 }], totalAmount: 700, bill: saved });
    expect(b.lines.map((l) => [l.itemId, l.text, l.qty])).toEqual([
      ["a", "Silk blouse", 1],
      ["b", null, 2],
      [null, "Urgent", 1],
    ]);
  });
});

describe("PUT /orders/:id/bill", () => {
  it("saves lines, discount, note and advance; the total becomes the order's total", async () => {
    const { cookie } = await newShop();
    const { id } = await newCustomer(cookie);
    const o = await newOrder(cookie, id, { quantity: 2, totalAmount: 900, advanceAmount: 200 });
    const itemId = o.items[0].id;
    const res = await put(cookie, o.id, {
      lines: [
        { id: "l1", itemId, text: null, qty: 2, rate: 450 },
        { id: "l2", itemId: null, text: "Fall-pico", qty: 1, rate: 60 },
      ],
      discount: 10,
      note: "Alteration free for 7 days",
      subtotal: null,
      advance: 500,
    });
    expect(res.status).toBe(200);
    const d = (await res.json()) as OrderDetail;
    expect(d).toMatchObject({ totalAmount: 950, advanceAmount: 500 });
    expect(d.bill).toMatchObject({ discount: 10, note: "Alteration free for 7 days" });
    expect(d.bill!.lines).toHaveLength(2);

    // Changing the total on the order form drops the bill's prices (words stay).
    const e = (await (await api("PATCH", `/orders/${o.id}`, { cookie, body: { totalAmount: 1200 } })).json()) as OrderDetail;
    expect(e.bill).toMatchObject({ discount: 0, subtotal: 1200 });
    expect(e.bill!.lines.every((l) => l.rate === null)).toBe(true);
    expect(e.bill!.lines[1].text).toBe("Fall-pico");
  });

  it("refuses a discount over the total, an advance over the total, unknown clothes and nameless charges", async () => {
    const { cookie } = await newShop();
    const { id } = await newCustomer(cookie);
    const o = await newOrder(cookie, id, { totalAmount: 500 });
    const line = { id: "l1", itemId: o.items[0].id, text: null, qty: 1, rate: 500 };
    const base = { lines: [line], discount: 0, note: null, subtotal: null, advance: null };
    expect((await put(cookie, o.id, { ...base, discount: 600 })).status).toBe(400);
    expect((await put(cookie, o.id, { ...base, advance: 501 })).status).toBe(400);
    expect((await put(cookie, o.id, { ...base, lines: [{ ...line, itemId: crypto.randomUUID() }] })).status).toBe(400);
    expect((await put(cookie, o.id, { ...base, lines: [line, { id: "x", itemId: null, text: "", qty: 1, rate: 5 }] })).status).toBe(400);
    expect((await put(cookie, o.id, base)).status).toBe(200);
  });

  it("is closed on cancelled orders and other shops' orders", async () => {
    const a = await newShop();
    const b = await newShop();
    const { id } = await newCustomer(a.cookie);
    const o = await newOrder(a.cookie, id, { totalAmount: 500 });
    const body = { lines: [{ id: "l1", itemId: o.items[0].id, text: null, qty: 1, rate: 400 }], discount: 0, note: null, subtotal: null, advance: null };
    expect((await put(b.cookie, o.id, body)).status).toBe(404);
    const after = (await (await api("GET", `/orders/${o.id}`, { cookie: a.cookie })).json()) as OrderDetail;
    expect(after).toMatchObject({ totalAmount: 500, bill: null });
    await api("POST", `/orders/${o.id}/status`, { cookie: a.cookie, body: { status: "cancelled" } });
    expect((await put(a.cookie, o.id, body)).status).toBe(409);
  });
});

describe("drawn own designs", () => {
  const upload = (cookie: string, orderId: string, qs: string) =>
    app.request(`http://localhost/api/orders/${orderId}/photos?${qs}`, { method: "POST", headers: { cookie, "content-type": "image/jpeg" }, body: fakeJpeg() }, env);

  it("are tied to a design option, one per option (a new drawing replaces the old)", async () => {
    const { cookie } = await newShop();
    const { id } = await newCustomer(cookie);
    const o = await newOrder(cookie, id, { design: { front_neck: "Meena – Front neck (own)" } });
    const itemId = o.items[0].id;
    const first = (await (await upload(cookie, o.id, `kind=sketch&item=${itemId}&design=front_neck`)).json()) as Photo;
    expect(first.designKey).toBe("front_neck");
    const second = (await (await upload(cookie, o.id, `kind=sketch&item=${itemId}&design=front_neck`)).json()) as Photo;
    await upload(cookie, o.id, `kind=sketch&item=${itemId}`); // a plain sketch stays a plain sketch
    const d = (await (await api("GET", `/orders/${o.id}`, { cookie })).json()) as OrderDetail;
    expect(d.photos.filter((p) => p.designKey === "front_neck").map((p) => p.id)).toEqual([second.id]);
    expect(d.photos.filter((p) => !p.designKey)).toHaveLength(1);

    // Only a real option of that cloth, only sketches, only with a cloth.
    expect((await upload(cookie, o.id, `kind=sketch&item=${itemId}&design=collar`)).status).toBe(400);
    expect((await upload(cookie, o.id, `kind=fabric&item=${itemId}&design=front_neck`)).status).toBe(400);
    expect((await upload(cookie, o.id, `kind=sketch&design=front_neck`)).status).toBe(400);
  });
});
