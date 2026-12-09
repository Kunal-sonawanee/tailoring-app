import { describe, expect, it } from "vitest";
import { env } from "cloudflare:workers";
import { api, cookieFrom, newPhone, newShop } from "./helpers";
import type { Me } from "../shared/schemas";

describe("signup", () => {
  it("creates shop + owner, logs in, starts a 15-day trial", async () => {
    const phone = newPhone();
    const res = await api("POST", "/auth/signup", {
      body: { phone: `+91 ${phone}`, pin: "1234", pin2: "1234", shopName: "Stitch Art", ownerName: "Sunita" },
    });
    expect(res.status).toBe(201);
    const cookie = res.headers.get("set-cookie") ?? "";
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/Secure/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
    expect(cookie).toMatch(/Max-Age=2592000/); // 30 days

    const me = (await (await api("GET", "/me", { cookie: cookieFrom(res) })).json()) as Me;
    expect(me.user).toMatchObject({ name: "Sunita", phone, role: "owner" });
    expect(me.shop).toMatchObject({ name: "Stitch Art", language: "mr", unit: "in", usesPayments: true, plan: "trial" });
    expect(me.access).toEqual({ locked: false, daysLeft: 15 });
  });

  it("never stores the PIN or the raw session token", async () => {
    const phone = newPhone();
    const res = await api("POST", "/auth/signup", {
      body: { phone, pin: "4321", pin2: "4321", shopName: "S", ownerName: "O" },
    });
    const token = cookieFrom(res).split("=")[1];
    const user = await env.DB.prepare("SELECT pin_hash, pin_salt FROM users WHERE phone = ?").bind(phone).first<{
      pin_hash: string;
      pin_salt: string;
    }>();
    expect(user!.pin_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(user!.pin_salt).toMatch(/^[0-9a-f]{32}$/);
    const raw = await env.DB.prepare("SELECT COUNT(*) AS n FROM sessions WHERE token_hash = ?").bind(token).first<{ n: number }>();
    expect(raw!.n).toBe(0);
  });

  it("rejects a taken phone, mismatched PINs and bad input", async () => {
    const { phone } = await newShop();
    const taken = await api("POST", "/auth/signup", {
      body: { phone, pin: "1111", pin2: "1111", shopName: "X", ownerName: "Y" },
    });
    expect(taken.status).toBe(409);

    const mismatch = await api("POST", "/auth/signup", {
      body: { phone: newPhone(), pin: "1111", pin2: "2222", shopName: "X", ownerName: "Y" },
    });
    expect(mismatch.status).toBe(400);
    expect(await mismatch.json()).toMatchObject({ fields: ["pin2"] });

    const bad = await api("POST", "/auth/signup", {
      body: { phone: "12345", pin: "12", pin2: "12", shopName: "", ownerName: "Y" },
    });
    expect(bad.status).toBe(400);
    expect((await bad.json()) as { fields: string[] }).toMatchObject({ fields: ["phone", "pin", "shopName"] });
  });
});

describe("login", () => {
  it("logs in with the right PIN and out again", async () => {
    const { phone } = await newShop();
    const res = await api("POST", "/auth/login", { body: { phone, pin: "1234" } });
    expect(res.status).toBe(200);
    const cookie = cookieFrom(res);
    expect((await api("GET", "/me", { cookie })).status).toBe(200);

    await api("POST", "/auth/logout", { cookie });
    expect((await api("GET", "/me", { cookie })).status).toBe(401);
  });

  it("gives the same answer for an unknown phone as for a wrong PIN", async () => {
    const res = await api("POST", "/auth/login", { body: { phone: newPhone(), pin: "1234" } });
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "wrong_pin", remaining: 5 });
  });

  it("locks the phone for 15 minutes after 5 wrong PINs, even against the right PIN", async () => {
    const { phone } = await newShop();
    for (let i = 4; i >= 1; i--) {
      const res = await api("POST", "/auth/login", { body: { phone, pin: "0000" } });
      expect(res.status).toBe(401);
      expect(await res.json()).toEqual({ error: "wrong_pin", remaining: i });
    }
    const fifth = await api("POST", "/auth/login", { body: { phone, pin: "0000" } });
    expect(fifth.status).toBe(429);
    expect(await fifth.json()).toEqual({ error: "locked", retryAfterSec: 900 });

    const right = await api("POST", "/auth/login", { body: { phone, pin: "1234" } });
    expect(right.status).toBe(429);

    // 15 minutes later it works again.
    await env.DB.prepare("UPDATE users SET locked_until = ? WHERE phone = ?")
      .bind(new Date(Date.now() - 1000).toISOString(), phone)
      .run();
    expect((await api("POST", "/auth/login", { body: { phone, pin: "1234" } })).status).toBe(200);
  });

  it("resets the wrong-PIN count after a good login", async () => {
    const { phone } = await newShop();
    for (let i = 0; i < 4; i++) await api("POST", "/auth/login", { body: { phone, pin: "0000" } });
    await api("POST", "/auth/login", { body: { phone, pin: "1234" } });
    const res = await api("POST", "/auth/login", { body: { phone, pin: "0000" } });
    expect(await res.json()).toEqual({ error: "wrong_pin", remaining: 4 });
  });

  it("refuses expired sessions", async () => {
    const { cookie } = await newShop();
    await env.DB.prepare("UPDATE sessions SET expires_at = ?").bind(new Date(Date.now() - 1000).toISOString()).run();
    expect((await api("GET", "/me", { cookie })).status).toBe(401);
  });
});
