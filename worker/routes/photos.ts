// Order photos in the private R2 bucket. The browser compresses them first (see src/lib/compress.ts);
// the Worker only checks size, type and the 4-per-garment limit, and serves them after a shop check.
import { Hono } from "hono";
import { and, eq } from "drizzle-orm";
import { orderPhotos, orders } from "../db/schema";
import { MAX_PHOTO_BYTES, MAX_PHOTOS, PHOTO_KINDS, type Photo, type PhotoKind } from "../../shared/schemas";
import { parseItems } from "./orders";
import type { AppEnv } from "../types";

/** POST /orders/:id/photos?kind=fabric&item=<item id> — body is the JPEG itself. `item` is optional. */
export const orderPhotoRoutes = new Hono<AppEnv>();
/** GET / DELETE /photos/:id */
export const photoRoutes = new Hono<AppEnv>();

orderPhotoRoutes.post("/:id/photos", async (c) => {
  const shopId = c.var.auth.shopId;
  const orderId = c.req.param("id");
  const kind = c.req.query("kind") as PhotoKind;
  if (!PHOTO_KINDS.includes(kind)) return c.json({ error: "invalid_input", fields: ["kind"] }, 400);
  if (Number(c.req.header("content-length") ?? 0) > MAX_PHOTO_BYTES) return c.json({ error: "photo_too_big" }, 413);

  const [order] = await c.var.db
    .select({ id: orders.id, items: orders.items })
    .from(orders)
    .where(and(eq(orders.id, orderId), eq(orders.shopId, shopId)))
    .limit(1);
  if (!order) return c.json({ error: "not_found" }, 404);
  const itemId = c.req.query("item")?.toLowerCase() || null;
  if (itemId && !parseItems(order.items).some((i) => i.id === itemId)) return c.json({ error: "bad_item" }, 400);

  const bytes = new Uint8Array(await c.req.arrayBuffer());
  if (bytes.length > MAX_PHOTO_BYTES) return c.json({ error: "photo_too_big" }, 413);
  if (bytes.length < 3 || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) {
    return c.json({ error: "not_jpeg" }, 415);
  }

  const id = crypto.randomUUID();
  const key = `shops/${shopId}/orders/${orderId}/${id}.jpg`;
  await c.env.PHOTOS.put(key, bytes, { httpMetadata: { contentType: "image/jpeg" } });

  // Insert only while this garment has fewer than 4 photos, so two uploads at once can't make 5.
  const res = await c.env.DB.prepare(
    `INSERT INTO order_photos (id, shop_id, order_id, item_id, kind, r2_key, bytes, created_at)
     SELECT ?, ?, ?, ?, ?, ?, ?, ?
     WHERE (SELECT COUNT(*) FROM order_photos
            WHERE order_id = ? AND shop_id = ? AND coalesce(item_id, '') = coalesce(?, '')) < ?`,
  )
    .bind(id, shopId, orderId, itemId, kind, key, bytes.length, new Date().toISOString(), orderId, shopId, itemId, MAX_PHOTOS)
    .run();
  if (!res.meta.changes) {
    await c.env.PHOTOS.delete(key);
    return c.json({ error: "too_many_photos" }, 409);
  }
  return c.json<Photo>({ id, kind, itemId }, 201);
});

async function findPhoto(c: { var: AppEnv["Variables"] }, id: string) {
  const [row] = await c.var.db
    .select({ id: orderPhotos.id, r2Key: orderPhotos.r2Key })
    .from(orderPhotos)
    .where(and(eq(orderPhotos.id, id), eq(orderPhotos.shopId, c.var.auth.shopId)))
    .limit(1);
  return row;
}

photoRoutes.get("/:id", async (c) => {
  const row = await findPhoto(c, c.req.param("id"));
  if (!row) return c.json({ error: "not_found" }, 404);
  const obj = await c.env.PHOTOS.get(row.r2Key);
  if (!obj) return c.json({ error: "not_found" }, 404);
  return new Response(obj.body, {
    headers: {
      "content-type": "image/jpeg",
      // Private: phone may cache it, shared caches may not. A photo never changes under the same id.
      "cache-control": "private, max-age=604800, immutable",
    },
  });
});

photoRoutes.delete("/:id", async (c) => {
  const row = await findPhoto(c, c.req.param("id"));
  if (!row) return c.json({ error: "not_found" }, 404);
  await c.env.PHOTOS.delete(row.r2Key);
  await c.var.db.delete(orderPhotos).where(and(eq(orderPhotos.id, row.id), eq(orderPhotos.shopId, c.var.auth.shopId)));
  return c.json({ ok: true });
});
