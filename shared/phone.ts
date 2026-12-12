/** Turns Devanagari digits (०-९) into 0-9, so a Marathi keyboard still works. */
export function toLatinDigits(s: string): string {
  return s.replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x0966));
}

/**
 * Normalises an Indian mobile number to its 10 digits.
 * Accepts "98220 12345", "+91 98220-12345", "098220 12345", "919822012345".
 * Returns null unless it is a 10-digit mobile starting with 6–9.
 */
export function normalizePhone(raw: string): string | null {
  let d = toLatinDigits(raw).replace(/\D/g, "");
  if (d.length === 12 && d.startsWith("91")) d = d.slice(2);
  else if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
  return /^[6-9]\d{9}$/.test(d) ? d : null;
}

/** "9822012345" → "98220 12345". No number ("") → "". */
export function formatPhone(phone: string): string {
  return phone.length === 10 ? `${phone.slice(0, 5)} ${phone.slice(5)}` : phone;
}
