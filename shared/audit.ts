// History of important changes (the `audit_log` table). Each entry says what changed, from what, to what,
// in words that stay true later (e.g. the stitcher's name as it was). Entries are only ever added.
// Shown on the order page and the customer page ("History"); kept in backups.
import type { Measurements } from "./garments";
import type { OrderItem } from "./schemas";

export type AuditEntity = "order" | "customer" | "staff";
export type AuditAction =
  | "created"
  | "edited"
  | "status"
  | "bill"
  | "photo_added"
  | "photo_deleted"
  | "whatsapp"
  | "measurements";

/** A cloth in an order, as history names it: "A · blouse" (custom: its own name). */
export type AuditItem = { letter: string; garment: string; name: string | null };

export type AuditChange =
  | { k: "notes"; from: string | null; to: string | null }
  | { k: "due"; from: string; to: string }
  | { k: "total" | "advance" | "discount"; from: number | null; to: number | null }
  | { k: "status"; from: string; to: string }
  | { k: "added" | "removed"; item: AuditItem }
  | { k: "garment"; item: AuditItem; from: AuditItem }
  | { k: "qty"; item: AuditItem; from: number; to: number }
  | { k: "measure"; item: AuditItem | null; garment?: string; field: string; from: number | null; to: number | null }
  | { k: "design"; item: AuditItem; option: string; from: string | null; to: string | null }
  | { k: "staff"; item: AuditItem; from: string | null; to: string | null }
  | { k: "photo"; item: AuditItem | null; kind: string }
  | { k: "whatsapp"; stage: string }
  | { k: "name" | "phone"; from: string; to: string };

export type AuditEvent = {
  id: string;
  at: string;
  action: AuditAction;
  changes: AuditChange[];
};

export const auditItem = (i: Pick<OrderItem, "letter" | "garment" | "name">): AuditItem => ({
  letter: i.letter,
  garment: i.garment,
  name: i.name,
});

/** Every number that differs between two measurement sets. */
export function diffMeasurements(
  item: AuditItem | null,
  before: Measurements,
  after: Measurements,
  garment?: string,
): AuditChange[] {
  const fields = [...new Set([...Object.keys(before), ...Object.keys(after)])] as (keyof Measurements)[];
  return fields
    .filter((f) => before[f] !== after[f])
    .map((f) => ({ k: "measure" as const, item, ...(garment ? { garment } : {}), field: f, from: before[f] ?? null, to: after[f] ?? null }));
}

type OrderState = {
  notes: string | null;
  dueDate: string;
  totalAmount: number | null;
  advanceAmount: number | null;
  items: OrderItem[];
};

/** What an order edit changed. `staffName` turns a staff id into the name to keep in history. */
export function diffOrder(before: OrderState, after: OrderState, staffName: (id: string | null) => string | null): AuditChange[] {
  const out: AuditChange[] = [];
  if ((before.notes ?? null) !== (after.notes ?? null)) out.push({ k: "notes", from: before.notes ?? null, to: after.notes ?? null });
  if (before.dueDate !== after.dueDate) out.push({ k: "due", from: before.dueDate, to: after.dueDate });
  if (before.totalAmount !== after.totalAmount) out.push({ k: "total", from: before.totalAmount, to: after.totalAmount });
  if (before.advanceAmount !== after.advanceAmount) out.push({ k: "advance", from: before.advanceAmount, to: after.advanceAmount });

  const old = new Map(before.items.map((i) => [i.id, i]));
  const now = new Set(after.items.map((i) => i.id));
  for (const i of before.items) if (!now.has(i.id)) out.push({ k: "removed", item: auditItem(i) });
  for (const i of after.items) {
    const p = old.get(i.id);
    const item = auditItem(i);
    if (!p) {
      out.push({ k: "added", item });
      continue;
    }
    if (p.garment !== i.garment || (p.name ?? null) !== (i.name ?? null)) out.push({ k: "garment", item, from: auditItem(p) });
    if (p.quantity !== i.quantity) out.push({ k: "qty", item, from: p.quantity, to: i.quantity });
    if ((p.staffId ?? null) !== (i.staffId ?? null)) out.push({ k: "staff", item, from: staffName(p.staffId), to: staffName(i.staffId) });
    for (const o of new Set([...Object.keys(p.design), ...Object.keys(i.design)])) {
      if (p.design[o] !== i.design[o]) out.push({ k: "design", item, option: o, from: p.design[o] ?? null, to: i.design[o] ?? null });
    }
    out.push(...diffMeasurements(item, p.measurements, i.measurements));
  }
  return out;
}
