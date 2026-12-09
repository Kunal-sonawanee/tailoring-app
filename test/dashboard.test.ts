import { describe, expect, it } from "vitest";
import { env } from "cloudflare:workers";
import { api, newCustomer, newOrder, newShop } from "./helpers";
import { addDays, istDayStartUTC, rangeIST, todayIST } from "../shared/dates";
import { byPriority } from "../shared/orders";
import type { Dashboard, OrderDetail, OrderListItem } from "../shared/schemas";

const today = todayIST();
const move = (cookie: string, id: string, ...steps: string[]) =>
  steps.reduce(
    (p, status) => p.then(() => api("POST", `/orders/${id}/status`, { cookie, body: { status } })).then(() => undefined),
    Promise.resolve(),
  );
const dash = async (cookie: string, qs = "") => (await (await api("GET", `/dashboard${qs}`, { cookie })).json()) as Dashboard;

describe("date ranges (IST)", () => {
  it("week is Monday–Sunday, month is the calendar month", () => {
    expect(rangeIST("week", "2026-12-10")).toEqual(["2026-12-07", "2026-12-13"]); // a Thursday
    expect(rangeIST("week", "2026-12-13")).toEqual(["2026-12-07", "2026-12-13"]); // Sunday
    expect(rangeIST("month", "2026-02-10")).toEqual(["2026-02-01", "2026-02-28"]);
    expect(rangeIST("today", "2026-12-10")).toEqual(["2026-12-10", "2026-12-10"]);
    expect(istDayStartUTC("2026-12-10")).toBe("2026-12-09T18:30:00.000Z");
  });
});

describe("dashboard", () => {
  it("counts the six cards and lists open orders late-first", async () => {
    const { cookie } = await newShop();
    const { id } = await newCustomer(cookie);
    const late = await newOrder(cookie, id, { dueDate: addDays(today, -2), totalAmount: 1000, advanceAmount: 300 });
    const dueToday = await newOrder(cookie, id, { dueDate: today, totalAmount: 500 });
    const later = await newOrder(cookie, id, { dueDate: addDays(today, 20) });
    const ready = await newOrder(cookie, id, { dueDate: addDays(today, 1), totalAmount: 800, advanceAmount: 800 });
    await move(cookie, ready.id, "stitching", "ready");
    const delivered = await newOrder(cookie, id, { dueDate: today, totalAmount: 900 });
    await move(cookie, delivered.id, "stitching", "ready", "delivered");
    const cancelled = await newOrder(cookie, id, { dueDate: today, totalAmount: 400 });
    await move(cookie, cancelled.id, "cancelled");

    const d = await dash(cookie, "?range=month");
    expect(d.cards).toMatchObject({ dueToday: 1, overdue: 1, ready: 1, delivered: 1, balance: 700 + 500 });
    // In progress = open orders due inside this month.
    const inMonth = [late, dueToday, later].filter((o) => o.dueDate >= d.from && o.dueDate <= d.to).length;
    expect(d.cards.inProgress).toBe(inMonth);
    expect(d.orders.map((o) => o.orderNo)).toEqual([late.orderNo, dueToday.orderNo, later.orderNo, ready.orderNo]);

    // Search covers every status.
    const s = await dash(cookie, `?range=today&q=${delivered.orderNo}`);
    expect(s.orders.map((o) => o.status)).toEqual(["delivered"]);
  });

  it("hides the balance when payments are off, and rejects unknown ranges", async () => {
    const { cookie } = await newShop();
    await api("PATCH", "/shop", { cookie, body: { usesPayments: false } });
    expect((await dash(cookie)).cards.balance).toBeNull();
    expect((await api("GET", "/dashboard?range=year", { cookie })).status).toBe(400);
  });

  it("sorts by colour, then due date", () => {
    const o = (orderNo: number, status: OrderListItem["status"], dueDate: string) => ({ orderNo, status, dueDate });
    const sorted = byPriority(
      [o(1, "ready", "2026-12-01"), o(2, "received", "2026-12-30"), o(3, "stitching", "2026-12-09"), o(4, "received", "2026-12-11")],
      "2026-12-10",
    );
    expect(sorted.map((x) => x.orderNo)).toEqual([3, 4, 2, 1]);
  });
});

describe("bell", () => {
  it("lists Received/Stitching orders late or due within 2 days, late first", async () => {
    const { cookie } = await newShop();
    const { id } = await newCustomer(cookie);
    const inTwo = await newOrder(cookie, id, { dueDate: addDays(today, 2) });
    await newOrder(cookie, id, { dueDate: addDays(today, 3) });
    const late = await newOrder(cookie, id, { dueDate: addDays(today, -1) });
    const readyLate = await newOrder(cookie, id, { dueDate: addDays(today, -1) });
    await move(cookie, readyLate.id, "stitching", "ready");
    const list = (await (await api("GET", "/notifications", { cookie })).json()) as OrderListItem[];
    expect(list.map((o) => o.id)).toEqual([late.id, inTwo.id]);
  });
});

describe("whatsapp tap", () => {
  it("records the tap per stage", async () => {
    const { cookie } = await newShop();
    const { id } = await newCustomer(cookie);
    const o = await newOrder(cookie, id);
    const res = await api("POST", `/orders/${o.id}/whatsapp`, { cookie, body: { stage: "received" } });
    expect(res.status).toBe(200);
    const d = (await (await api("GET", `/orders/${o.id}`, { cookie })).json()) as OrderDetail;
    expect(d.waReceivedAt).toBeTruthy();
    expect(d.waReadyAt).toBeNull();
    expect((await api("POST", `/orders/${o.id}/whatsapp`, { cookie, body: { stage: "paid" } })).status).toBe(400);
    const row = await env.DB.prepare("SELECT wa_received_at FROM orders WHERE id = ?").bind(o.id).first<{ wa_received_at: string }>();
    expect(row!.wa_received_at).toBe(d.waReceivedAt);
  });
});
