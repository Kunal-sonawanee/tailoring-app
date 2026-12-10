// The bill the tailor can edit: one line per cloth (kept in step with the order), extra charges
// (fall-pico, urgent…), a discount and a note. Prices are optional: with no rate on any line the bill has
// one total for everything (`subtotal`), like before. The bill's total is the order's total.

export type BillLine = {
  id: string;
  /** The cloth this line is for; null = an extra charge the tailor added. */
  itemId: string | null;
  /** Own words for the line; null on a cloth line = the cloth's name. */
  text: string | null;
  qty: number;
  /** Price for one piece, whole rupees; null = no price on this line. */
  rate: number | null;
};

export type Bill = {
  lines: BillLine[];
  discount: number;
  note: string | null;
  /** The total when no line has a rate. */
  subtotal: number | null;
};

/** Most lines a bill can have. */
export const MAX_BILL_LINES = 30;
export const MAX_BILL_TEXT = 60;

export const linePrice = (l: BillLine) => (l.rate === null ? null : l.rate * l.qty);
export const isPriced = (b: Bill) => b.lines.some((l) => l.rate !== null);

/** Subtotal, total after discount (never below 0). */
export function billTotals(b: Bill): { subtotal: number; total: number } {
  const subtotal = isPriced(b) ? b.lines.reduce((n, l) => n + (linePrice(l) ?? 0), 0) : (b.subtotal ?? 0);
  return { subtotal, total: Math.max(0, subtotal - b.discount) };
}

type OrderLike = { items: { id: string; quantity: number }[]; totalAmount: number | null; bill: Bill | null };

/**
 * The bill as it should look now: the saved one, with lines for clothes that were removed from the order
 * dropped and lines for new clothes added. Without a saved bill: one line per cloth and the order's total.
 */
export function currentBill(o: OrderLike): Bill {
  const saved = o.bill;
  const ids = new Set(o.items.map((i) => i.id));
  const kept = (saved?.lines ?? []).filter((l) => !l.itemId || ids.has(l.itemId));
  const has = new Set(kept.map((l) => l.itemId));
  const added: BillLine[] = o.items
    .filter((i) => !has.has(i.id))
    .map((i) => ({ id: `item-${i.id}`, itemId: i.id, text: null, qty: i.quantity, rate: null }));
  // Cloth lines first, in the order's order; extra charges after.
  const itemLines = [...kept.filter((l) => l.itemId), ...added].sort(
    (a, b) => o.items.findIndex((i) => i.id === a.itemId) - o.items.findIndex((i) => i.id === b.itemId),
  );
  return {
    lines: [...itemLines, ...kept.filter((l) => !l.itemId)],
    discount: saved?.discount ?? 0,
    note: saved?.note ?? null,
    subtotal: saved ? saved.subtotal : o.totalAmount,
  };
}

/**
 * The order's total was changed on the order form: the bill keeps its words but drops its prices and
 * discount, so the bill and the order never disagree.
 */
export function billForNewTotal(b: Bill, total: number | null): Bill {
  return { ...b, lines: b.lines.map((l) => ({ ...l, rate: null })), discount: 0, subtotal: total };
}
