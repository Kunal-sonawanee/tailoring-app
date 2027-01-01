import { describe, expect, it } from "vitest";
import { addDays, daysBetween, formatDate, isValidDate, todayIST } from "../shared/dates";
import { formatPhone, normalizePhone } from "../shared/phone";
import { formatMoney } from "../shared/money";
import { ALL_FIELDS, fieldLabel, GARMENTS, garmentByKey, missingRequired, parseMeasure } from "../shared/garments";
import mr from "../src/locales/mr.json";

describe("dates (Asia/Kolkata)", () => {
  it("rolls over to the next day at 00:00 IST, i.e. 18:30 UTC", () => {
    expect(todayIST(new Date("2026-12-10T18:29:59Z"))).toBe("2026-12-10");
    expect(todayIST(new Date("2026-12-10T18:30:00Z"))).toBe("2026-12-11");
  });
  it("adds days and counts days across month and year ends", () => {
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
    expect(daysBetween("2026-12-30", "2027-01-02")).toBe(3);
    expect(daysBetween("2026-12-10", "2026-12-07")).toBe(-3);
  });
  it("shows dd/mm/yyyy", () => {
    expect(formatDate("2026-12-07")).toBe("07/12/2026");
    expect(formatDate("2026-12-06T19:00:00.000Z")).toBe("07/12/2026");
  });
  it("validates dates", () => {
    expect(isValidDate("2026-02-28")).toBe(true);
    expect(isValidDate("2026-02-30")).toBe(false);
    expect(isValidDate("07/12/2026")).toBe(false);
  });
});

describe("phone", () => {
  it("normalises Indian mobiles to 10 digits", () => {
    expect(normalizePhone("98220 12345")).toBe("9822012345");
    expect(normalizePhone("+91 98220-12345")).toBe("9822012345");
    expect(normalizePhone("098220 12345")).toBe("9822012345");
    expect(normalizePhone("९८२२०१२३४५")).toBe("9822012345");
  });
  it("rejects anything else", () => {
    expect(normalizePhone("12345")).toBeNull();
    expect(normalizePhone("5822012345")).toBeNull();
  });
  it("formats for display", () => {
    expect(formatPhone("9822012345")).toBe("98220 12345");
  });
});

describe("money", () => {
  it("uses ₹ with Indian grouping and 0-9 digits", () => {
    expect(formatMoney(1250)).toBe("₹1,250");
    expect(formatMoney(125000)).toBe("₹1,25,000");
  });
});


describe("parseMeasure", () => {
  it("reads what tailors write", () => {
    expect(parseMeasure("14")).toBe(14);
    expect(parseMeasure("14.5")).toBe(14.5);
    expect(parseMeasure("14,5")).toBe(14.5);
    expect(parseMeasure("14½")).toBe(14.5);
    expect(parseMeasure("14 1/2")).toBe(14.5);
    expect(parseMeasure("14 3/4")).toBe(14.75);
    expect(parseMeasure("¼")).toBe(0.25);
    expect(parseMeasure("१४.२५")).toBe(14.25);
  });
  it("rounds to 0.25 and rejects junk", () => {
    expect(parseMeasure("14.3")).toBe(14.25);
    expect(parseMeasure("14.4")).toBe(14.5);
    expect(parseMeasure("")).toBeNull();
    expect(parseMeasure("abc")).toBeNull();
    expect(parseMeasure("14..5")).toBeNull();
  });
});

describe("garment templates", () => {
  it("ladies' and custom clothes take upper + lower chest; a shirt keeps one chest", () => {
    for (const k of ["blouse", "kurti", "custom"]) {
      const { fields } = garmentByKey(k)!;
      expect(fields.indexOf("chest"), k).toBe(fields.indexOf("upper_chest") + 1);
      expect(fieldLabel("chest", fields)).toBe("fields.lower_chest");
    }
    const shirt = garmentByKey("shirt")!.fields;
    expect(shirt).not.toContain("upper_chest");
    expect(fieldLabel("chest", shirt)).toBe("fields.chest");
    expect((mr.fields as Record<string, string>).lower_chest).toBeTruthy();
    // Upper chest is optional, so orders from before the split can still be edited and saved.
    expect(missingRequired("blouse", ["length", "shoulder", "chest", "waist"]).fields).toEqual([]);
  });
  it("ladies' and custom clothes take the back, right under the neck, and it's optional", () => {
    for (const k of ["blouse", "kurti", "custom"]) {
      const { fields, required } = garmentByKey(k)!;
      expect(fields.indexOf("back"), k).toBe(fields.indexOf(k === "kurti" ? "front_neck" : "back_neck") + 1);
      expect(required).not.toContain("back");
    }
    expect((mr.fields as Record<string, string>).back).toBe("मागची पाठ");
  });
  it("has 5 garments plus a named Custom one that shows every field", () => {
    expect(GARMENTS.map((g) => g.key)).toEqual(["blouse", "kurti", "salwar", "pant", "shirt", "custom"]);
    expect(GARMENTS.find((g) => g.key === "custom")!.fields).toEqual(ALL_FIELDS);
  });
  it("every garment, field, design option and chip has a Marathi label", () => {
    const dict = mr as unknown as Record<string, Record<string, string>>;
    for (const g of GARMENTS) {
      expect(dict.garments[g.key], g.key).toBeTruthy();
      for (const f of g.fields) expect(dict.fields[f], f).toBeTruthy();
      for (const o of g.design) {
        expect(dict.design[o.key], o.key).toBeTruthy();
        for (const v of o.values) expect(dict.chips[v], v).toBeTruthy();
      }
    }
  });
});
