import { describe, expect, it } from "vitest";
import i18next from "i18next";
import en from "../src/locales/en.json";
import mr from "../src/locales/mr.json";
import { billAmounts, invoiceText } from "../src/invoice";
import { api, newCustomer, newOrder, newShop } from "./helpers";
import type { Me, OrderDetail } from "../shared/schemas";

async function tFor(lng: "en" | "mr") {
  const i = i18next.createInstance();
  await i.init({ lng, resources: { en: { translation: en }, mr: { translation: mr } }, interpolation: { escapeValue: false } });
  return i.t;
}

const order = {
  orderNo: 1001,
  customer: { id: "c", name: "Meena Patil", phone: "9822011111" },
  items: [
    { id: "a", letter: "A", garment: "blouse", name: null, quantity: 1 },
    { id: "b", letter: "B", garment: "custom", name: "Frock", quantity: 2 },
  ],
  totalAmount: 2450,
  advanceAmount: 1000,
} as unknown as OrderDetail;
const shop = { name: "Stitch Art", address: "CIDCO, Nashik", phone: "9822099999" };

describe("bill", () => {
  it("works out balance and paid", () => {
    expect(billAmounts({ totalAmount: 2450, advanceAmount: 1000 })).toEqual({ total: 2450, advance: 1000, balance: 1450, paid: false });
    expect(billAmounts({ totalAmount: 500, advanceAmount: 500 })).toMatchObject({ balance: 0, paid: true });
    expect(billAmounts({ totalAmount: null, advanceAmount: null })).toMatchObject({ total: 0, balance: 0, paid: false });
  });

  it("WhatsApp text lists the shop, garments and money", async () => {
    const text = invoiceText(await tFor("en"), order, shop, "2026-12-09");
    expect(text).toContain("*Stitch Art*");
    expect(text).toContain("CIDCO, Nashik");
    expect(text).toContain("98220 99999");
    expect(text).toContain("*Bill #1001*  ·  09/12/2026");
    expect(text).toContain("• 1001A  Blouse × 1");
    expect(text).toContain("• 1001B  Frock × 2");
    expect(text).toContain("Total: ₹2,450");
    expect(text).toContain("*Balance: ₹1,450*");
  });

  it("says paid in full in Marathi when nothing is due", async () => {
    const text = invoiceText(await tFor("mr"), { ...order, advanceAmount: 2450 }, { ...shop, address: null }, "2026-12-09");
    expect(text).toContain("*पूर्ण पैसे मिळाले*");
    expect(text).not.toContain("CIDCO");
  });

  it("/me gives the shop phone for the bill", async () => {
    const { cookie, phone } = await newShop();
    const me = (await (await api("GET", "/me", { cookie })).json()) as Me;
    expect(me.shop.phone).toBe(phone);
    const { id } = await newCustomer(cookie);
    expect((await newOrder(cookie, id, { totalAmount: 900 })).totalAmount).toBe(900);
  });
});
