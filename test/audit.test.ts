// History (audit log): what changed, from what, to what. Shop-only; edits with no change add nothing.
import { describe, expect, it } from "vitest";
import { env } from "cloudflare:workers";
import { app } from "../worker/index";
import { diffOrder, type AuditEvent } from "../shared/audit";
import { api, fakeJpeg, newCustomer, newOrder, newShop } from "./helpers";
import type { OrderDetail, OrderItem, Photo } from "../shared/schemas";

const hist = async (cookie: string, path: string) => (await (await api("GET", path, { cookie })).json()) as AuditEvent[];

describe("diffOrder", () => {
  const blouse: OrderItem = { id: "a", letter: "A", garment: "blouse", name: null, quantity: 1, design: { front_neck: "round" }, staffId: "s1", measurements: { length: 14, chest: 34 } };
  const base = { notes: null, dueDate: "2026-12-20", totalAmount: 1500, advanceAmount: 500, items: [blouse] };
  const names = (id: string | null) => ({ s1: "Ramesh", s2: "Suresh" })[id ?? ""] ?? null;

  it("lists money, date, cloth, design, stitcher and measurement changes", () => {
    const kurti: OrderItem = { ...blouse, id: "b", letter: "B", garment: "kurti", design: {}, staffId: null, measurements: { length: 40 } };
    const after = {
      ...base,
      notes: "Lining",
      dueDate: "2026-12-22",
      totalAmount: 1200,
      items: [{ ...blouse, quantity: 2, staffId: "s2", design: { front_neck: "v" }, measurements: { length: 14.5, chest: 34, waist: 30 } }, kurti],
    };
    expect(diffOrder(base, after, names)).toEqual([
      { k: "notes", from: null, to: "Lining" },
      { k: "due", from: "2026-12-20", to: "2026-12-22" },
      { k: "total", from: 1500, to: 1200 },
      { k: "qty", item: { letter: "A", garment: "blouse", name: null }, from: 1, to: 2 },
      { k: "staff", item: { letter: "A", garment: "blouse", name: null }, from: "Ramesh", to: "Suresh" },
      { k: "design", item: { letter: "A", garment: "blouse", name: null }, option: "front_neck", from: "round", to: "v" },
      { k: "measure", item: { letter: "A", garment: "blouse", name: null }, field: "length", from: 14, to: 14.5 },
      { k: "measure", item: { letter: "A", garment: "blouse", name: null }, field: "waist", from: null, to: 30 },
      { k: "added", item: { letter: "B", garment: "kurti", name: null } },
    ]);
    expect(diffOrder(after, { ...after, items: [after.items[0]] }, names)).toEqual([{ k: "removed", item: { letter: "B", garment: "kurti", name: null } }]);
    expect(diffOrder(base, base, names)).toEqual([]);
  });
});

describe("order history", () => {
  it("records create, edits, status, bill and photos, newest first", async () => {
    const { cookie } = await newShop();
    const { id: cid } = await newCustomer(cookie);
    const order = await newOrder(cookie, cid, { totalAmount: 1500, advanceAmount: 500, measurements: { length: 14 } });
    const path = `/orders/${order.id}/history`;
    expect((await hist(cookie, path)).map((e) => e.action)).toEqual(["created"]);

    const patched = (await (
      await api("PATCH", `/orders/${order.id}`, {
        cookie,
        body: { totalAmount: 1200, items: [{ ...order.items[0], measurements: { length: 14.5 } }] },
      })
    ).json()) as OrderDetail;
    // Saving with nothing changed adds nothing.
    await api("PATCH", `/orders/${order.id}`, { cookie, body: { notes: null } });
    await api("POST", `/orders/${order.id}/status`, { cookie, body: { status: "stitching" } });
    await api("PUT", `/orders/${order.id}/bill`, {
      cookie,
      body: { lines: [{ id: "x", itemId: null, text: "Fall", qty: 1, rate: 1300 }], discount: 100, note: null, subtotal: null, advance: 600 },
    });
    const up = await app.request(
      `http://localhost/api/orders/${order.id}/photos?kind=fabric&item=${patched.items[0].id}`,
      { method: "POST", headers: { cookie, "content-type": "image/jpeg" }, body: fakeJpeg() },
      env,
    );
    const photo = (await up.json()) as Photo;
    await api("DELETE", `/photos/${photo.id}`, { cookie });

    const h = await hist(cookie, path);
    expect(h.map((e) => e.action)).toEqual(["photo_deleted", "photo_added", "bill", "status", "edited", "created"]);
    const A = { letter: "A", garment: "blouse", name: null };
    expect(h[0].changes).toEqual([{ k: "photo", item: A, kind: "fabric" }]);
    expect(h[2].changes).toEqual([
      { k: "advance", from: 500, to: 600 },
      { k: "discount", from: 0, to: 100 },
    ]);
    expect(h[3].changes).toEqual([{ k: "status", from: "received", to: "stitching" }]);
    expect(h[4].changes).toEqual([
      { k: "total", from: 1500, to: 1200 },
      { k: "measure", item: A, field: "length", from: 14, to: 14.5 },
    ]);
  });

  it("another shop gets 404", async () => {
    const a = await newShop();
    const { id: cid } = await newCustomer(a.cookie);
    const order = await newOrder(a.cookie, cid);
    const b = await newShop();
    expect((await api("GET", `/orders/${order.id}/history`, { cookie: b.cookie })).status).toBe(404);
  });
});

describe("customer and staff history", () => {
  it("records name/phone changes and saved measurements", async () => {
    const { cookie } = await newShop();
    const { id } = await newCustomer(cookie, "Meena");
    await api("PATCH", `/customers/${id}`, { cookie, body: { name: "Meena Patil" } });
    await api("PUT", `/customers/${id}/measurements`, { cookie, body: { garment: "blouse", measurements: { length: 14 } } });
    await api("PUT", `/customers/${id}/measurements`, { cookie, body: { garment: "blouse", measurements: { length: 14.5, chest: 34 } } });
    const h = await hist(cookie, `/customers/${id}/history`);
    expect(h.map((e) => e.action)).toEqual(["measurements", "measurements", "edited", "created"]);
    expect(h[0].changes).toEqual([
      { k: "measure", item: null, garment: "blouse", field: "length", from: 14, to: 14.5 },
      { k: "measure", item: null, garment: "blouse", field: "chest", from: null, to: 34 },
    ]);
    expect(h[2].changes).toEqual([{ k: "name", from: "Meena", to: "Meena Patil" }]);
  });

  it("records staff renames and leaving", async () => {
    const { cookie } = await newShop();
    const s = (await (await api("POST", "/staff", { cookie, body: { name: "Ramesh" } })).json()) as { id: string };
    await api("PATCH", `/staff/${s.id}`, { cookie, body: { name: "Ramesh K", active: false } });
    const { results } = await env.DB.prepare("SELECT action, changes FROM audit_log WHERE entity = 'staff' AND entity_id = ? ORDER BY at").bind(s.id).all<{ action: string; changes: string }>();
    expect(results.map((r) => r.action)).toEqual(["created", "edited"]);
    expect(JSON.parse(results[1].changes)).toEqual([
      { k: "name", from: "Ramesh", to: "Ramesh K" },
      { k: "status", from: "active", to: "inactive" },
    ]);
  });
});
