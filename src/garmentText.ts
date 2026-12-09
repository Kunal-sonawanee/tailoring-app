// Words for garments and design values, shared by lists, the order page and the form.
import type { TFunction } from "i18next";
import { garmentByKey } from "../shared/garments";
import type { ItemSummary } from "../shared/schemas";

/** "Blouse", or the tailor's own name for a custom garment. */
export function garmentName(t: TFunction, i: { garment: string; name: string | null }): string {
  return i.garment === "custom" ? i.name || t("garments.custom") : t(`garments.${i.garment}`);
}

/** "Blouse, Kurti ×2" */
export function itemsText(t: TFunction, items: ItemSummary[]): string {
  return items.map((i) => garmentName(t, i) + (i.quantity > 1 ? ` ×${i.quantity}` : "")).join(", ");
}

/** A template value gets its translated label; the tailor's own text is shown as typed. */
export function designValueText(t: TFunction, garment: string, option: string, value: string): string {
  const known = garmentByKey(garment)?.design.find((o) => o.key === option)?.values.includes(value);
  return known ? t(`chips.${value}`) : value;
}

/** Made in the app so photos can be tied to a garment before the order is saved. */
export function newId(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
}
