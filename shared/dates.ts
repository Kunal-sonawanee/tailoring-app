// All "today / late / due" logic is in IST (Asia/Kolkata, UTC+5:30, no DST). Workers run in UTC.
export const IST_OFFSET_MS = 330 * 60 * 1000;
export const DAY_MS = 24 * 60 * 60 * 1000;

/** IST calendar date for a moment, as YYYY-MM-DD. */
export function todayIST(now: Date = new Date()): string {
  return new Date(now.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

/** Adds whole days to a YYYY-MM-DD date. */
export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/** Whole days from `from` to `to` (both YYYY-MM-DD). Positive when `to` is later. */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);
}

export function isValidDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s);
}

/** YYYY-MM-DD (or an ISO timestamp, shown as its IST date) → dd/mm/yyyy */
/** An ISO time → "4:30" and whether it is pm, in India time (for history lines). */
export function timeIST(iso: string): { hm: string; pm: boolean } {
  const d = new Date(Date.parse(iso) + IST_OFFSET_MS);
  const h = d.getUTCHours();
  return { hm: `${h % 12 || 12}:${String(d.getUTCMinutes()).padStart(2, "0")}`, pm: h >= 12 };
}

export function formatDate(value: string): string {
  const ymd = value.length === 10 ? value : todayIST(new Date(value));
  const [y, m, d] = ymd.split("-");
  return `${d}/${m}/${y}`;
}

export const RANGES = ["today", "week", "month"] as const;
export type Range = (typeof RANGES)[number];

/** First and last IST date (inclusive) of today / this week (Monday–Sunday) / this calendar month. */
export function rangeIST(range: Range, today: string = todayIST()): [string, string] {
  if (range === "today") return [today, today];
  if (range === "week") {
    const weekday = new Date(`${today}T00:00:00Z`).getUTCDay(); // 0 = Sunday
    const monday = addDays(today, -((weekday + 6) % 7));
    return [monday, addDays(monday, 6)];
  }
  const first = `${today.slice(0, 8)}01`;
  const nextMonth = new Date(`${first}T00:00:00Z`);
  nextMonth.setUTCMonth(nextMonth.getUTCMonth() + 1);
  return [first, addDays(nextMonth.toISOString().slice(0, 10), -1)];
}

/** The UTC moment an IST date starts, as ISO-8601 (for comparing with stored UTC timestamps). */
export function istDayStartUTC(date: string): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) - IST_OFFSET_MS).toISOString();
}
