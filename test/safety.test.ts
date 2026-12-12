// Data safety and outside-attack guards: one order per Save, no silent overwrite, cross-site writes refused,
// size limits, security headers, photo trash, and a backup that really restores.
import { describe, expect, it } from "vitest";
import { env } from "cloudflare:workers";
import { app } from "../worker/index";
import { backupShop, hourly } from "../worker/backup";
import { restoreStatements, type ShopBackup } from "../shared/restore";
import { api, fakeJpeg, item, newCustomer, newOrder, newShop } from "./helpers";
import type { OrderDetail, Photo } from "../shared/schemas";

async function shopWithOrder() {
  const shop = await newShop();
  const customer = await newCustomer(shop.cookie);
  const order = await newOrder(shop.cookie, customer.id, { notes: "first" });
  return { ...shop, customer, order };
}

const shopIdOf = async (orderId: string) =>
  (await env.DB.prepare("SELECT shop_id FROM orders WHERE id = ?").bind(orderId).first<{ shop_id: string }>())!.shop_id;

describe("one order per Save", () => {
  it("the same order id sent twice gives back the first order", async () => {
    const { cookie } = await newShop();
    const { id: customerId } = await newCustomer(cookie);
    const id = crypto.randomUUID();
    const body = { id, customerId, items: [item()], dueDate: "2027-01-20" };
    const a = await api("POST", "/orders", { cookie, body });
    const b = await api("POST", "/orders", { cookie, body });
    expect(a.status).toBe(201);
    expect(b.status).toBe(200);
    const [oa, ob] = [(await a.json()) as OrderDetail, (await b.json()) as OrderDetail];
    expect(ob.id).toBe(oa.id);
    expect(ob.orderNo).toBe(oa.orderNo);
    const list = (await (await api("GET", "/orders", { cookie })).json()) as { id: string }[];
    expect(list.filter((o) => o.id === id)).toHaveLength(1);
  });

  it("another shop can't reuse an order id", async () => {
    const { order } = await shopWithOrder();
    const other = await newShop();
    const { id: customerId } = await newCustomer(other.cookie);
    const res = await api("POST", "/orders", { cookie: other.cookie, body: { id: order.id, customerId, items: [item()], dueDate: "2027-01-20" } });
    expect(res.status).toBe(400);
  });
});

describe("no silent overwrite", () => {
  it("an edit made from an old copy of the order is refused", async () => {
    const { cookie, order } = await shopWithOrder();
    const first = await api("PATCH", `/orders/${order.id}`, { cookie, body: { notes: "phone A", baseUpdatedAt: order.updatedAt } });
    expect(first.status).toBe(200);
    const stale = await api("PATCH", `/orders/${order.id}`, { cookie, body: { notes: "phone B", baseUpdatedAt: order.updatedAt } });
    expect(stale.status).toBe(409);
    expect(await stale.json()).toEqual({ error: "edited_elsewhere" });
    const now = (await (await api("GET", `/orders/${order.id}`, { cookie })).json()) as OrderDetail;
    expect(now.notes).toBe("phone A");
    // Bill too.
    const bill = { lines: [{ id: "x", itemId: null, text: "Fall", qty: 1, rate: 100 }], discount: 0, note: null, subtotal: null, advance: null };
    expect((await api("PUT", `/orders/${order.id}/bill`, { cookie, body: { ...bill, baseUpdatedAt: order.updatedAt } })).status).toBe(409);
    expect((await api("PUT", `/orders/${order.id}/bill`, { cookie, body: { ...bill, baseUpdatedAt: now.updatedAt } })).status).toBe(200);
  });
});

describe("outside requests", () => {
  it("refuses writes from another site", async () => {
    const { cookie, order } = await shopWithOrder();
    const evil = await api("PATCH", `/orders/${order.id}`, { cookie, body: { notes: "x" }, headers: { origin: "https://evil.example" } });
    expect(evil.status).toBe(403);
    const cross = await api("PATCH", `/orders/${order.id}`, { cookie, body: { notes: "x" }, headers: { "sec-fetch-site": "cross-site" } });
    expect(cross.status).toBe(403);
    const own = await api("PATCH", `/orders/${order.id}`, { cookie, body: { notes: "ok" }, headers: { origin: "http://localhost", "sec-fetch-site": "same-origin" } });
    expect(own.status).toBe(200);
    // Reading is not a write: still fine (and still needs the session).
    expect((await api("GET", `/orders/${order.id}`, { cookie, headers: { origin: "https://evil.example" } })).status).toBe(200);
  });

  it("refuses very large bodies", async () => {
    const { cookie } = await newShop();
    const res = await api("POST", "/customers", { cookie, body: { name: "A", phone: "9822011111", notes: "x".repeat(200 * 1024) } });
    expect(res.status).toBe(413);
  });

  it("sends security headers", async () => {
    const res = await api("GET", "/me");
    expect(res.headers.get("x-frame-options")).toBe("DENY");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("content-security-policy")).toContain("frame-ancestors 'none'");
    expect(res.headers.get("strict-transport-security")).toContain("max-age=31536000");
    expect(res.headers.get("referrer-policy")).toBe("no-referrer");
  });
});

describe("photo trash", () => {
  it("a deleted photo is kept in trash/ with its order", async () => {
    const { cookie, order } = await shopWithOrder();
    const up = await app.request(
      `http://localhost/api/orders/${order.id}/photos?kind=fabric&item=${order.items[0].id}`,
      { method: "POST", headers: { cookie, "content-type": "image/jpeg" }, body: fakeJpeg() },
      env,
    );
    const photo = (await up.json()) as Photo;
    expect((await api("DELETE", `/photos/${photo.id}`, { cookie })).status).toBe(200);
    const shopId = await shopIdOf(order.id);
    const trashed = await env.PHOTOS.get(`trash/shops/${shopId}/orders/${order.id}/${photo.id}.jpg`);
    expect(trashed).not.toBeNull();
    expect(trashed!.customMetadata?.photoId).toBe(photo.id);
    expect(await env.PHOTOS.get(`shops/${shopId}/orders/${order.id}/${photo.id}.jpg`)).toBeNull();
  });
});

describe("backups", () => {
  async function readBackup(key: string): Promise<ShopBackup> {
    const obj = await env.PHOTOS.get(key);
    const text = await new Response(obj!.body.pipeThrough(new DecompressionStream("gzip"))).text();
    return JSON.parse(text) as ShopBackup;
  }

  it("a shop backup puts back changed data", async () => {
    const { cookie, order, customer } = await shopWithOrder();
    const shopId = await shopIdOf(order.id);
    const key = await backupShop(env, shopId, new Date("2026-12-10T21:30:00Z"));
    expect(key).toBe(`backups/${shopId}/2026-12-10.json.gz`);
    const backup = await readBackup(key);
    expect(backup.tables.orders.map((o) => o.id)).toEqual([order.id]);
    expect(backup.tables.customers.map((c) => c.id)).toEqual([customer.id]);
    expect(backup.tables.users).toHaveLength(1);

    // Something goes wrong: the order's notes and items are wiped, the customer renamed.
    await env.DB.prepare("UPDATE orders SET notes = NULL, items = '[]' WHERE id = ?").bind(order.id).run();
    await env.DB.prepare("UPDATE customers SET name = 'oops' WHERE id = ?").bind(customer.id).run();

    for (const sql of restoreStatements(backup)) await env.DB.prepare(sql).run();
    const back = (await (await api("GET", `/orders/${order.id}`, { cookie })).json()) as OrderDetail;
    expect(back.notes).toBe("first");
    expect(back.items).toHaveLength(1);
    expect(back.customer.name).toBe("Meena Patil");
  });

  it("restore SQL quotes text safely", () => {
    const b: ShopBackup = {
      version: 1,
      shopId: "s",
      takenAt: "",
      tables: { shops: [{ id: "s", name: "Sai's; DROP TABLE shops" }], users: [], staff: [], customers: [], orders: [], order_photos: [], audit_log: [], error_log: [] },
    };
    expect(restoreStatements(b)[0]).toContain("'Sai''s; DROP TABLE shops'");
    expect(() => restoreStatements({ ...b, tables: { ...b.tables, shops: [{ "id; --": "x" }] } })).toThrow();
  });

  it("the hourly job backs up shops not yet copied and clears old sessions", async () => {
    const { order } = await shopWithOrder();
    const shopId = await shopIdOf(order.id);
    await env.DB.prepare("UPDATE shops SET last_backup_at = '2000-01-01T00:00:00.000Z' WHERE id != ?").bind(shopId).run();
    await env.DB.prepare(
      "INSERT INTO sessions (token_hash, user_id, shop_id, expires_at) SELECT 'old-token', id, shop_id, '2001-01-01T00:00:00.000Z' FROM users WHERE shop_id = ?",
    )
      .bind(shopId)
      .run();
    const now = new Date();
    const { backedUp } = await hourly(env, now);
    expect(backedUp).toContain(shopId);
    expect(await env.PHOTOS.head(`backups/${shopId}/${now.toISOString().slice(0, 10)}.json.gz`)).not.toBeNull();
    expect(await env.DB.prepare("SELECT 1 FROM sessions WHERE token_hash = 'old-token'").first()).toBeNull();
    // Just backed up: the next run leaves it alone.
    expect((await hourly(env, now)).backedUp).not.toContain(shopId);
  });
});
