import { toLatinDigits } from "./digits";

export const MEASURE_WARN_MIN = 0;
export const MEASURE_WARN_MAX = 80;
export const MEASURE_HARD_MAX = 999;

const FRACTIONS: Record<string, number> = { "¼": 0.25, "½": 0.5, "¾": 0.75 };

export type ParsedMeasure =
  | { ok: true; value: number; warn: boolean }
  | { ok: false; empty: boolean };

/**
 * Parses what the tailor typed into inches.
 * Accepts: "14", "14.5", "14½", "14 ½", "14 1/2", "14-1/2", "1/2", ".5", "१४.५".
 */
export function parseMeasure(raw: string): ParsedMeasure {
  let s = toLatinDigits(raw).trim().replace(/,/g, ".");
  if (s === "") return { ok: false, empty: true };

  let frac = 0;
  const unicode = s.match(/[¼½¾]$/);
  if (unicode) {
    frac = FRACTIONS[unicode[0]];
    s = s.slice(0, -1).trim();
  } else {
    const slash = s.match(/(?:^|[\s-])(\d+)\/(\d+)$/);
    if (slash) {
      const den = Number(slash[2]);
      if (den === 0) return { ok: false, empty: false };
      frac = Number(slash[1]) / den;
      s = s.slice(0, slash.index).trim();
    }
  }

  let whole = 0;
  if (s !== "") {
    if (!/^\d*\.?\d*$/.test(s) || s === ".") return { ok: false, empty: false };
    whole = Number(s);
  }
  // "14.5½" makes no sense
  if (frac && !Number.isInteger(whole)) return { ok: false, empty: false };

  const value = Math.round((whole + frac) * 100) / 100;
  if (!Number.isFinite(value) || value > MEASURE_HARD_MAX) return { ok: false, empty: false };
  return { ok: true, value, warn: value <= MEASURE_WARN_MIN || value > MEASURE_WARN_MAX };
}

/** v1 shows decimals: 14.5, 14.25, 14 */
export function formatMeasure(value: number): string {
  return String(Math.round(value * 100) / 100);
}
