// The admin dashboard's numbers (GET /api/admin/overview) and the error log behind them.
import { describe, expect, it } from "vitest";
import { env } from "cloudflare:workers";
import { app } from "../worker/index";
import { api, newCustomer, newOrder, newShop } from "./helpers";
import { hourly } from "../worker/backup";
import { APP_ERRORS_PER_HOUR, logError } from "../worker/errors";
import type { AdminOverview } from "../shared/admin";
import { screenOf, errorName } from "../shared/errorReport";

const overview = async (headers: Record<string, string> = { authorization: `Bearer ${env.ADMIN_SECRET}` }) =>
  app.request("http://localhost/api/admin/overview", { headers }, env);
const shopIdOf = async (orderId: string) =>
  (await env.DB.prepare("SELECT shop_id FROM orders WHERE id = ?").bind(orderId).first<{ shop_id: string }>())!.shop_id;

describe("admin overview", () => {
  it("is hidden without the secret", async () => {
    expect((await overview({})).status).toBe(404);
    expect((await overview({ authorization: "Bearer wrong-wrong-wrong-wrong-wrong" })).status).toBe(404);
  });

  it("counts a shop's use without showing its customers", async () => {
    const { cookie } = await newShop("Dashboard Shop");
    const c = await newCustomer(cookie, "Secret Customer Name");
    const o = await newOrder(cookie, c.id, { totalAmount: 4321 });
    const shopId = await shopIdOf(o.id);
    await api("GET", "/me", { cookie }); // a visit: sets "last opened"

    const res = await overview();
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text).not.toContain("Secret Customer Name");
    expect(text).not.toContain(c.phone);
    expect(text).not.toContain("4321");

    const data = JSON.parse(text) as AdminOverview;
    expect(data.days).toHaveLength(30);
    const s = data.shops.find((x) => x.id === shopId)!;
    expect(s).toMatchObject({ name: "Dashboard Shop", plan: "trial", locked: false, customers: 1, orders: 1, ordersWeek: 1, devices: 1, backupLate: true });
    expect(s.status.received).toBe(1);
    expect(s.lastSeenAt).not.toBeNull();
    expect(s.lastActionAt).not.toBeNull();
    expect(s.daily.at(-1)).toBeGreaterThanOrEqual(2); // customer + order created today
    expect(data.daily.orders.at(-1)).toBeGreaterThanOrEqual(1);
    expect(data.totals.activeToday).toBeGreaterThanOrEqual(1);
    expect(data.feed.some((e) => e.shopId === shopId && e.entity === "order" && e.action === "created")).toBe(true);
  });

  it("'last opened' is written at most every 10 minutes", async () => {
    const { cookie } = await newShop();
    await api("GET", "/me", { cookie });
    const first = await env.DB.prepare("SELECT last_seen_at AS t FROM sessions ORDER BY rowid DESC LIMIT 1").first<{ t: string }>();
    await api("GET", "/me", { cookie });
    const second = await env.DB.prepare("SELECT last_seen_at AS t FROM sessions ORDER BY rowid DESC LIMIT 1").first<{ t: string }>();
    expect(second!.t).toBe(first!.t);
  });
});

describe("error log", () => {
  it("the phone reports a crash: screen + name, shop from the session", async () => {
    expect((await api("POST", "/client-error", { body: { route: "/orders/:id", name: "TypeError" } })).status).toBe(401);
    const { cookie } = await newShop();
    const cid = (await newCustomer(cookie)).id;
    const shopId = await shopIdOf((await newOrder(cookie, cid)).id);

    expect((await api("POST", "/client-error", { cookie, body: { route: "/orders/:id", name: "TypeError" } })).status).toBe(204);
    // Only the screen and the name: anything that could carry data is refused.
    expect((await api("POST", "/client-error", { cookie, body: { route: "/x?name=Meena", name: "TypeError" } })).status).toBe(400);
    expect((await api("POST", "/client-error", { cookie, body: { route: "/", name: "Cannot read 'Meena'" } })).status).toBe(400);

    const data = (await (await overview()).json()) as AdminOverview;
    expect(data.errors[0]).toMatchObject({ source: "app", route: "/orders/:id", name: "TypeError", shopId });
    expect(data.shops.find((s) => s.id === shopId)!.errors7d).toBe(1);
    expect(data.totals.errors24h).toBeGreaterThanOrEqual(1);
  });

  it("one shop can't flood the log", async () => {
    const { cookie } = await newShop();
    for (let i = 0; i < APP_ERRORS_PER_HOUR + 5; i++) {
      await api("POST", "/client-error", { cookie, body: { route: "/", name: "Flood" } });
    }
    const n = await env.DB.prepare("SELECT count(*) AS n FROM error_log WHERE name = 'Flood'").first<{ n: number }>();
    expect(n!.n).toBe(APP_ERRORS_PER_HOUR);
  });

  it("the hourly job removes errors older than 30 days", async () => {
    const old = new Date(Date.now() - 31 * 24 * 60 * 60 * 1000);
    await logError(env, { shopId: null, source: "cron", route: "hourly", name: "OldError" }, old);
    await logError(env, { shopId: null, source: "cron", route: "hourly", name: "NewError" });
    await hourly(env);
    const names = (await env.DB.prepare("SELECT name FROM error_log WHERE name IN ('OldError', 'NewError')").all<{ name: string }>()).results;
    expect(names.map((r) => r.name)).toEqual(["NewError"]);
  });

  it("the app strips ids and odd characters before sending", () => {
    expect(screenOf("#/orders/0f3c2a1e-9b7d-4c1a-8f2e-1234567890ab/edit?new=1")).toBe("/orders/:id/edit");
    expect(screenOf("#/customers/42")).toBe("/customers/:id");
    expect(screenOf("")).toBe("/");
    expect(errorName(new TypeError("x"))).toBe("TypeError");
    expect(errorName("just a string")).toBe("Error");
  });
});
