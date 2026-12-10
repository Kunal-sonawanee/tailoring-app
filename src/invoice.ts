// The bill for one order: its rows and money (from the tailor's edited bill, or made from the order), and the
// same bill as WhatsApp text. Used by the bill screen, the bill picture/PDF (billImage.ts) and WhatsApp.
import type { TFunction } from "i18next";
import type { Me, OrderDetail } from "../shared/schemas";
import { billTotals, currentBill, isPriced, linePrice } from "../shared/bill";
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

/** One printed row. `no` is the cloth's number (1001A); extra charges have none. */
export type BillRow = { key: string; no: string | null; text: string; qty: number; rate: number | null; amount: number | null };

/** Everything the bill shows, worked out once. `priced`: the lines have their own prices (Rate / Amount columns). */
export function billView(t: TFunction, o: OrderDetail) {
  const bill = currentBill(o);
  const priced = isPriced(bill);
  const rows: BillRow[] = bill.lines.map((l) => {
    const item = l.itemId ? o.items.find((i) => i.id === l.itemId) : undefined;
    return {
      key: l.id,
      no: item ? itemNo(o.orderNo, item.letter) : null,
      text: l.text || (item ? garmentName(t, item) : ""),
      qty: l.qty,
      rate: l.rate,
      amount: linePrice(l),
    };
  });
  const { subtotal } = billTotals(bill);
  // The order's total is the truth (the bill's total is saved onto it).
  const money = billAmounts(o);
  return { rows, priced, subtotal, discount: bill.discount, note: bill.note, ...money };
}

/** WhatsApp bill. `*text*` shows bold in WhatsApp. `date` is the bill date (YYYY-MM-DD, IST). */
export function invoiceText(t: TFunction, o: OrderDetail, shop: BillShop, date: string): string {
  const v = billView(t, o);
  const lines = [
    `*${shop.name}*`,
    ...(shop.address ? [shop.address] : []),
    `${t("invoice.phone")}: ${formatPhone(shop.phone)}`,
    "",
    `*${t("invoice.title")} #${o.orderNo}*  ·  ${formatDate(date)}`,
    `${t("invoice.customer")}: ${o.customer.name}`,
    "",
    ...v.rows.map((r) => `• ${r.no ? `${r.no}  ` : ""}${r.text} × ${r.qty}${r.amount !== null ? `  —  ${formatMoney(r.amount)}` : ""}`),
    "",
    ...(v.discount ? [`${t("invoice.subtotal")}: ${formatMoney(v.subtotal)}`, `${t("invoice.discount")}: − ${formatMoney(v.discount)}`] : []),
    `${t("invoice.total")}: ${formatMoney(v.total)}`,
    `${t("invoice.advance")}: ${formatMoney(v.advance)}`,
    v.paid ? `*${t("invoice.paid")}*` : `*${t("orders.balance")}: ${formatMoney(v.balance)}*`,
    ...(v.note ? ["", v.note] : []),
    "",
    t("invoice.thanks"),
  ];
  return lines.join("\n");
}
