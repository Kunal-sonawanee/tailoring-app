import { toLatinDigits } from "./digits";

/**
 * Normalises an Indian mobile number to 91XXXXXXXXXX.
 * Accepts "98220 12345", "+91 98220-12345", "098220 12345", "919822012345".
 * Returns null if it isn't a 10-digit mobile starting with 6–9.
 */
export function normalizePhone(raw: string): string | null {
  let d = toLatinDigits(raw).replace(/\D/g, "");
  if (d.length === 12 && d.startsWith("91")) d = d.slice(2);
  else if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
  if (!/^[6-9]\d{9}$/.test(d)) return null;
  return `91${d}`;
}

/** "919822012345" → "98220 12345" */
export function formatPhone(stored: string | null | undefined): string {
  if (!stored) return "";
  const d = stored.startsWith("91") && stored.length === 12 ? stored.slice(2) : stored;
  return d.length === 10 ? `${d.slice(0, 5)} ${d.slice(5)}` : d;
}
