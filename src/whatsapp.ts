// WhatsApp messages through prefilled wa.me links (no API, no cost). The link opens straight away,
// so the phone doesn't block it; the tap is then recorded so the order shows "sent".
import type { TFunction } from "i18next";
import type { ItemSummary } from "../shared/schemas";
import type { WaStage } from "../shared/orders";
import { formatDate } from "../shared/dates";
import { formatMoney } from "../shared/money";
import { api } from "./api";
import { itemsText } from "./garmentText";

export type WaOrder = {
  id: string;
  orderNo: number;
  customerName: string;
  customerPhone: string;
  items: ItemSummary[];
  dueDate: string;
  totalAmount: number | null;
  advanceAmount: number | null;
};

export type WaShop = { name: string; usesPayments: boolean };

/** The message in the shop's language (the app's current language). */
export function waText(t: TFunction, o: WaOrder, stage: WaStage, shop: WaShop): string {
  const vars = {
    customer: o.customerName,
    shop: shop.name,
    orderNo: o.orderNo,
    garment: itemsText(t, o.items),
    dueDate: formatDate(o.dueDate),
  };
  if (stage === "received") return t("wa.received", vars);
  const balance = o.totalAmount !== null ? o.totalAmount - (o.advanceAmount ?? 0) : 0;
  const text = t("wa.ready", vars);
  // The balance line is left out when payments are off or nothing is due.
  return shop.usesPayments && balance > 0 ? `${text} ${t("wa.balance", { balance: formatMoney(balance) })}` : text;
}

/** No number saved: WhatsApp opens its contact list so the tailor picks the customer. */
export function waUrl(phone: string, text: string): string {
  return `https://wa.me/${phone ? `91${phone}` : ""}?text=${encodeURIComponent(text)}`;
}

/** Opens WhatsApp with the message, then records the tap. Returns when it was recorded (or null). */
export async function sendWhatsApp(t: TFunction, o: WaOrder, stage: WaStage, shop: WaShop): Promise<string | null> {
  window.open(waUrl(o.customerPhone, waText(t, o, stage, shop)), "_blank", "noopener");
  try {
    return (await api<{ at: string }>("POST", `/orders/${o.id}/whatsapp`, { stage })).at;
  } catch {
    return null;
  }
}
