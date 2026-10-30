import { describe, expect, it } from "vitest";
import { en } from "../src/i18n/en";
import { mr } from "../src/i18n/mr";
import { hi } from "../src/i18n/hi";
import { hasDevanagariDigits } from "../shared/digits";

const dicts = { en, mr, hi } as Record<string, Record<string, string>>;
const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe("i18n dictionaries", () => {
  for (const [lang, dict] of Object.entries(dicts)) {
    it(`${lang}: every key present and non-empty`, () => {
      for (const key of Object.keys(en)) expect(dict[key]?.trim(), `${lang}.${key}`).toBeTruthy();
    });

    it(`${lang}: never uses Devanagari digits`, () => {
      for (const [key, s] of Object.entries(dict)) expect(hasDevanagariDigits(s), `${lang}.${key}`).toBe(false);
    });

    it(`${lang}: same {placeholders} as English`, () => {
      for (const key of Object.keys(en)) expect(placeholders(dict[key]), `${lang}.${key}`).toEqual(placeholders(en[key as keyof typeof en]));
    });
  }

  it("date formatting with -u-nu-latn gives Latin digits in Marathi and Hindi", () => {
    for (const loc of ["mr-IN", "hi-IN"]) {
      const s = new Intl.DateTimeFormat(`${loc}-u-nu-latn`, { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }).format(
        Date.UTC(2026, 9, 30, 12),
      );
      expect(hasDevanagariDigits(s), s).toBe(false);
      expect(s).toMatch(/30/);
      expect(s).toMatch(/2026/);
    }
  });
});
