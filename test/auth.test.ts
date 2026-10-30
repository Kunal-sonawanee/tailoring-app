import { beforeEach, describe, expect, it } from "vitest";
import { env } from "cloudflare:workers";
import { api, login, newCustomer, seedShops } from "./helpers";

beforeEach(async () => {
  await seedShops();
  await env.DB.prepare("DELETE FROM login_attempts").run();
  await env.DB.prepare("UPDATE users SET disabled_at = NULL").run();
});

const wrong = (userId = "usr_owner_a", ip = "1.1.1.1") =>
  api("a", "POST", "/auth/login", { body: { userId, pin: "9999" }, ip });

describe("login", () => {
  it("lists users for the shop only", async () => {
    const res = await api("a", "GET", "/auth/shop");
    const body = (await res.json()) as { users: { id: string }[] };
    expect(body.users.map((u) => u.id).sort()).toEqual(["usr_owner_a", "usr_staff_a"]);
  });

  it("correct PIN sets an HttpOnly, Secure, SameSite=Lax cookie for 90 days", async () => {
    const res = await api("a", "POST", "/auth/login", { body: { userId: "usr_owner_a", pin: "1111" } });
    expect(res.status).toBe(200);
    const c = res.headers.get("set-cookie")!;
    expect(c).toMatch(/HttpOnly/);
    expect(c).toMatch(/Secure/);
    expect(c).toMatch(/SameSite=Lax/);
    expect(c).toMatch(/Max-Age=7776000/);
  });

  it("session token is stored hashed, not raw", async () => {
    const cookie = await login("a");
    const token = cookie.split("=")[1];
    const row = await env.DB.prepare("SELECT COUNT(*) AS n FROM sessions WHERE id = ?").bind(token).first<{ n: number }>();
    expect(row!.n).toBe(0);
    const me = await api("a", "GET", "/auth/me", { cookie });
    expect(me.status).toBe(200);
  });

  it("a user from another shop cannot log in here", async () => {
    const res = await api("a", "POST", "/auth/login", { body: { userId: "usr_owner_b", pin: "1111" } });
    expect(res.status).toBe(401);
  });

  it("disabled users cannot log in or use old sessions", async () => {
    const cookie = await login("a", "staff");
    await env.DB.prepare("UPDATE users SET disabled_at = ? WHERE id = 'usr_staff_a'").bind(Date.now()).run();
    expect((await api("a", "GET", "/customers/recent", { cookie })).status).toBe(401);
    const res = await api("a", "POST", "/auth/login", { body: { userId: "usr_staff_a", pin: "2222" } });
    expect(res.status).toBe(401);
  });

  it("logout ends the session", async () => {
    const cookie = await login("a");
    await api("a", "POST", "/auth/logout", { cookie });
    expect((await api("a", "GET", "/auth/me", { cookie })).status).toBe(401);
  });
});

describe("PIN lockout", () => {
  it("counts down remaining tries, then locks after 5 wrong PINs — even for the right PIN", async () => {
    for (let i = 4; i >= 1; i--) {
      const res = await wrong();
      expect(res.status).toBe(401);
      expect(((await res.json()) as { remaining: number }).remaining).toBe(i);
    }
    const fifth = await wrong();
    expect(fifth.status).toBe(429);
    const right = await api("a", "POST", "/auth/login", { body: { userId: "usr_owner_a", pin: "1111" } });
    expect(right.status).toBe(429);
    const body = (await right.json()) as { retryAfterMs: number };
    expect(body.retryAfterMs).toBeGreaterThan(14 * 60 * 1000);
  });

  it("changing IP does not reset the lock", async () => {
    for (let i = 0; i < 5; i++) await wrong("usr_owner_a", `10.0.0.${i}`);
    const res = await api("a", "POST", "/auth/login", { body: { userId: "usr_owner_a", pin: "1111" }, ip: "10.9.9.9" });
    expect(res.status).toBe(429);
  });

  it("one user's lock does not lock the other user", async () => {
    for (let i = 0; i < 5; i++) await wrong("usr_staff_a");
    const owner = await api("a", "POST", "/auth/login", { body: { userId: "usr_owner_a", pin: "1111" } });
    expect(owner.status).toBe(200);
  });

  it("unlocks after 15 minutes", async () => {
    for (let i = 0; i < 5; i++) await wrong();
    await env.DB.prepare("UPDATE login_attempts SET at = at - 16 * 60 * 1000").run();
    const res = await api("a", "POST", "/auth/login", { body: { userId: "usr_owner_a", pin: "1111" } });
    expect(res.status).toBe(200);
  });

  it("a successful login resets the count", async () => {
    for (let i = 0; i < 4; i++) await wrong();
    await login("a");
    const res = await wrong();
    expect(((await res.json()) as { remaining: number }).remaining).toBe(4);
  });

  it("shop-wide limit: 30 failures in an hour locks every user", async () => {
    const now = Date.now();
    const stmt = env.DB.prepare(
      "INSERT INTO login_attempts (id, shop_id, user_id, ip, ok, at) VALUES (?, 'shop_a', 'usr_staff_a', 'x', 0, ?)",
    );
    // spread over the hour so the per-user 15-minute lock isn't what triggers
    await env.DB.batch(Array.from({ length: 30 }, (_, i) => stmt.bind(`la_${i}`, now - 50 * 60 * 1000 + i)));
    const res = await api("a", "POST", "/auth/login", { body: { userId: "usr_owner_a", pin: "1111" } });
    expect(res.status).toBe(429);
  });
});

describe("protected routes and roles", () => {
  it.each([
    ["GET", "/customers/recent"],
    ["GET", "/garment-types"],
    ["POST", "/customers/search"],
    ["GET", "/measurements/customer/x"],
    ["GET", "/auth/me"],
  ])("%s %s needs a session", async (method, path) => {
    const res = await api("a", method, path, { body: method === "POST" ? { q: "a" } : undefined });
    expect(res.status).toBe(401);
  });

  it("staff cannot delete customers; owner can", async () => {
    const owner = await login("a");
    const staff = await login("a", "staff");
    const c = newCustomer({ customerNo: 900 });
    await api("a", "PUT", `/customers/${c.id}`, { body: c.body, cookie: owner });
    expect((await api("a", "DELETE", `/customers/${c.id}`, { cookie: staff })).status).toBe(403);
    expect((await api("a", "DELETE", `/customers/${c.id}`, { cookie: owner })).status).toBe(200);
    expect((await api("a", "GET", `/customers/${c.id}`, { cookie: owner })).status).toBe(404);
  });
});
