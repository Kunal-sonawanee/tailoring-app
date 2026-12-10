import { describe, expect, it } from "vitest";
import { env } from "cloudflare:workers";
import { app } from "../worker/index";
import { api, fakeJpeg, item, newCustomer, newOrder, newShop } from "./helpers";
import type { OrderDetail, Photo } from "../shared/schemas";

function upload(cookie: string, orderId: string, body: Uint8Array, kind = "fabric", itemId = "") {
  return app.request(
    `http://localhost/api/orders/${orderId}/photos?kind=${kind}${itemId ? `&item=${itemId}` : ""}`,
    { method: "POST", headers: { cookie, "content-type": "image/jpeg" }, body },
    env,
  );
}

async function setup() {
  const shop = await newShop();
  const { id } = await newCustomer(shop.cookie);
  const order = await newOrder(shop.cookie, id);
  return { ...shop, order };
}

describe("photos", () => {
  it("uploads to R2 under the shop's folder, lists, serves and deletes", async () => {
    const { cookie, order } = await setup();
    const res = await upload(cookie, order.id, fakeJpeg(), "sketch");
    expect(res.status).toBe(201);
    const photo = (await res.json()) as Photo;

    const row = await env.DB.prepare("SELECT shop_id, r2_key, bytes FROM order_photos WHERE id = ?")
      .bind(photo.id)
      .first<{ shop_id: string; r2_key: string; bytes: number }>();
    expect(row!.r2_key).toBe(`shops/${row!.shop_id}/orders/${order.id}/${photo.id}.jpg`);
    expect(row!.bytes).toBe(2000);

    const detail = (await (await api("GET", `/orders/${order.id}`, { cookie })).json()) as OrderDetail;
    expect(detail.photos).toEqual([{ id: photo.id, kind: "sketch", itemId: null, designKey: null }]);

    const get = await api("GET", `/photos/${photo.id}`, { cookie });
    expect(get.status).toBe(200);
    expect(get.headers.get("content-type")).toBe("image/jpeg");
    expect(get.headers.get("cache-control")).toMatch(/^private/);
    expect((await get.arrayBuffer()).byteLength).toBe(2000);

    expect((await api("DELETE", `/photos/${photo.id}`, { cookie })).status).toBe(200);
    expect(await env.PHOTOS.get(row!.r2_key)).toBeNull();
    expect((await api("GET", `/photos/${photo.id}`, { cookie })).status).toBe(404);
  });

  it("ties photos to a garment, at most 4 per garment", async () => {
    const { cookie, order } = await setup();
    const itemId = order.items[0].id;
    for (let i = 0; i < 4; i++) expect((await upload(cookie, order.id, fakeJpeg(), "fabric", itemId)).status).toBe(201);
    expect((await upload(cookie, order.id, fakeJpeg(), "fabric", itemId)).status).toBe(409);
    expect((await upload(cookie, order.id, fakeJpeg(), "fabric", "deadbeef00")).status).toBe(400);
    const detail = (await (await api("GET", `/orders/${order.id}`, { cookie })).json()) as OrderDetail;
    expect(detail.photos.every((p) => p.itemId === itemId)).toBe(true);
  });

  it("removing a garment from the order removes its photos", async () => {
    const { cookie, order } = await setup();
    const [blouse] = order.items;
    const kurti = item({ garment: "kurti" });
    await api("PATCH", `/orders/${order.id}`, { cookie, body: { items: [blouse, kurti] } });
    const p1 = (await (await upload(cookie, order.id, fakeJpeg(), "sketch", blouse.id)).json()) as Photo;
    const p2 = (await (await upload(cookie, order.id, fakeJpeg(), "sketch", kurti.id)).json()) as Photo;
    await api("PATCH", `/orders/${order.id}`, { cookie, body: { items: [blouse] } });
    const detail = (await (await api("GET", `/orders/${order.id}`, { cookie })).json()) as OrderDetail;
    expect(detail.photos.map((p) => p.id)).toEqual([p1.id]);
    expect((await api("GET", `/photos/${p2.id}`, { cookie })).status).toBe(404);
  });

  it("refuses non-JPEGs, oversized files and unknown kinds", async () => {
    const { cookie, order } = await setup();
    expect((await upload(cookie, order.id, new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).status).toBe(415);
    expect((await upload(cookie, order.id, fakeJpeg(500 * 1024))).status).toBe(413);
    expect((await upload(cookie, order.id, fakeJpeg(), "selfie")).status).toBe(400);
  });
});
