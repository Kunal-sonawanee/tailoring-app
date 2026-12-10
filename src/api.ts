import type { ApiError, Me } from "../shared/schemas";

/** Thrown for any non-2xx answer. `body` is the API's JSON error, or a network/server stand-in. */
export class ApiFail extends Error {
  constructor(
    public status: number,
    public body: ApiError,
  ) {
    super(body.error);
  }
}

export async function api<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      credentials: "same-origin",
      headers: body === undefined ? undefined : { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiFail(0, { error: "server_error" });
  }
  const json = await res.json().catch(() => ({ error: "server_error" }));
  if (!res.ok) throw new ApiFail(res.status, json as ApiError);
  return json as T;
}

/** Sends one compressed JPEG for an order. */
/** Uploads one JPEG to an order. `itemId` ties it to one garment of the order. */
/** `designKey`: a drawn own design for that option of the cloth (replaces an earlier one). */
export async function uploadPhoto(orderId: string, kind: string, jpeg: Blob, itemId?: string | null, designKey?: string | null) {
  let res: Response;
  try {
    const q = new URLSearchParams({ kind, ...(itemId ? { item: itemId } : {}), ...(designKey ? { design: designKey } : {}) });
    res = await fetch(`/api/orders/${orderId}/photos?${q}`, {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "image/jpeg" },
      body: jpeg,
    });
  } catch {
    throw new ApiFail(0, { error: "server_error" });
  }
  const json = await res.json().catch(() => ({ error: "server_error" }));
  if (!res.ok) throw new ApiFail(res.status, json as ApiError);
  return json as { id: string; kind: string };
}

/** Replaces the shop's logo. Returns the shop as /me shows it. */
export async function uploadLogo(jpeg: Blob): Promise<Me["shop"]> {
  let res: Response;
  try {
    res = await fetch("/api/shop/logo", {
      method: "PUT",
      credentials: "same-origin",
      headers: { "content-type": "image/jpeg" },
      body: jpeg,
    });
  } catch {
    throw new ApiFail(0, { error: "server_error" });
  }
  const json = await res.json().catch(() => ({ error: "server_error" }));
  if (!res.ok) throw new ApiFail(res.status, json as ApiError);
  return json as Me["shop"];
}

const KNOWN = ["phone_taken", "shop_locked", "too_many_photos", "photo_too_big", "not_found", "bad_item", "edited_elsewhere", "too_big", "forbidden"];

/**
 * Turns an API failure into an i18n key + values for the error line under a form.
 * `override` swaps a key for one screen, e.g. { phone_taken: "error.customer_phone_taken" }.
 */
export function errorText(e: unknown, override: Record<string, string> = {}): [string, Record<string, number>?] {
  if (!(e instanceof ApiFail)) return ["error.server"];
  const b = e.body;
  if (e.status === 0) return ["error.network"];
  if (override[b.error]) return [override[b.error]];
  if (b.error === "wrong_pin") return ["error.wrong_pin", { n: b.remaining }];
  if (b.error === "locked") return ["error.locked", { min: Math.ceil(b.retryAfterSec / 60) }];
  if (KNOWN.includes(b.error)) return [`error.${b.error}`];
  return ["error.server"];
}
