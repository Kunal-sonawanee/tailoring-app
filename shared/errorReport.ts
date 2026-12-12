// What the app sends when it crashes on a phone (src/reportError.ts): the screen with ids taken out, and the
// error's name. Pure, so the server's tests can check it.

/** "/orders/0f3c…-uuid/edit?x=1" → "/orders/:id/edit" */
export function screenOf(hash: string): string {
  const path = hash.replace(/^#/, "").split("?")[0] || "/";
  return path
    .split("/")
    .map((p) => (/^[0-9a-f-]{8,}$/i.test(p) || /^\d+$/.test(p) ? ":id" : p.replace(/[^\w.-]/g, "_")))
    .join("/")
    .slice(0, 100);
}

export function errorName(e: unknown): string {
  const n = e instanceof Error ? e.name : typeof e === "object" && e && "name" in e ? String(e.name) : "Error";
  return n.replace(/[^\w.$ -]/g, "").slice(0, 60) || "Error";
}
