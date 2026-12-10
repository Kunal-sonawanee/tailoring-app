// Words for garments and design values, shared by lists, the order page and the form.
import type { TFunction } from "i18next";
import { garmentByKey, MAX_CUSTOM_TEXT } from "../shared/garments";
import type { ItemSummary } from "../shared/schemas";

/** "Blouse", or the tailor's own name for a custom garment. */
export function garmentName(t: TFunction, i: { garment: string; name: string | null }): string {
  return i.garment === "custom" ? i.name || t("garments.custom") : t(`garments.${i.garment}`);
}

/** "Blouse, Kurti ×2" */
export function itemsText(t: TFunction, items: ItemSummary[]): string {
  return items.map((i) => garmentName(t, i) + (i.quantity > 1 ? ` ×${i.quantity}` : "")).join(", ");
}

/** True when a design value is the tailor's own (typed or drawn), not one of the template's pictures. */
export function isOwnDesign(garment: string, option: string, value: string | undefined): boolean {
  if (value === undefined) return false;
  const values = garmentByKey(garment)?.design.find((o) => o.key === option)?.values;
  return !!values && !values.includes(value);
}

/** A template value gets its translated label; the tailor's own text is shown as typed. */
export function designValueText(t: TFunction, garment: string, option: string, value: string): string {
  const known = garmentByKey(garment)?.design.find((o) => o.key === option)?.values.includes(value);
  return known ? t(`chips.${value}`) : value;
}

/**
 * Name for a drawn design, so nobody has to type one: "Meena – Front neck (own design)".
 * The customer's first name ties the sketch to the person when it is seen on its own (tag, bill, photo);
 * the option says which part it is. Cut to fit the 40-character limit, dropping the name first.
 */
export function ownDesignName(t: TFunction, optionKey: string, customerName: string | null): string {
  const option = t(`design.${optionKey}`);
  const first = (customerName ?? "").trim().split(/\s+/)[0] ?? "";
  const full = first ? t("orders.ownAutoName", { customer: first, option }) : t("orders.ownAutoNameShort", { option });
  if (full.length <= MAX_CUSTOM_TEXT) return full;
  const short = t("orders.ownAutoNameShort", { option });
  return short.length <= MAX_CUSTOM_TEXT ? short : short.slice(0, MAX_CUSTOM_TEXT);
}

/** Made in the app so photos can be tied to a garment before the order is saved. */
export function newId(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  // Old browsers: a version-4 UUID by hand (the server checks the format of new order ids).
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
