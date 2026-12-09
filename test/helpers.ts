import { env } from "cloudflare:workers";
import { app } from "../worker/index";

let phoneCounter = 0;

/** A fresh, valid 10-digit mobile number for each call, so tests don't collide. */
export function newPhone(): string {
  phoneCounter++;
  return `98${String(Date.now() % 1e4).padStart(4, "0")}${String(phoneCounter).padStart(4, "0")}`;
}

export async function api(
  method: string,
  path: string,
  opts: { body?: unknown; cookie?: string; headers?: Record<string, string> } = {},
) {
  const headers: Record<string, string> = { ...opts.headers };
  if (opts.body !== undefined) headers["content-type"] = "application/json";
  if (opts.cookie) headers.cookie = opts.cookie;
  return app.request(
    `http://localhost/api${path}`,
    { method, headers, body: opts.body === undefined ? undefined : JSON.stringify(opts.body) },
    env,
  );
}

export function cookieFrom(res: Response): string {
  return (res.headers.get("set-cookie") ?? "").split(";")[0];
}

/** Signs up a new shop (PIN 1234) and returns its session cookie and phone. */
export async function newShop(shopName = "Test Shop") {
  const phone = newPhone();
  const res = await api("POST", "/auth/signup", {
    body: { phone, pin: "1234", pin2: "1234", shopName, ownerName: "Owner" },
  });
  if (res.status !== 201) throw new Error(`signup failed: ${res.status} ${await res.text()}`);
  return { phone, cookie: cookieFrom(res) };
}

export function admin(path: string, body: unknown) {
  return api("POST", `/admin${path}`, { body, headers: { authorization: `Bearer ${env.ADMIN_SECRET}` } });
}

/** Adds a customer to the shop behind `cookie`. Returns its id and phone. */
export async function newCustomer(cookie: string, name = "Meena Patil") {
  const phone = newPhone();
  const res = await api("POST", "/customers", { cookie, body: { name, phone } });
  if (res.status !== 201) throw new Error(`customer failed: ${res.status} ${await res.text()}`);
  return { id: ((await res.json()) as { id: string }).id, phone };
}

const ITEM_KEYS = ["garment", "name", "quantity", "design", "staffId", "measurements"];

/** One garment for an order body. Defaults to a blouse with one measurement. */
export function item(extra: Record<string, unknown> = {}) {
  return { id: crypto.randomUUID(), garment: "blouse", measurements: { length: 14.5 }, ...extra };
}

/**
 * Creates an order for a customer. Garment keys in `extra` (garment, design, measurements…) go into the
 * single item; pass `items` for several garments. Returns the order JSON.
 */
export async function newOrder(cookie: string, customerId: string, extra: Record<string, unknown> = {}) {
  const itemPart = Object.fromEntries(Object.entries(extra).filter(([k]) => ITEM_KEYS.includes(k)));
  const rest = Object.fromEntries(Object.entries(extra).filter(([k]) => !ITEM_KEYS.includes(k)));
  const res = await api("POST", "/orders", {
    cookie,
    body: { customerId, items: [item(itemPart)], dueDate: "2026-12-20", ...rest },
  });
  if (res.status !== 201) throw new Error(`order failed: ${res.status} ${await res.text()}`);
  return (await res.json()) as import("../shared/schemas").OrderDetail;
}

/** A tiny but real JPEG header + filler, enough for the server's checks. */
export function fakeJpeg(size = 2000): Uint8Array {
  const b = new Uint8Array(size);
  b.set([0xff, 0xd8, 0xff, 0xe0]);
  return b;
}
