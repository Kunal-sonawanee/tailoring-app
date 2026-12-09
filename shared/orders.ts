// Order status steps and the priority colour (spec: "Orders").
import { daysBetween, todayIST } from "./dates";

export const STATUSES = ["received", "stitching", "ready", "delivered", "cancelled"] as const;
export type Status = (typeof STATUSES)[number];
export const STEPS: readonly Status[] = ["received", "stitching", "ready", "delivered"];

export function nextStatus(s: Status): Status | null {
  const i = STEPS.indexOf(s);
  return i >= 0 && i < STEPS.length - 1 ? STEPS[i + 1] : null;
}

export function prevStatus(s: Status): Status | null {
  const i = STEPS.indexOf(s);
  return i > 0 ? STEPS[i - 1] : null;
}

/** One step forward, one step back, or Cancel (from any step before Delivered). */
export function canMove(from: Status, to: Status): boolean {
  if (to === "cancelled") return from !== "delivered" && from !== "cancelled";
  return nextStatus(from) === to || prevStatus(from) === to;
}

export type Priority = "red" | "orange" | "yellow" | "green" | "grey";

/** Only Received and Stitching orders get a colour; dates are Asia/Kolkata. */
export function priority(status: Status, dueDate: string, today: string = todayIST()): Priority {
  if (status !== "received" && status !== "stitching") return "grey";
  const days = daysBetween(today, dueDate);
  if (days < 0) return "red";
  if (days <= 1) return "orange";
  if (days <= 3) return "yellow";
  return "green";
}

const RANK: Record<Priority, number> = { red: 0, orange: 1, yellow: 2, green: 3, grey: 4 };

/** Dashboard order: by colour (late first), then by due date, oldest first. */
export function byPriority<T extends { status: Status; dueDate: string; orderNo: number }>(list: T[], today = todayIST()): T[] {
  return [...list].sort(
    (a, b) =>
      RANK[priority(a.status, a.dueDate, today)] - RANK[priority(b.status, b.dueDate, today)] ||
      a.dueDate.localeCompare(b.dueDate) ||
      a.orderNo - b.orderNo,
  );
}

/** Bell: Received / Stitching orders that are late or due within this many days. */
export const BELL_DAYS = 2;

export const WA_STAGES = ["received", "ready"] as const;
export type WaStage = (typeof WA_STAGES)[number];

/** Which WhatsApp message fits an order's status, if any. */
export function waStageFor(status: Status): WaStage | null {
  return status === "received" ? "received" : status === "ready" ? "ready" : null;
}

// ---- Item letters: each garment in an order gets a letter, shown as 1001A, 1001B… ----

/** 0 → "A", 25 → "Z", 26 → "AA" … */
export function letterAt(n: number): string {
  let s = "";
  for (let i = n; i >= 0; i = Math.floor(i / 26) - 1) s = String.fromCharCode(65 + (i % 26)) + s;
  return s;
}

function letterIndex(letter: string): number {
  let n = 0;
  for (const ch of letter) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

/**
 * Gives every item a letter. An item keeps the letter it already has (also when others are removed),
 * so a tag written on the cloth stays right. New items get the letters after the highest one in use.
 */
export function assignLetters<T extends { letter?: string | null }>(items: T[]): (T & { letter: string })[] {
  const valid = (l?: string | null) => !!l && /^[A-Z]{1,2}$/.test(l);
  const used = new Set(items.filter((i) => valid(i.letter)).map((i) => i.letter as string));
  let next = Math.max(-1, ...[...used].map(letterIndex)) + 1;
  return items.map((i) => {
    if (valid(i.letter) && used.has(i.letter as string)) {
      used.delete(i.letter as string); // a repeated letter (shouldn't happen) gets a new one the second time
      return { ...i, letter: i.letter as string };
    }
    return { ...i, letter: letterAt(next++) };
  });
}

/** "1001B" */
export function itemNo(orderNo: number, letter: string): string {
  return `${orderNo}${letter}`;
}

/** "1001", "1001b", "#1001B" → { orderNo: 1001, letter: "B" }; anything else → null. */
export function parseOrderRef(q: string): { orderNo: number; letter: string | null } | null {
  const m = q.trim().match(/^#?(\d{3,7})([a-z]{1,2})?$/i);
  return m ? { orderNo: Number(m[1]), letter: m[2]?.toUpperCase() ?? null } : null;
}
