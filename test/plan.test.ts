import { describe, expect, it } from "vitest";
import { env } from "cloudflare:workers";
import { admin, api, newShop } from "./helpers";
import { planState } from "../shared/plan";
import type { Me } from "../shared/schemas";

const DAY = 24 * 60 * 60 * 1000;
const iso = (ms: number) => new Date(ms).toISOString();

describe("planState", () => {
  const now = new Date("2026-12-10T06:00:00Z");
  it("counts trial days left, rounding up", () => {
    expect(planState({ plan: "trial", trialEndsAt: iso(now.getTime() + 15 * DAY), paidUntil: null }, now)).toEqual({
      plan: "trial",
      locked: false,
      daysLeft: 15,
    });
    expect(planState({ plan: "trial", trialEndsAt: iso(now.getTime() + 3.2 * DAY), paidUntil: null }, now).daysLeft).toBe(4);
  });
  it("locks an ended trial, an ended paid period and a locked plan", () => {
    expect(planState({ plan: "trial", trialEndsAt: iso(now.getTime() - 1), paidUntil: null }, now).locked).toBe(true);
    expect(planState({ plan: "active", trialEndsAt: iso(0), paidUntil: iso(now.getTime() - 1) }, now).locked).toBe(true);
    expect(planState({ plan: "active", trialEndsAt: iso(0), paidUntil: null }, now).locked).toBe(true);
    expect(planState({ plan: "locked", trialEndsAt: iso(now.getTime() + DAY), paidUntil: null }, now).locked).toBe(true);
  });
});

describe("read-only lock", () => {
  it("after the trial: reads work, writes return 402, plan becomes locked", async () => {
    const { cookie, phone } = await newShop();
    await env.DB.prepare("UPDATE shops SET trial_ends_at = ? WHERE phone = ?").bind(iso(Date.now() - 1000), phone).run();

    const me = await api("GET", "/me", { cookie });
    expect(me.status).toBe(200);
    expect(((await me.json()) as Me).access).toEqual({ locked: true, daysLeft: null });
    const row = await env.DB.prepare("SELECT plan FROM shops WHERE phone = ?").bind(phone).first<{ plan: string }>();
    expect(row!.plan).toBe("locked");

    expect((await api("PATCH", "/shop", { cookie, body: { name: "X" } })).status).toBe(402);
    // Login and logout still work.
    expect((await api("POST", "/auth/login", { body: { phone, pin: "1234" } })).status).toBe(200);
  });

  it("the admin route unlocks a shop after payment", async () => {
    const { cookie, phone } = await newShop();
    await env.DB.prepare("UPDATE shops SET trial_ends_at = ? WHERE phone = ?").bind(iso(Date.now() - 1000), phone).run();
    await api("GET", "/me", { cookie });

    const paidUntil = iso(Date.now() + 30 * DAY);
    const res = await admin("/set-plan", { phone, plan: "active", paidUntil });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ plan: "active", paidUntil });
    expect((await api("PATCH", "/shop", { cookie, body: { name: "X" } })).status).toBe(200);
  });
});

describe("admin", () => {
  it("is invisible without the right secret", async () => {
    const { phone } = await newShop();
    for (const authorization of [undefined, "Bearer wrong", `Bearer ${env.ADMIN_SECRET}x`]) {
      const res = await api("POST", "/admin/reset-pin", {
        body: { phone, pin: "9999" },
        headers: authorization ? { authorization } : {},
      });
      expect(res.status).toBe(404);
    }
  });

  it("resets a PIN, clears the lockout and logs out every device", async () => {
    const { phone, cookie } = await newShop();
    for (let i = 0; i < 5; i++) await api("POST", "/auth/login", { body: { phone, pin: "0000" } });

    expect((await admin("/reset-pin", { phone, pin: "5678" })).status).toBe(200);
    expect((await api("GET", "/me", { cookie })).status).toBe(401);
    expect((await api("POST", "/auth/login", { body: { phone, pin: "1234" } })).status).toBe(401);
    expect((await api("POST", "/auth/login", { body: { phone, pin: "5678" } })).status).toBe(200);
  });

  it("needs paidUntil to activate a plan", async () => {
    const { phone } = await newShop();
    expect((await admin("/set-plan", { phone, plan: "active" })).status).toBe(400);
  });
});
