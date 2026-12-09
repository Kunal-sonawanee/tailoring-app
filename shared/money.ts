// Whole rupees, always 0-9 digits with Indian grouping: ₹1,250 · ₹1,25,000
const fmt = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0, numberingSystem: "latn" });

export function formatMoney(rupees: number): string {
  return `₹${fmt.format(rupees)}`;
}
