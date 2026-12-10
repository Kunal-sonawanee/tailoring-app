// The new-order form is copied to this phone after every change, so a phone call, a closed tab, a dead
// battery or a crash doesn't lose typed measurements. Opening "New order" again offers to continue.
// Photos are not kept (too big); the tailor adds them again. Cleared on save, on "Start new", on logout.
// The draft keeps the order's id: if the first Save did reach the server, saving again opens that order
// instead of making a second one.
const KEY = "kt-order-draft";
const KEEP_MS = 3 * 24 * 60 * 60 * 1000;

export type OrderDraft<Item> = {
  v: 1;
  shopId: string;
  savedAt: string;
  orderId: string;
  customerId: string | null;
  customerName: string | null;
  items: Item[];
  due: string;
  total: string;
  advance: string;
  notes: string;
  photoCount: number;
};

export function readDraft<Item>(shopId: string): OrderDraft<Item> | null {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) ?? "null") as OrderDraft<Item> | null;
    if (!d || d.v !== 1 || d.shopId !== shopId || Date.now() - Date.parse(d.savedAt) > KEEP_MS) return null;
    if (!d.customerId && !d.items.length) return null;
    return d;
  } catch {
    return null;
  }
}

export function writeDraft<Item>(d: Omit<OrderDraft<Item>, "v" | "savedAt">): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...d, v: 1, savedAt: new Date().toISOString() }));
  } catch {
    // Storage full or blocked: the form still works, only without the safety copy.
  }
}

export function clearDraft(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* nothing to do */
  }
}
