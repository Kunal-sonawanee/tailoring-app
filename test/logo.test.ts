import { describe, expect, it } from "vitest";
import { env } from "cloudflare:workers";
import { app } from "../worker/index";
import { api, fakeJpeg, newShop } from "./helpers";
import type { Me } from "../shared/schemas";

function putLogo(cookie: string, body: Uint8Array) {
  return app.request(
    "http://localhost/api/shop/logo",
    { method: "PUT", headers: { cookie, "content-type": "image/jpeg" }, body },
    env,
  );
}

async function logoKey(cookie: string) {
  const me = (await (await api("GET", "/me", { cookie })).json()) as Me;
  return env.DB.prepare("SELECT logo_key FROM shops WHERE id = ?").bind(me.shop.id).first<string>("logo_key");
}

describe("shop logo", () => {
  it("uploads, shows, replaces (old file removed) and removes", async () => {
    const { cookie } = await newShop();
    expect(((await (await api("GET", "/me", { cookie })).json()) as Me).shop.logoUrl).toBeNull();
    expect((await api("GET", "/shop/logo", { cookie })).status).toBe(404);

    const first = await putLogo(cookie, fakeJpeg());
    expect(first.status).toBe(200);
    const url1 = ((await first.json()) as Me["shop"]).logoUrl!;
    expect(url1).toMatch(/^\/api\/shop\/logo\?v=/);
    const key1 = await logoKey(cookie);
    const got = await api("GET", "/shop/logo", { cookie });
    expect(got.status).toBe(200);
    expect(got.headers.get("content-type")).toBe("image/jpeg");
    expect(((await (await api("GET", "/me", { cookie })).json()) as Me).shop.logoUrl).toBe(url1);

    const second = (await (await putLogo(cookie, fakeJpeg(3000))).json()) as Me["shop"];
    expect(second.logoUrl).not.toBe(url1); // new URL, so phones don't show the old cached logo
    expect(await env.PHOTOS.get(key1!)).toBeNull();

    const key2 = await logoKey(cookie);
    const del = await api("DELETE", "/shop/logo", { cookie });
    expect(((await del.json()) as Me["shop"]).logoUrl).toBeNull();
    expect(await env.PHOTOS.get(key2!)).toBeNull();
    expect((await api("GET", "/shop/logo", { cookie })).status).toBe(404);
  });

  it("takes only a small JPEG", async () => {
    const { cookie } = await newShop();
    expect((await putLogo(cookie, new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0]))).status).toBe(415);
    expect((await putLogo(cookie, fakeJpeg(500 * 1024))).status).toBe(413);
  });

  it("each shop sees only its own logo", async () => {
    const a = await newShop("Shop A");
    const b = await newShop("Shop B");
    await putLogo(a.cookie, fakeJpeg());
    expect((await api("GET", "/shop/logo", { cookie: b.cookie })).status).toBe(404);
    await api("DELETE", "/shop/logo", { cookie: b.cookie });
    expect((await api("GET", "/shop/logo", { cookie: a.cookie })).status).toBe(200);
  });
});
