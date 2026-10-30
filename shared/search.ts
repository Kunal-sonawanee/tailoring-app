import { toLatinDigits } from "./digits";

/** Lowercase, NFC, single spaces. Stored in customers.name_norm and applied to queries. */
export function normalizeName(name: string): string {
  return name.normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase();
}

export type SearchQuery = {
  text: string; // normalised text for name matching ("" = don't match names)
  digits: string; // digits only, for phone (4+) and customer number
};

export function parseSearchQuery(raw: string): SearchQuery | null {
  const q = toLatinDigits(raw).trim();
  if (q === "") return null;
  const digitsOnly = /^[\d\s+()-]+$/.test(q);
  if (digitsOnly) return { text: "", digits: q.replace(/\D/g, "") };
  return { text: normalizeName(q), digits: "" };
}

/** Escapes % _ and \ for a LIKE ... ESCAPE '\' pattern. */
export function likeEscape(s: string): string {
  return s.replace(/[\\%_]/g, (c) => `\\${c}`);
}

type Rankable = { customerNo: number; nameNorm: string; phone: string | null };

/** Lower is better: exact number → name/phone start → contains. */
export function rankMatch(c: Rankable, q: SearchQuery): number {
  if (q.digits) {
    if (String(c.customerNo) === q.digits) return 0;
    const local = c.phone?.slice(2) ?? "";
    if (local.startsWith(q.digits)) return 1;
    return 2;
  }
  if (c.nameNorm === q.text) return 0;
  if (c.nameNorm.startsWith(q.text) || c.nameNorm.includes(` ${q.text}`)) return 1;
  return 2;
}
