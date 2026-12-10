// Clothes the shop shows, custom date range on Home, due-date load, staff work, customer totals,
// and the rule that a cancelled order can't be edited.
import { describe, expect, it } from "vitest";
import { api, item, newCustomer, newOrder, newShop } from "./helpers";
import { addDays, todayIST } from "../shared/dates";
import { groupOf, missingRequired, shopGarments } from "../shared/garments";
import type { CustomerRow, Dashboard, Me, StaffWork } from "../shared/schemas";

const today = todayIST();
const move = async (cookie: string, id: string, ...steps: string[]) => {
  for (const status of steps) await api("POST", `/orders/${id}/status`, { cookie, body: { status } });
};

describe("clothes the shop shows", () => {
  it("keeps the chosen list, always with custom; all by default", async () => {
    const { cookie } = await newShop();
    let me = (await (await api("GET", "/me", { cookie })).json()) as Me;
    expect(me.shop.garments).toEqual(["blouse", "kurti", "salwar", "pant", "shirt", "custom"]);

    expect((await api("PATCH", "/shop", { cookie, body: { garments: ["shirt", "pant"] } })).status).toBe(200);
    me = (await (await api("GET", "/me", { cookie })).json()) as Me;
    expect(me.shop.garments).toEqual(["pant", "shirt", "custom"]);
    expect(groupOf(me.shop.garments)).toBe("gents");

    // Empty, only "custom", or an unknown cloth: refused.
    for (const garments of [[], ["custom"], ["saree"]]) {
      expect((await api("PATCH", "/shop", { cookie, body: { garments } })).status).toBe(400);
    }
  });

  it("keeps up to 3 of the shop's own cloth names, without repeats", async () => {
    const { cookie } = await newShop();
    let me = (await (await api("GET", "/me", { cookie })).json()) as Me;
    expect(me.shop.customGarments).toEqual([]);

    const ok = await api("PATCH", "/shop", { cookie, body: { customGarments: [" Frock ", "Lehenga", "Kurta"] } });
    expect(ok.status).toBe(200);
    me = (await (await api("GET", "/me", { cookie })).json()) as Me;
    expect(me.shop.customGarments).toEqual(["Frock", "Lehenga", "Kurta"]);

    for (const customGarments of [["A", "B", "C", "D"], ["Frock", "frock"], [""], ["x".repeat(41)]]) {
      expect((await api("PATCH", "/shop", { cookie, body: { customGarments } })).status).toBe(400);
    }
    // An order with one of them is a custom garment carrying that name; its measurements save under it.
    const { id } = await newCustomer(cookie);
    await newOrder(cookie, id, { garment: "custom", name: "Frock", measurements: { length: 30 } });
    const c = (await (await api("GET", `/customers/${id}`, { cookie })).json()) as { garmentMeasurements: Record<string, unknown> };
    expect(c.garmentMeasurements["custom:frock"]).toEqual({ length: 30 });
  });

  it("helpers", () => {
    expect(shopGarments(null)).toContain("blouse");
    expect(groupOf(["blouse", "kurti", "salwar", "custom"])).toBe("ladies");
    expect(groupOf(["blouse", "shirt"])).toBeNull();
    expect(missingRequired("blouse", ["length", "chest"]).fields).toEqual(["shoulder", "waist"]);
    expect(missingRequired("custom", [])).toEqual({ fields: [], any: true });
    expect(missingRequired("custom", ["length"])).toEqual({ fields: [], any: false });
  });
});

describe("home: custom date range", () => {
  it("counts delivered orders between the two dates; rejects bad ranges", async () => {
    const { cookie } = await newShop();
    const { id } = await newCustomer(cookie);
    const o = await newOrder(cookie, id, { dueDate: today });
    await move(cookie, o.id, "stitching", "ready", "delivered");
    const get = (qs: string) => api("GET", `/dashboard?range=custom&${qs}`, { cookie });

    const d = (await (await get(`from=${addDays(today, -3)}&to=${today}`)).json()) as Dashboard;
    expect(d).toMatchObject({ range: "custom", from: addDays(today, -3), to: today });
    expect(d.cards.delivered).toBe(1);
    const before = (await (await get(`from=${addDays(today, -9)}&to=${addDays(today, -1)}`)).json()) as Dashboard;
    expect(before.cards.delivered).toBe(0);

    expect((await get(`from=${today}&to=${addDays(today, -1)}`)).status).toBe(400); // backwards
    expect((await get(`from=${addDays(today, -400)}&to=${today}`)).status).toBe(400); // over a year
    expect((await get(`from=2026-13-01&to=${today}`)).status).toBe(400);
  });
});

describe("due date load", () => {
  it("counts pieces still to stitch per day of a month", async () => {
    const { cookie } = await newShop();
    const { id } = await newCustomer(cookie);
    await newOrder(cookie, id, { dueDate: "2027-03-05", quantity: 2 });
    const two = await api("POST", "/orders", {
      cookie,
      body: { customerId: id, dueDate: "2027-03-05", items: [item(), item({ garment: "kurti" })] },
    });
    expect(two.status).toBe(201);
    const done = await newOrder(cookie, id, { dueDate: "2027-03-09" });
    await move(cookie, done.id, "stitching", "ready");
    await newOrder(cookie, id, { dueDate: "2027-04-01" });

    expect(await (await api("GET", "/due-load?month=2027-03", { cookie })).json()).toEqual({ "2027-03-05": 4 });
    expect((await api("GET", "/due-load?month=2027-3", { cookie })).status).toBe(400);
  });
});

describe("staff work", () => {
  it("counts each person's pieces by stage, and the untagged ones", async () => {
    const { cookie } = await newShop();
    const { id } = await newCustomer(cookie);
    const ramesh = (await (await api("POST", "/staff", { cookie, body: { name: "Ramesh" } })).json()) as { id: string };
    const sita = (await (await api("POST", "/staff", { cookie, body: { name: "Sita" } })).json()) as { id: string };

    await newOrder(cookie, id, { staffId: ramesh.id, quantity: 2, dueDate: addDays(today, -1) }); // late
    const r2 = await newOrder(cookie, id, { staffId: ramesh.id, dueDate: today });
    await move(cookie, r2.id, "stitching", "ready"); // done this month
    const s1 = await newOrder(cookie, id, { staffId: sita.id, dueDate: today });
    await move(cookie, s1.id, "stitching", "ready", "delivered");
    const gone = await newOrder(cookie, id, { staffId: sita.id, dueDate: today });
    await move(cookie, gone.id, "cancelled"); // doesn't count
    await newOrder(cookie, id, { dueDate: addDays(today, 5) }); // nobody tagged

    const work = (await (await api("GET", "/staff/work", { cookie })).json()) as StaffWork[];
    const of = (sid: string | null) => work.find((w) => w.staffId === sid);
    expect(of(ramesh.id)).toEqual({ staffId: ramesh.id, working: 2, late: 2, ready: 1, delivered: 0, doneThisMonth: 1, total: 3 });
    expect(of(sita.id)).toEqual({ staffId: sita.id, working: 0, late: 0, ready: 0, delivered: 1, doneThisMonth: 1, total: 1 });
    expect(of(null)).toMatchObject({ working: 1, total: 1 });
  });
});

describe("customer list totals", () => {
  it("shows order count and business, without cancelled orders", async () => {
    const { cookie } = await newShop();
    const { id } = await newCustomer(cookie, "Asha Joshi");
    await newOrder(cookie, id, { totalAmount: 1200 });
    await newOrder(cookie, id, { totalAmount: 800 });
    const c = await newOrder(cookie, id, { totalAmount: 5000 });
    await move(cookie, c.id, "cancelled");
    const rows = (await (await api("GET", "/customers?q=Asha", { cookie })).json()) as CustomerRow[];
    expect(rows).toEqual([{ id, name: "Asha Joshi", phone: expect.any(String), orderCount: 2, business: 2000 }]);
  });
});

describe("cancelled orders are closed", () => {
  it("can't be edited", async () => {
    const { cookie } = await newShop();
    const { id } = await newCustomer(cookie);
    const o = await newOrder(cookie, id);
    await move(cookie, o.id, "cancelled");
    const res = await api("PATCH", `/orders/${o.id}`, { cookie, body: { notes: "late change" } });
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: "bad_status" });
  });
});
