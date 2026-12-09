// Tiny hash router: URLs look like /#/customers/123. The phone's back button just works.
import { useSyncExternalStore } from "react";

function current(): string {
  return window.location.hash.replace(/^#/, "") || "/";
}

function subscribe(cb: () => void) {
  window.addEventListener("hashchange", cb);
  return () => window.removeEventListener("hashchange", cb);
}

/** The current path, e.g. "/orders/abc?new=1". */
export function useRoute(): string {
  return useSyncExternalStore(subscribe, current);
}

export function navigate(to: string, opts: { replace?: boolean } = {}) {
  if (opts.replace) window.location.replace(`#${to}`);
  else window.location.hash = to;
}

/** Back one screen, or Home if the app was opened on this screen. */
export function goBack() {
  if (window.history.length > 1) window.history.back();
  else navigate("/", { replace: true });
}

/** match("/orders/:id", "/orders/42?x=1") → { id: "42" }; null if it doesn't match. */
export function match(pattern: string, path: string): Record<string, string> | null {
  const p = pattern.split("/");
  const s = path.split("?")[0].split("/");
  if (p.length !== s.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < p.length; i++) {
    if (p[i].startsWith(":")) params[p[i].slice(1)] = decodeURIComponent(s[i]);
    else if (p[i] !== s[i]) return null;
  }
  return params;
}

export function queryParam(path: string, key: string): string | null {
  return new URLSearchParams(path.split("?")[1] ?? "").get(key);
}
