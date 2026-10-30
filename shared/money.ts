// Whole rupees, always Latin digits with Indian grouping: ₹1,25,000
const fmt = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0, numberingSystem: "latn" });

export function formatMoney(rupees: number): string {
  return `₹${fmt.format(rupees)}`;
}

export function formatNumber(n: number): string {
  return fmt.format(n);
}
