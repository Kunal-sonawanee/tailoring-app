// Item letters (1001A, 1001B…), per-garment saved measurements, and search by mobile / order number.
import { describe, expect, it } from "vitest";
import { env } from "cloudflare:workers";
import { api, item, newCustomer, newOrder, newShop } from "./helpers";
import { assignLetters, letterAt, parseOrderRef } from "../shared/orders";
import { measureKey } from "../shared/garments";
import type { CustomerDetail, CustomerListItem, OrderDetail, OrderListItem } from "../shared/schemas";

const getCustomer = async (cookie: string, id: string) =>
  (await (await api("GET", `/customers/${id}`, { cookie })).json()) as CustomerDetail;

describe("letters (shared)", () => {
  it("counts A…Z, then AA", () => {
    expect([0, 1, 25, 26, 27].map(letterAt)).toEqual(["A", "B", "Z", "AA", "AB"]);
  });
  it("keeps given letters and gives new items the next ones", () => {
    expect(assignLetters([{ letter: "A" }, { letter: "C" }, {}, { letter: null }]).map((x) => x.letter)).toEqual(["A", "C", "D", "E"]);
    expect(assignLetters([{}, {}]).map((x) => x.letter)).toEqual(["A", "B"]);
    expect(assignLetters([{ letter: "B" }, { letter: "B" }]).map((x) => x.letter)).toEqual(["B", "C"]);
  });
  it("reads order references", () => {
    expect(parseOrderRef("1001")).toEqual({ orderNo: 1001, letter: null });
    expect(parseOrderRef("#1001b")).toEqual({ orderNo: 1001, letter: "B" });
    expect(parseOrderRef("meena")).toBeNull();
    expect(parseOrderRef("12")).toBeNull();
  });
  it("custom clothes are saved under their name", () => {
    expect(measureKey("blouse")).toBe("blouse");
    expect(measureKey("custom", " Frock ")).toBe("custom:frock");
  });
});

describe("item letters on orders", () => {
  it("A, B, C on create; a removed letter isn't reused while later ones exist; letters never move", async () => {
    const { cookie } = await newShop();
    const { id } = await newCustomer(cookie);
    const res = await api("POST", "/orders", {
      cookie,
      body: { customerId: id, dueDate: "2026-12-20", items: [item(), item({ garment: "kurti" }), item({ garment: "salwar" })] },
    });
    const o = (await res.json()) as OrderDetail;
    expect(o.items.map((i) => i.letter)).toEqual(["A", "B", "C"]);

    // Remove B, add a new one: A and C stay, the new one is D.
    const keep = [o.items[0], o.items[2]].map(({ letter: _l, staffName: _s, ...i }) => i);
    const patched = await api("PATCH", `/orders/${o.id}`, { cookie, body: { items: [...keep, item({ garment: "shirt" })] } });
    expect(((await patched.json()) as OrderDetail).items.map((i) => [i.garment, i.letter])).toEqual([
      ["blouse", "A"],
      ["salwar", "C"],
      ["shirt", "D"],
    ]);
  });

  it("the client can't choose letters", async () => {
    const { cookie } = await newShop();
    const { id } = await newCustomer(cookie);
    const o = await newOrder(cookie, id, { letter: "Z" } as never);
    expect(o.items[0].letter).toBe("A");
  });

  it("older orders without letters get A, B… in order", async () => {
    const { cookie } = await newShop();
    const { id } = await newCustomer(cookie);
    const o = await newOrder(cookie, id);
    const raw = [
      { id: "aaaaaaaa-1", garment: "blouse", name: null, quantity: 1, design: {}, measurements: {} },
      { id: "aaaaaaaa-2", garment: "kurti", name: null, quantity: 1, design: {}, measurements: {} },
    ];
    await env.DB.prepare("UPDATE orders SET items = ? WHERE id = ?").bind(JSON.stringify(raw), o.id).run();
    const again = (await (await api("GET", `/orders/${o.id}`, { cookie })).json()) as OrderDetail;
    expect(again.items.map((i) => i.letter)).toEqual(["A", "B"]);
  });
});

describe("saved measurements per garment", () => {
  it("a new customer's order fills their saved measurements (one-time measuring)", async () => {
    const { cookie } = await newShop();
    const { id } = await newCustomer(cookie, "New Person");
    expect((await getCustomer(cookie, id)).garmentMeasurements).toEqual({});
    await newOrder(cookie, id, { measurements: { length: 14.5, chest: 34, sleeve_length: 10 } });
    expect((await getCustomer(cookie, id)).garmentMeasurements).toEqual({ blouse: { length: 14.5, chest: 34, sleeve_length: 10 } });
  });

  it("editing an old order saves only clothes whose numbers changed", async () => {
    const { cookie } = await newShop();
    const { id } = await newCustomer(cookie);
    const o = await newOrder(cookie, id, { measurements: { length: 14 } });
    // Later the customer is measured again on the customer page.
    await api("PUT", `/customers/${id}/measurements`, { cookie, body: { garment: "blouse", measurements: { length: 16 } } });

    // Changing only the due date of the old order sends its old numbers back: they must not win.
    const items = o.items.map(({ letter: _l, staffName: _s, ...i }) => i);
    await api("PATCH", `/orders/${o.id}`, { cookie, body: { items, dueDate: "2026-12-30" } });
    expect((await getCustomer(cookie, id)).garmentMeasurements.blouse).toEqual({ length: 16 });

    // Changing the numbers in the order does save them.
    await api("PATCH", `/orders/${o.id}`, { cookie, body: { items: [{ ...items[0], measurements: { length: 15, chest: 33 } }] } });
    expect((await getCustomer(cookie, id)).garmentMeasurements.blouse).toEqual({ length: 15, chest: 33 });
  });

  it("customer page saves one garment at a time and checks the fields", async () => {
    const { cookie } = await newShop();
    const { id } = await newCustomer(cookie);
    const put = (body: object) => api("PUT", `/customers/${id}/measurements`, { cookie, body });
    expect((await put({ garment: "kurti", measurements: { length: 40, hip: 38 } })).status).toBe(200);
    expect((await put({ garment: "blouse", measurements: { length: 14 } })).status).toBe(200);
    expect((await put({ garment: "custom:frock", measurements: { length: 30, inseam: 20 } })).status).toBe(200);
    expect((await put({ garment: "kurti", measurements: { length: 41 } })).status).toBe(200); // replaces kurti only
    expect((await getCustomer(cookie, id)).garmentMeasurements).toEqual({
      kurti: { length: 41 },
      blouse: { length: 14 },
      "custom:frock": { length: 30, inseam: 20 },
    });
    expect((await put({ garment: "blouse", measurements: { inseam: 30 } })).status).toBe(400); // not a blouse field
    expect((await put({ garment: "frock", measurements: {} })).status).toBe(400);
    expect((await put({ garment: "custom:", measurements: {} })).status).toBe(400);
  });

  it("another shop can't write a customer's garment measurements", async () => {
    const a = await newShop();
    const b = await newShop();
    const { id } = await newCustomer(a.cookie);
    const res = await api("PUT", `/customers/${id}/measurements`, { cookie: b.cookie, body: { garment: "blouse", measurements: { length: 1 } } });
    expect(res.status).toBe(404);
    expect((await getCustomer(a.cookie, id)).garmentMeasurements).toEqual({});
  });
});

describe("search by mobile or order number", () => {
  it("customers: +91 and spaces, Devanagari digits, order number with or without letter", async () => {
    const { cookie } = await newShop();
    const meena = await newCustomer(cookie, "Meena Patil");
    const other = await newCustomer(cookie, "Asha More");
    const o = await newOrder(cookie, meena.id);
    const find = async (q: string) =>
      ((await (await api("GET", `/customers?q=${encodeURIComponent(q)}`, { cookie })).json()) as CustomerListItem[]).map((c) => c.id);
    const p = meena.phone;
    expect(await find(`+91 ${p.slice(0, 5)} ${p.slice(5)}`)).toEqual([meena.id]);
    expect(await find(`0${p}`)).toEqual([meena.id]);
    expect(await find(p.slice(-4).replace(/\d/g, (d) => String.fromCharCode(0x0966 + Number(d))))).toContain(meena.id);
    expect(await find(String(o.orderNo))).toEqual([meena.id]);
    expect(await find(`${o.orderNo}A`)).toEqual([meena.id]);
    expect(await find("Asha")).toEqual([other.id]);
  });

  it("orders: 1001B finds order 1001", async () => {
    const { cookie } = await newShop();
    const { id } = await newCustomer(cookie);
    const o = await newOrder(cookie, id);
    const list = (await (await api("GET", `/orders?q=${o.orderNo}B`, { cookie })).json()) as OrderListItem[];
    expect(list.map((x) => x.id)).toEqual([o.id]);
  });
});
