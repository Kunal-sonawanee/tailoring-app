import { Hono } from "hono";
import { and, eq } from "drizzle-orm";
import { shops, users, type ShopRow } from "../db/schema";
import { MAX_PHOTO_BYTES, shopPatchSchema, type Me } from "../../shared/schemas";
import { planState } from "../../shared/plan";
import { shopGarments } from "../../shared/garments";
import { readJson } from "../validate";
import type { AppEnv } from "../types";
import { trashObject } from "../trash";

export const meRoutes = new Hono<AppEnv>();

function parseList(json: string | null): string[] | null {
  try {
    const v = json ? JSON.parse(json) : null;
    return Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
}

function toMeShop(shop: ShopRow): Me["shop"] {
  return {
    id: shop.id,
    name: shop.name,
    ownerName: shop.ownerName,
    phone: shop.phone,
    address: shop.address,
    // The key's file name is new on every upload, so the URL changes and phones fetch the new logo.
    logoUrl: shop.logoKey ? `/api/shop/logo?v=${shop.logoKey.split("/").pop()!.replace(".jpg", "")}` : null,
    language: shop.language,
    unit: shop.unit,
    usesPayments: shop.usesPayments === 1,
    garments: shopGarments(parseList(shop.garments)),
    customGarments: parseList(shop.customGarments) ?? [],
    plan: shop.plan,
    trialEndsAt: shop.trialEndsAt,
    paidUntil: shop.paidUntil,
    lastBackupAt: shop.lastBackupAt,
  };
}

// The logged-in user, their shop's settings, and trial status.
meRoutes.get("/me", async (c) => {
  const { userId, shopId } = c.var.auth;
  const [user] = await c.var.db
    .select()
    .from(users)
    .where(and(eq(users.id, userId), eq(users.shopId, shopId)))
    .limit(1);
  if (!user) return c.json({ error: "unauthorized" }, 401);
  const shop = c.var.shop;
  const state = planState(shop);
  return c.json<Me>({
    user: { id: user.id, name: user.name, phone: user.phone, role: user.role },
    shop: toMeShop(shop),
    access: { locked: state.locked, daysLeft: state.daysLeft },
  });
});

// Update shop settings (owner only; staff come in v2).
meRoutes.patch("/shop", async (c) => {
  if (c.var.auth.role !== "owner") return c.json({ error: "not_found" }, 404);
  const input = await readJson(c, shopPatchSchema);
  if (!input.ok) return input.res;
  const { usesPayments, address, garments, customGarments, ...rest } = input.data;
  const changes: Partial<ShopRow> = { ...rest };
  if (garments !== undefined) changes.garments = JSON.stringify(shopGarments(garments));
  if (customGarments !== undefined) changes.customGarments = JSON.stringify(customGarments);
  if (usesPayments !== undefined) changes.usesPayments = usesPayments ? 1 : 0;
  if (address !== undefined) changes.address = address || null;

  let shop = c.var.shop;
  if (Object.keys(changes).length > 0) {
    [shop] = await c.var.db.update(shops).set(changes).where(eq(shops.id, c.var.auth.shopId)).returning();
  }
  return c.json(toMeShop(shop));
});

// Shop logo, kept in the private R2 bucket like order photos. The browser sends a small JPEG.
meRoutes.put("/shop/logo", async (c) => {
  if (c.var.auth.role !== "owner") return c.json({ error: "not_found" }, 404);
  if (Number(c.req.header("content-length") ?? 0) > MAX_PHOTO_BYTES) return c.json({ error: "photo_too_big" }, 413);
  const bytes = new Uint8Array(await c.req.arrayBuffer());
  if (bytes.length > MAX_PHOTO_BYTES) return c.json({ error: "photo_too_big" }, 413);
  if (bytes.length < 3 || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) {
    return c.json({ error: "not_jpeg" }, 415);
  }
  const shopId = c.var.auth.shopId;
  const key = `shops/${shopId}/logo/${crypto.randomUUID()}.jpg`;
  await c.env.PHOTOS.put(key, bytes, { httpMetadata: { contentType: "image/jpeg" } });
  const [shop] = await c.var.db.update(shops).set({ logoKey: key }).where(eq(shops.id, shopId)).returning();
  if (c.var.shop.logoKey) await trashObject(c.env.PHOTOS, c.var.shop.logoKey, { logo: "1" });
  return c.json(toMeShop(shop));
});

meRoutes.delete("/shop/logo", async (c) => {
  if (c.var.auth.role !== "owner") return c.json({ error: "not_found" }, 404);
  const [shop] = await c.var.db.update(shops).set({ logoKey: null }).where(eq(shops.id, c.var.auth.shopId)).returning();
  if (c.var.shop.logoKey) await trashObject(c.env.PHOTOS, c.var.shop.logoKey, { logo: "1" });
  return c.json(toMeShop(shop));
});

// Only ever the session's own shop's logo.
meRoutes.get("/shop/logo", async (c) => {
  const key = c.var.shop.logoKey;
  const obj = key ? await c.env.PHOTOS.get(key) : null;
  if (!obj) return c.json({ error: "not_found" }, 404);
  return new Response(obj.body, {
    headers: { "content-type": "image/jpeg", "cache-control": "private, max-age=604800, immutable" },
  });
});
