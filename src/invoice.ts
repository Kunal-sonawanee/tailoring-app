// The bill for one order: the numbers, and the same bill as WhatsApp text.
// Prices are kept per order, not per garment, so the bill lists garments with quantities and one total.
import type { TFunction } from "i18next";
import type { Me, OrderDetail } from "../shared/schemas";
import { formatDate } from "../shared/dates";
import { formatMoney } from "../shared/money";
import { formatPhone } from "../shared/phone";
import { itemNo } from "../shared/orders";
import { garmentName } from "./garmentText";

export type BillShop = Pick<Me["shop"], "name" | "address" | "phone">;

export function billAmounts(o: Pick<OrderDetail, "totalAmount" | "advanceAmount">) {
  const total = o.totalAmount ?? 0;
  const advance = o.advanceAmount ?? 0;
  return { total, advance, balance: Math.max(0, total - advance), paid: total > 0 && advance >= total };
}

/** WhatsApp bill. `*text*` shows bold in WhatsApp. `date` is the bill date (YYYY-MM-DD, IST). */
export function invoiceText(t: TFunction, o: OrderDetail, shop: BillShop, date: string): string {
  const { total, advance, balance, paid } = billAmounts(o);
  const lines = [
    `*${shop.name}*`,
    ...(shop.address ? [shop.address] : []),
    `${t("invoice.phone")}: ${formatPhone(shop.phone)}`,
    "",
    `*${t("invoice.title")} #${o.orderNo}*  ·  ${formatDate(date)}`,
    `${t("invoice.customer")}: ${o.customer.name}`,
    "",
    ...o.items.map((i) => `• ${itemNo(o.orderNo, i.letter)}  ${garmentName(t, i)} × ${i.quantity}`),
    "",
    `${t("invoice.total")}: ${formatMoney(total)}`,
    `${t("invoice.advance")}: ${formatMoney(advance)}`,
    paid ? `*${t("invoice.paid")}*` : `*${t("orders.balance")}: ${formatMoney(balance)}*`,
    "",
    t("invoice.thanks"),
  ];
  return lines.join("\n");
}
