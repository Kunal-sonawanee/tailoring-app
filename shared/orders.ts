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
