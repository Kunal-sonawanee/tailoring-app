// Marathi/Hindi keyboards may type Devanagari digits (०-९). We always store and show Latin digits.
const DEVANAGARI_ZERO = 0x0966;

export function toLatinDigits(input: string): string {
  return input.replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - DEVANAGARI_ZERO));
}

export function hasDevanagariDigits(s: string): boolean {
  return /[०-९]/.test(s);
}
