import { describe, expect, it } from "vitest";
import i18next from "i18next";
import en from "../src/locales/en.json";
import mr from "../src/locales/mr.json";
import { billAmounts, billView, invoiceText } from "../src/invoice";
import { isOwnDesign } from "../src/garmentText";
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

describe("bill as PDF", () => {
  it("wraps a JPEG in a valid one-page PDF", async () => {
    const { jpegToPdf } = await import("../src/pdf");
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 0xff, 0xd9]);
    const pdf = jpegToPdf(jpeg, 1080, 1620);
    const text = new TextDecoder("latin1").decode(pdf);
    expect(text.startsWith("%PDF-1.4")).toBe(true);
    expect(text.trimEnd().endsWith("%%EOF")).toBe(true);
    expect(text).toContain("/MediaBox [0 0 595.28 892.92]"); // A4 width, picture's shape
    expect(text).toContain(`/Width 1080 /Height 1620`);
    // Every xref offset points at its object.
    const xref = Number(text.match(/startxref\n(\d+)/)![1]);
    expect(text.slice(xref, xref + 4)).toBe("xref");
    const offsets = [...text.slice(xref).matchAll(/(\d{10}) 00000 n/g)].map((m) => Number(m[1]));
    offsets.forEach((at, i) => expect(text.slice(at, at + 7)).toBe(`${i + 1} 0 obj`));
  });
});

describe("own design name", () => {
  it("names a drawn design after the customer and the option, within 40 letters", async () => {
    const { ownDesignName } = await import("../src/garmentText");
    const t = await tFor("en");
    expect(ownDesignName(t, "front_neck", "Meena Patil")).toBe(`Meena – ${t("design.front_neck")} (own)`);
    expect(ownDesignName(t, "sleeve", null)).toBe(`${t("design.sleeve")} (own design)`);
    const long = ownDesignName(t, "back_neck", "Venkatalakshminarayanaswamy Iyer");
    expect(long.length).toBeLessThanOrEqual(40);
    const tm = await tFor("mr");
    expect(ownDesignName(tm, "front_neck", "मीना पाटील")).toContain("मीना");
  });

  it("an edited bill shows prices, extra charges, discount and note", async () => {
    const t = await tFor("en");
    const edited = {
      ...order,
      totalAmount: 2000,
      bill: {
        lines: [
          { id: "item-a", itemId: "a", text: null, qty: 1, rate: 800 },
          { id: "item-b", itemId: "b", text: "Kids frock", qty: 2, rate: 600 },
          { id: "x-1", itemId: null, text: "Fall-pico", qty: 1, rate: 150 },
        ],
        discount: 150,
        note: "Trial on Monday",
        subtotal: null,
      },
    } as unknown as OrderDetail;
    const v = billView(t, edited);
    expect(v.priced).toBe(true);
    expect(v.rows.map((r) => [r.no, r.text, r.amount])).toEqual([
      ["1001A", "Blouse", 800],
      ["1001B", "Kids frock", 1200],
      [null, "Fall-pico", 150],
    ]);
    expect(v).toMatchObject({ subtotal: 2150, discount: 150, total: 2000, balance: 1000, note: "Trial on Monday" });
    const text = invoiceText(t, edited, shop, "2026-12-09");
    expect(text).toContain("Fall-pico");
    expect(text).toContain("₹2,150");
    expect(text).toContain("Trial on Monday");
  });

  it("knows the tailor's own design from a template one", () => {
    expect(isOwnDesign("blouse", "front_neck", "round")).toBe(false);
    expect(isOwnDesign("blouse", "front_neck", "Meena's leaf neck")).toBe(true);
    expect(isOwnDesign("blouse", "front_neck", undefined)).toBe(false);
  });
});
