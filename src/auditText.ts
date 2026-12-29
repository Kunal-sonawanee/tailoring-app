// History entries (shared/audit.ts) in words: "Total: ₹1,500 → ₹1,200", "A · Blouse: Length 14 → 14.5".
import type { TFunction } from "i18next";
import type { AuditAction, AuditChange, AuditItem } from "../shared/audit";
import { formatDate, timeIST } from "../shared/dates";
import { formatMoney } from "../shared/money";
import { formatPhone } from "../shared/phone";
import { fieldLabel, formatMeasure, garmentOfKey } from "../shared/garments";
import { designValueText, garmentName } from "./garmentText";

export function actionTitle(t: TFunction, action: AuditAction, entity: "order" | "customer"): string {
  if (action === "created") return t(entity === "order" ? "history.orderMade" : "history.customerAdded");
  return t(`history.${action}`);
}

export function whenText(t: TFunction, iso: string): string {
  const { hm, pm } = timeIST(iso);
  return `${formatDate(iso)}, ${hm} ${t(pm ? "history.pm" : "history.am")}`;
}

const itemText = (t: TFunction, i: AuditItem) => `${i.letter} · ${garmentName(t, i)}`;
/** A customer's saved set is per garment key: "blouse" or "custom:frock". */
const garmentKeyText = (t: TFunction, key: string) =>
  key.startsWith("custom:") ? key.charAt(7).toUpperCase() + key.slice(8) : garmentName(t, { garment: key, name: null });
const arrow = (a: string, b: string) => `${a} → ${b}`;
const none = "—";

export function changeText(t: TFunction, c: AuditChange): string {
  switch (c.k) {
    case "notes":
      return `${t("orders.notes")}: ${arrow(c.from ? `“${c.from}”` : none, c.to ? `“${c.to}”` : none)}`;
    case "due":
      return `${t("history.due")}: ${arrow(formatDate(c.from), formatDate(c.to))}`;
    case "total":
    case "advance":
    case "discount": {
      const m = (n: number | null) => (n === null ? none : formatMoney(n));
      return `${t(`history.${c.k}`)}: ${arrow(m(c.from), m(c.to))}`;
    }
    case "status":
      return arrow(t(`status.${c.from}`), t(`status.${c.to}`));
    case "added":
      return `${t("history.added")}: ${itemText(t, c.item)}`;
    case "removed":
      return `${t("history.removed")}: ${itemText(t, c.item)}`;
    case "garment":
      return `${c.item.letter}: ${arrow(garmentName(t, c.from), garmentName(t, c.item))}`;
    case "qty":
      return `${itemText(t, c.item)}: ${t("history.qty")} ${arrow(String(c.from), String(c.to))}`;
    case "measure": {
      const where = c.item ? itemText(t, c.item) : c.garment ? garmentKeyText(t, c.garment) : "";
      const v = (n: number | null) => (n === null ? none : formatMeasure(n));
      return `${where ? `${where}: ` : ""}${t(fieldLabel(c.field, garmentOfKey(c.item?.garment ?? c.garment ?? "")?.fields))} ${arrow(v(c.from), v(c.to))}`;
    }
    case "design": {
      const v = (s: string | null) => (s === null ? none : designValueText(t, c.item.garment, c.option, s));
      return `${itemText(t, c.item)}: ${t(`design.${c.option}`)} ${arrow(v(c.from), v(c.to))}`;
    }
    case "staff":
      return `${itemText(t, c.item)}: ${t("staff.stitchedBy")} ${arrow(c.from ?? none, c.to ?? none)}`;
    case "photo":
      return `${c.item ? `${itemText(t, c.item)}: ` : ""}${t(`photo.${c.kind}`)}`;
    case "whatsapp":
      return t(c.stage === "ready" ? "history.waReady" : "history.waReceived");
    case "name":
      return `${t("history.name")}: ${arrow(c.from || none, c.to)}`;
    case "phone":
      return `${t("history.phone")}: ${arrow(formatPhone(c.from), formatPhone(c.to))}`;
  }
}
