import { describe, expect, it } from "vitest";
import { formatMeasure, parseMeasure } from "../shared/measure";
import { addDays, daysBetween, istDate, isValidDate } from "../shared/dates";
import { formatPhone, normalizePhone } from "../shared/phone";
import { formatMoney } from "../shared/money";
import { normalizeName, parseSearchQuery, rankMatch, likeEscape } from "../shared/search";
import { toLatinDigits, hasDevanagariDigits } from "../shared/digits";
import { measurementShareText, waLink } from "../shared/whatsapp";

describe("parseMeasure (fractions)", () => {
  const cases: [string, number][] = [
    ["14", 14],
    ["14.5", 14.5],
    ["14½", 14.5],
    ["14 ½", 14.5],
    ["14 1/2", 14.5],
    ["14-1/2", 14.5],
    ["14.25", 14.25],
    ["14¼", 14.25],
    ["14¾", 14.75],
    ["14 3/4", 14.75],
    ["½", 0.5],
    ["1/4", 0.25],
    [".5", 0.5],
    ["14,5", 14.5],
    ["१४.५", 14.5],
    [" 32 ", 32],
  ];
  it.each(cases)("%s → %d", (input, expected) => {
    const r = parseMeasure(input);
    expect(r.ok && r.value).toBe(expected);
  });

  it("empty is not an error", () => {
    expect(parseMeasure("  ")).toEqual({ ok: false, empty: true });
  });

  it.each(["abc", "14..5", "14.5½", "1/0", "14 1/", "-3", "."])("rejects %s", (input) => {
    expect(parseMeasure(input).ok).toBe(false);
  });

  it("warns outside 0–80 but still accepts", () => {
    expect(parseMeasure("81")).toEqual({ ok: true, value: 81, warn: true });
    expect(parseMeasure("0")).toEqual({ ok: true, value: 0, warn: true });
    expect(parseMeasure("80")).toEqual({ ok: true, value: 80, warn: false });
  });

  it("formats as plain decimals", () => {
    expect(formatMeasure(14.5)).toBe("14.5");
    expect(formatMeasure(14)).toBe("14");
    expect(formatMeasure(14.25)).toBe("14.25");
  });
});

describe("IST dates", () => {
  // 2026-03-14 18:29:59 UTC = 23:59:59 IST on the 14th; one second later is the 15th in IST.
  const beforeMidnightIST = Date.UTC(2026, 2, 14, 18, 29, 59);
  const afterMidnightIST = Date.UTC(2026, 2, 14, 18, 30, 0);

  it("day changes at midnight IST, not midnight UTC", () => {
    expect(istDate(beforeMidnightIST)).toBe("2026-03-14");
    expect(istDate(afterMidnightIST)).toBe("2026-03-15");
  });

  it("00:30 IST is still the IST date even though UTC is the previous day", () => {
    const t = Date.UTC(2026, 2, 14, 19, 0, 0); // 00:30 IST on the 15th
    expect(new Date(t).toISOString().slice(0, 10)).toBe("2026-03-14");
    expect(istDate(t)).toBe("2026-03-15");
  });

  it("addDays / daysBetween across month and year ends", () => {
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(daysBetween("2026-12-30", "2027-01-02")).toBe(3);
    expect(daysBetween("2026-01-05", "2026-01-02")).toBe(-3);
  });

  it("validates dates", () => {
    expect(isValidDate("2026-02-28")).toBe(true);
    expect(isValidDate("2026-02-30")).toBe(false);
    expect(isValidDate("30-02-2026")).toBe(false);
  });
});

describe("phone", () => {
  it.each([
    ["9822012345", "919822012345"],
    ["98220 12345", "919822012345"],
    ["+91 98220-12345", "919822012345"],
    ["09822012345", "919822012345"],
    ["919822012345", "919822012345"],
    ["९८२२०१२३४५", "919822012345"],
  ])("%s → %s", (input, out) => expect(normalizePhone(input)).toBe(out));

  it.each(["12345", "5822012345", "98220123456", "0253 2345678"])("rejects %s", (input) => {
    expect(normalizePhone(input)).toBeNull();
  });

  it("formats for display", () => {
    expect(formatPhone("919822012345")).toBe("98220 12345");
    expect(formatPhone(null)).toBe("");
  });
});

describe("digits and money", () => {
  it("money uses Indian grouping and Latin digits", () => {
    expect(formatMoney(1250)).toBe("₹1,250");
    expect(formatMoney(125000)).toBe("₹1,25,000");
    expect(hasDevanagariDigits(formatMoney(98765))).toBe(false);
  });

  it("converts Devanagari digits", () => {
    expect(toLatinDigits("०१२३४५६७८९")).toBe("0123456789");
  });
});

describe("search", () => {
  it("classifies queries", () => {
    expect(parseSearchQuery("  ")).toBeNull();
    expect(parseSearchQuery("Sunita  Patil")).toEqual({ text: "sunita patil", digits: "" });
    expect(parseSearchQuery("98220 1")).toEqual({ text: "", digits: "982201" });
    expect(parseSearchQuery("१०१")).toEqual({ text: "", digits: "101" });
  });

  it("ranks exact number, then prefix, then contains", () => {
    const q = parseSearchQuery("101")!;
    expect(rankMatch({ customerNo: 101, nameNorm: "x", phone: null }, q)).toBe(0);
    const p = parseSearchQuery("9822")!;
    expect(rankMatch({ customerNo: 5, nameNorm: "x", phone: "919822012345" }, p)).toBe(1);
    expect(rankMatch({ customerNo: 5, nameNorm: "x", phone: "917798220000" }, p)).toBe(2);
    const n = parseSearchQuery("pat")!;
    expect(rankMatch({ customerNo: 1, nameNorm: "sunita patil", phone: null }, n)).toBe(1);
    expect(rankMatch({ customerNo: 1, nameNorm: "sapatkar", phone: null }, n)).toBe(2);
  });

  it("normalises Devanagari names consistently", () => {
    expect(normalizeName("  सुनीता   पाटील ")).toBe("सुनीता पाटील");
  });

  it("escapes LIKE wildcards", () => {
    expect(likeEscape("50%_a\\b")).toBe("50\\%\\_a\\\\b");
  });
});

describe("whatsapp share text", () => {
  it("lists only filled fields in garment order, with note", () => {
    const text = measurementShareText({
      shopName: "The Stitch Art",
      customerName: "सुनीता",
      customerNo: 101,
      garment: {
        id: "g",
        key: "blouse",
        labelMr: "ब्लाउज",
        labelHi: "ब्लाउज",
        labelEn: "Blouse",
        sortOrder: 1,
        fields: [
          { key: "length", label_mr: "लांबी", label_hi: "लंबाई", label_en: "Length" },
          { key: "chest", label_mr: "छाती", label_hi: "छाती", label_en: "Chest" },
          { key: "waist", label_mr: "कंबर", label_hi: "कमर", label_en: "Waist" },
        ],
      },
      measurement: { id: "m", customerId: "c", garmentTypeId: "g", values: { chest: 34.5, length: 14 }, notes: "मागे दोरी", takenAt: 0, createdBy: "u" },
      dateText: "12 Mar 2026",
      lang: "mr",
    });
    expect(text).toBe("*The Stitch Art*\nसुनीता (#101)\nब्लाउज — 12 Mar 2026\n\nलांबी: 14\nछाती: 34.5\n\nटीप: मागे दोरी");
    expect(waLink("a b")).toBe("https://wa.me/?text=a%20b");
  });
});
