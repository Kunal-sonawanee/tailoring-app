import { describe, expect, it } from "vitest";
import mr from "../src/locales/mr.json";
import en from "../src/locales/en.json";

type Dict = { [k: string]: string | Dict };

function flatten(d: Dict, prefix = ""): Record<string, string> {
  return Object.entries(d).reduce<Record<string, string>>((acc, [k, v]) => {
    const key = prefix ? `${prefix}.${k}` : k;
    return typeof v === "string" ? { ...acc, [key]: v } : { ...acc, ...flatten(v, key) };
  }, {});
}

const mrFlat = flatten(mr);
const enFlat = flatten(en);

describe("translations", () => {
  it("Marathi and English have exactly the same keys", () => {
    expect(Object.keys(mrFlat).sort()).toEqual(Object.keys(enFlat).sort());
  });

  it("no empty strings", () => {
    for (const [k, v] of Object.entries({ ...mrFlat, ...enFlat })) expect(v.trim(), k).not.toBe("");
  });

  it("uses 0-9 digits only, never Devanagari digits", () => {
    for (const [k, v] of Object.entries(mrFlat)) expect(v, k).not.toMatch(/[०-९]/);
  });

  it("both languages use the same {{placeholders}}", () => {
    const vars = (s: string) => (s.match(/\{\{\w+\}\}/g) ?? []).sort();
    for (const k of Object.keys(enFlat)) expect(vars(mrFlat[k]), k).toEqual(vars(enFlat[k]));
  });
});
