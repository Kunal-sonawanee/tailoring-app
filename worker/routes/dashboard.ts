// Home: six counts for a date range plus the order list by urgency; and the bell.
// All dates are Asia/Kolkata (see shared/dates.ts).
import { Hono } from "hono";
import { RANGES, addDays, daysBetween, isValidDate, istDayStartUTC, rangeIST, todayIST, type Range } from "../../shared/dates";
import { BELL_DAYS, byPriority } from "../../shared/orders";
import { MAX_RANGE_DAYS, type Dashboard, type DashboardCards, type DashboardRange, type DueLoad } from "../../shared/schemas";
import { listOrders } from "./orders";
import type { AppEnv } from "../types";

export const dashboardRoutes = new Hono<AppEnv>();

dashboardRoutes.get("/dashboard", async (c) => {
  const range = (c.req.query("range") ?? "week") as DashboardRange;
  const q = (c.req.query("q") ?? "").trim().slice(0, 50);
  const shopId = c.var.auth.shopId;
  const today = todayIST();
  let from: string, to: string;
  if (range === "custom") {
    // The tailor's own dates: both included, at most a year apart.
    from = c.req.query("from") ?? "";
    to = c.req.query("to") ?? "";
    if (!isValidDate(from) || !isValidDate(to) || daysBetween(from, to) < 0 || daysBetween(from, to) >= MAX_RANGE_DAYS) {
      return c.json({ error: "invalid_input", fields: ["from", "to"] }, 400);
    }
  } else if (RANGES.includes(range as Range)) {
    [from, to] = rangeIST(range as Range, today);
  } else {
    return c.json({ error: "invalid_input", fields: ["range"] }, 400);
  }

  const row = await c.env.DB.prepare(
    `SELECT
       COALESCE(SUM(status IN ('received','stitching') AND due_date = ?1), 0) AS dueToday,
       COALESCE(SUM(status IN ('received','stitching') AND due_date < ?1), 0) AS overdue,
       COALESCE(SUM(status IN ('received','stitching') AND due_date BETWEEN ?2 AND ?3), 0) AS inProgress,
       COALESCE(SUM(status = 'ready'), 0) AS ready,
       COALESCE(SUM(status = 'delivered' AND delivered_at >= ?4 AND delivered_at < ?5), 0) AS delivered,
       COALESCE(SUM(CASE WHEN status NOT IN ('delivered','cancelled') AND total_amount IS NOT NULL
                         THEN total_amount - COALESCE(advance_amount, 0) ELSE 0 END), 0) AS balance
     FROM orders WHERE shop_id = ?6`,
  )
    .bind(today, from, to, istDayStartUTC(from), istDayStartUTC(addDays(to, 1)), shopId)
    .first<DashboardCards>();
  const cards: DashboardCards = {
    dueToday: row?.dueToday ?? 0,
    overdue: row?.overdue ?? 0,
    inProgress: row?.inProgress ?? 0,
    ready: row?.ready ?? 0,
    delivered: row?.delivered ?? 0,
    balance: c.var.shop.usesPayments === 1 ? (row?.balance ?? 0) : null,
  };

  // Without a search: everything still open (late ones first). With a search: any status.
  const list = q
    ? await listOrders(c.var.db, shopId, { q })
    : await listOrders(c.var.db, shopId, { statuses: ["received", "stitching", "ready"], byDue: true });
  return c.json<Dashboard>({ range, from, to, cards, orders: byPriority(list, today) });
});

// Due date picker: how many pieces are still to stitch on each day of one month ("2026-12").
dashboardRoutes.get("/due-load", async (c) => {
  const month = c.req.query("month") ?? "";
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return c.json({ error: "invalid_input", fields: ["month"] }, 400);
  const { results } = await c.env.DB.prepare(
    `SELECT o.due_date AS day, SUM(COALESCE(json_extract(j.value, '$.quantity'), 1)) AS pieces
     FROM orders o, json_each(o.items) j
     WHERE o.shop_id = ? AND o.status IN ('received','stitching') AND o.due_date LIKE ?
     GROUP BY o.due_date`,
  )
    .bind(c.var.auth.shopId, `${month}-%`)
    .all<{ day: string; pieces: number }>();
  return c.json<DueLoad>(Object.fromEntries(results.map((r) => [r.day, r.pieces])));
});

dashboardRoutes.get("/notifications", async (c) => {
  const today = todayIST();
  const list = await listOrders(c.var.db, c.var.auth.shopId, {
    statuses: ["received", "stitching"],
    dueTo: addDays(today, BELL_DAYS),
    byDue: true,
  });
  return c.json(byPriority(list, today));
});
