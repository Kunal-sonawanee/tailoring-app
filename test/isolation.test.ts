// Tenancy: a shop only ever sees and changes its own data. Add a case here for every new route.
import { describe, expect, it } from "vitest";
import { env } from "cloudflare:workers";
import { api, fakeJpeg, item, newCustomer, newOrder, newShop } from "./helpers";
import { app } from "../worker/index";
import type { Me } from "../shared/schemas";

describe("tenancy", () => {
  it("every non-auth route needs a session", async () => {
    for (const [method, path] of [
      ["GET", "/me"],
      ["PATCH", "/shop"],
      ["GET", "/customers"],
      ["POST", "/customers"],
      ["GET", "/customers/x"],
      ["PATCH", "/customers/x"],
      ["PUT", "/customers/x/measurements"],
      ["GET", "/orders"],
      ["POST", "/orders"],
      ["GET", "/orders/x"],
      ["PATCH", "/orders/x"],
      ["GET", "/dashboard"],
      ["GET", "/notifications"],
      ["POST", "/orders/x/whatsapp"],
      ["POST", "/orders/x/status"],
      ["POST", "/orders/x/photos"],
      ["GET", "/photos/x"],
      ["DELETE", "/photos/x"],
      ["GET", "/shop/logo"],
      ["PUT", "/shop/logo"],
      ["DELETE", "/shop/logo"],
      ["GET", "/staff"],
      ["POST", "/staff"],
      ["PATCH", "/staff/x"],
      ["GET", "/staff/work"],
      ["PUT", "/orders/x/bill"],
      ["GET", "/due-load?month=2026-12"],
      ["GET", "/orders/x/history"],
      ["GET", "/customers/x/history"],
      ["POST", "/client-error"],
    ]) {
      expect((await api(method, path, { body: method === "GET" ? undefined : {} })).status).toBe(401);
    }
  });

  it("GET /me returns the session's own shop", async () => {
    const a = await newShop("Shop A");
    const b = await newShop("Shop B");
    const meA = (await (await api("GET", "/me", { cookie: a.cookie })).json()) as Me;
    const meB = (await (await api("GET", "/me", { cookie: b.cookie })).json()) as Me;
    expect(meA.shop.name).toBe("Shop A");
    expect(meB.shop.name).toBe("Shop B");
  });

  it("PATCH /shop changes only the session's shop and ignores a shop id in the body", async () => {
    const a = await newShop("Shop A");
    const b = await newShop("Shop B");
    const meB = (await (await api("GET", "/me", { cookie: b.cookie })).json()) as Me;

    const res = await api("PATCH", "/shop", {
      cookie: a.cookie,
      body: { name: "Renamed", shopId: meB.shop.id, id: meB.shop.id, plan: "active" },
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ name: "Renamed", plan: "trial" });

    const after = await env.DB.prepare("SELECT name FROM shops WHERE id = ?").bind(meB.shop.id).first<{ name: string }>();
    expect(after!.name).toBe("Shop B");
  });
});

describe("PATCH /shop", () => {
  it("saves the onboarding settings", async () => {
    const { cookie } = await newShop();
    const res = await api("PATCH", "/shop", {
      cookie,
      body: { address: "CIDCO, Nashik", language: "en", unit: "cm", usesPayments: false },
    });
    expect(res.status).toBe(200);
    const me = (await (await api("GET", "/me", { cookie })).json()) as Me;
    expect(me.shop).toMatchObject({ address: "CIDCO, Nashik", language: "en", unit: "cm", usesPayments: false });
  });

  it("rejects Hindi until v2 and unknown units", async () => {
    const { cookie } = await newShop();
    expect((await api("PATCH", "/shop", { cookie, body: { language: "hi" } })).status).toBe(400);
    expect((await api("PATCH", "/shop", { cookie, body: { unit: "mm" } })).status).toBe(400);
  });
});

describe("another shop's records answer 404 and stay unchanged", () => {
  it("customers, orders and photos", async () => {
    const a = await newShop("Shop A");
    const b = await newShop("Shop B");
    const cust = await newCustomer(a.cookie);
    const order = await newOrder(a.cookie, cust.id);
    const up = await app.request(
      `http://localhost/api/orders/${order.id}/photos?kind=fabric`,
      { method: "POST", headers: { cookie: a.cookie, "content-type": "image/jpeg" }, body: fakeJpeg() },
      env,
    );
    const photo = (await up.json()) as { id: string };

    const tries: [string, string, unknown?][] = [
      ["GET", `/customers/${cust.id}`],
      ["PATCH", `/customers/${cust.id}`, { name: "Hacked" }],
      ["PUT", `/customers/${cust.id}/measurements`, { measurements: { length: 1 } }],
      ["GET", `/orders/${order.id}`],
      ["PATCH", `/orders/${order.id}`, { notes: "Hacked" }],
      ["POST", `/orders/${order.id}/status`, { status: "stitching" }],
      ["POST", `/orders/${order.id}/whatsapp`, { stage: "received" }],
      ["GET", `/photos/${photo.id}`],
      ["DELETE", `/photos/${photo.id}`],
      ["POST", "/orders", { customerId: cust.id, items: [item()], dueDate: "2026-12-20" }],
      ["GET", `/orders/${order.id}/history`],
      ["GET", `/customers/${cust.id}/history`],
      ["PUT", `/customers/${cust.id}/measurements`, { garment: "blouse", measurements: { length: 1 } }],
    ];
    for (const [method, path, body] of tries) {
      expect((await api(method, path, { cookie: b.cookie, body })).status, `${method} ${path}`).toBe(404);
    }
    const bUpload = await app.request(
      `http://localhost/api/orders/${order.id}/photos?kind=fabric`,
      { method: "POST", headers: { cookie: b.cookie, "content-type": "image/jpeg" }, body: fakeJpeg() },
      env,
    );
    expect(bUpload.status).toBe(404);

    // Lists and search don't leak either.
    expect(await (await api("GET", "/customers", { cookie: b.cookie })).json()).toEqual([]);
    expect(await (await api("GET", "/orders", { cookie: b.cookie })).json()).toEqual([]);
    expect(await (await api("GET", "/notifications", { cookie: b.cookie })).json()).toEqual([]);
    const bDash = (await (await api("GET", "/dashboard?range=month", { cookie: b.cookie })).json()) as {
      cards: Record<string, number>; orders: unknown[];
    };
    expect(bDash.orders).toEqual([]);
    expect(Object.values(bDash.cards).every((n) => !n)).toBe(true);

    const o = (await (await api("GET", `/orders/${order.id}`, { cookie: a.cookie })).json()) as {
      status: string; notes: string | null; photos: unknown[]; customer: { name: string }; waReceivedAt: string | null;
    };
    expect(o).toMatchObject({ status: "received", notes: null, customer: { name: "Meena Patil" }, waReceivedAt: null });
    expect(o.photos).toHaveLength(1);
  });
});

describe("staff stay inside their shop", () => {
  it("another shop can't see, rename, remove or tag our staff", async () => {
    const a = await newShop("Shop A");
    const b = await newShop("Shop B");
    const ramesh = (await (await api("POST", "/staff", { cookie: a.cookie, body: { name: "Ramesh" } })).json()) as { id: string };

    expect(await (await api("GET", "/staff", { cookie: b.cookie })).json()).toEqual([]);
    expect((await api("PATCH", `/staff/${ramesh.id}`, { cookie: b.cookie, body: { name: "Hacked" } })).status).toBe(404);
    expect((await api("PATCH", `/staff/${ramesh.id}`, { cookie: b.cookie, body: { active: false } })).status).toBe(404);

    // B can't tag A's staff member on B's own order, nor filter by them.
    const cb = await newCustomer(b.cookie);
    const res = await api("POST", "/orders", {
      cookie: b.cookie,
      body: { customerId: cb.id, items: [item({ staffId: ramesh.id })], dueDate: "2026-12-20" },
    });
    expect(res.status).toBe(404);
    const ob = await newOrder(b.cookie, cb.id);
    expect((await api("PATCH", `/orders/${ob.id}`, { cookie: b.cookie, body: { items: [item({ staffId: ramesh.id })] } })).status).toBe(404);

    const after = (await (await api("GET", "/staff", { cookie: a.cookie })).json()) as { name: string; active: boolean }[];
    expect(after).toEqual([{ id: ramesh.id, name: "Ramesh", active: true }]);
  });
});

describe("work counts, due load and customer totals stay inside their shop", () => {
  it("another shop's orders never show in our counts", async () => {
    const a = await newShop("Shop A");
    const b = await newShop("Shop B");
    const ca = await newCustomer(a.cookie);
    const ramesh = (await (await api("POST", "/staff", { cookie: a.cookie, body: { name: "Ramesh" } })).json()) as { id: string };
    await newOrder(a.cookie, ca.id, { staffId: ramesh.id, quantity: 2, dueDate: "2026-12-20", totalAmount: 900 });

    expect(await (await api("GET", "/staff/work", { cookie: b.cookie })).json()).toEqual([]);
    expect(await (await api("GET", "/due-load?month=2026-12", { cookie: b.cookie })).json()).toEqual({});
    const cb = await newCustomer(b.cookie, "Meena Patil");
    const rows = (await (await api("GET", "/customers", { cookie: b.cookie })).json()) as { id: string; orderCount: number }[];
    expect(rows).toEqual([expect.objectContaining({ id: cb.id, orderCount: 0, business: 0 })]);
  });
});

describe("error reports stay with their own shop", () => {
  it("a shop can't put an error on another shop, and never sees the log", async () => {
    const a = await newShop("Shop A");
    const b = await newShop("Shop B");
    const me = (await (await api("GET", "/me", { cookie: a.cookie })).json()) as Me;
    // B names A's shop in the body: ignored, the error is B's.
    const res = await api("POST", "/client-error", { cookie: b.cookie, body: { route: "/", name: "IsolationTest", shopId: me.shop.id } });
    expect(res.status).toBe(204);
    const row = await env.DB.prepare("SELECT shop_id FROM error_log WHERE name = 'IsolationTest'").first<{ shop_id: string }>();
    expect(row!.shop_id).not.toBe(me.shop.id);
    // A shop's session doesn't open the admin dashboard.
    expect((await api("GET", "/admin/overview", { cookie: a.cookie })).status).toBe(404);
  });
});
