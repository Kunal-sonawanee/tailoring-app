import { env } from "cloudflare:workers";
import { ulid } from "ulidx";
import { app } from "../worker/index";
import { hashPin, newSalt } from "../worker/auth/pinHash";

const FIELDS = JSON.stringify([
  { key: "length", label_mr: "लांबी", label_hi: "लंबाई", label_en: "Length" },
  { key: "chest", label_mr: "छाती", label_hi: "छाती", label_en: "Chest" },
]);

/** Two shops (A and B), each with an owner (PIN 1111) and a staff user (PIN 2222). Idempotent. */
export async function seedShops() {
  const now = Date.now();
  const stmts: D1PreparedStatement[] = [];
  for (const s of ["a", "b"]) {
    const shopId = `shop_${s}`;
    stmts.push(
      env.DB.prepare(
        "INSERT OR IGNORE INTO shops (id, name, name_mr, default_lang, settings_json, created_at) VALUES (?, ?, ?, 'mr', '{}', ?)",
      ).bind(shopId, `Shop ${s.toUpperCase()}`, `दुकान ${s}`, now),
      env.DB.prepare(
        "INSERT OR IGNORE INTO garment_types (id, shop_id, key, label_mr, label_hi, label_en, fields_json, sort_order, active, updated_at) VALUES (?, ?, 'blouse', 'ब्लाउज', 'ब्लाउज', 'Blouse', ?, 1, 1, ?)",
      ).bind(`gt_blouse_${s}`, shopId, FIELDS, now),
    );
    for (const [role, pin] of [["owner", "1111"], ["staff", "2222"]] as const) {
      const salt = newSalt();
      stmts.push(
        env.DB.prepare(
          "INSERT OR IGNORE INTO users (id, shop_id, name, role, pin_hash, pin_salt, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        ).bind(`usr_${role}_${s}`, shopId, `${role} ${s}`, role, await hashPin(pin, salt), salt, now, now),
      );
    }
  }
  await env.DB.batch(stmts);
}

export type Shop = "a" | "b";

export function envFor(shop: Shop) {
  return { ...env, SHOP_ID: `shop_${shop}` };
}

export async function api(
  shop: Shop,
  method: string,
  path: string,
  opts: { body?: unknown; cookie?: string; ip?: string } = {},
) {
  const headers: Record<string, string> = {};
  if (opts.body !== undefined) headers["content-type"] = "application/json";
  if (opts.cookie) headers.cookie = opts.cookie;
  if (opts.ip) headers["cf-connecting-ip"] = opts.ip;
  return app.request(
    `http://localhost/api${path}`,
    { method, headers, body: opts.body === undefined ? undefined : JSON.stringify(opts.body) },
    envFor(shop),
  );
}

export async function login(shop: Shop, role: "owner" | "staff" = "owner"): Promise<string> {
  const res = await api(shop, "POST", "/auth/login", {
    body: { userId: `usr_${role}_${shop}`, pin: role === "owner" ? "1111" : "2222" },
  });
  if (res.status !== 200) throw new Error(`login failed: ${res.status}`);
  const setCookie = res.headers.get("set-cookie") ?? "";
  return setCookie.split(";")[0];
}

export function newCustomer(overrides: Partial<{ customerNo: number; name: string; phone: string | null; area: string }> = {}) {
  return {
    id: ulid(),
    body: { customerNo: 1, name: "Test Customer", phone: null, area: "", notes: "", ...overrides },
  };
}
