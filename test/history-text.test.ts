import { describe, expect, it } from "vitest";
import i18next from "i18next";
import en from "../src/locales/en.json";
import mr from "../src/locales/mr.json";
import { actionTitle, changeText, whenText } from "../src/auditText";
import type { AuditAction, AuditChange } from "../shared/audit";

async function tFor(lng: "en" | "mr") {
  const i = i18next.createInstance();
  await i.init({ lng, resources: { en: { translation: en }, mr: { translation: mr } }, interpolation: { escapeValue: false } });
  return i.t;
}

const A = { letter: "A", garment: "blouse", name: null };
const every: AuditChange[] = [
  { k: "notes", from: null, to: "Lining" },
  { k: "due", from: "2026-12-20", to: "2026-12-22" },
  { k: "total", from: 1500, to: 1200 },
  { k: "advance", from: null, to: 500 },
  { k: "discount", from: 0, to: 100 },
  { k: "status", from: "received", to: "stitching" },
  { k: "added", item: A },
  { k: "removed", item: { letter: "B", garment: "custom", name: "Frock" } },
  { k: "garment", item: { ...A, garment: "kurti" }, from: A },
  { k: "qty", item: A, from: 1, to: 2 },
  { k: "measure", item: A, field: "length", from: 14, to: 14.5 },
  { k: "measure", item: null, garment: "custom:frock", field: "chest", from: null, to: 34 },
  { k: "design", item: A, option: "front_neck", from: "round", to: "Meena leaf neck" },
  { k: "staff", item: A, from: null, to: "Ramesh" },
  { k: "photo", item: A, kind: "fabric" },
  { k: "whatsapp", stage: "ready" },
  { k: "name", from: "Meena", to: "Meena Patil" },
  { k: "phone", from: "9822011111", to: "9822022222" },
];
const actions: AuditAction[] = ["created", "edited", "status", "bill", "photo_added", "photo_deleted", "whatsapp", "measurements"];

describe("history in words", () => {
  it("reads well in English", async () => {
    const t = await tFor("en");
    expect(every.map((c) => changeText(t, c))).toEqual([
      "Notes: — → “Lining”",
      "Due date: 20/12/2026 → 22/12/2026",
      "Total: ₹1,500 → ₹1,200",
      "Advance: — → ₹500",
      "Discount: ₹0 → ₹100",
      "Received → Stitching",
      "Cloth added: A · Blouse",
      "Cloth removed: B · Frock",
      "A: Blouse → Kurti",
      "A · Blouse: quantity 1 → 2",
      "A · Blouse: Length 14 → 14.5",
      "Frock: Bust / Chest — → 34",
      "A · Blouse: Front neck Round → Meena leaf neck",
      "A · Blouse: Stitched by — → Ramesh",
      "A · Blouse: Fabric",
      "Message: ready for pickup",
      "Name: Meena → Meena Patil",
      "Phone: 98220 11111 → 98220 22222",
    ]);
    expect(whenText(t, "2026-12-10T11:00:00.000Z")).toBe("10/12/2026, 4:30 pm");
  });

  it("has every label in Marathi too (no raw keys)", async () => {
    const t = await tFor("mr");
    for (const c of every) expect(changeText(t, c)).not.toMatch(/history\.|fields\.|design\.|status\.|photo\./);
    for (const a of actions) for (const e of ["order", "customer"] as const) expect(actionTitle(t, a, e)).not.toMatch(/history\./);
  });
});
