// Tells the server when the app crashes on this phone, so the admin dashboard shows it (worker/routes/clientErrors.ts).
// Sends only the screen (ids taken out) and the error's name: never messages, names or numbers.
// Not logged in → the server answers 401 and nothing is kept. A few reports per page load at most.

import { errorName, screenOf } from "../shared/errorReport";

const MAX_PER_LOAD = 5;
let sent = 0;
const seen = new Set<string>();

function report(e: unknown) {
  const body = { route: screenOf(window.location.hash), name: errorName(e) };
  const key = `${body.route} ${body.name}`;
  if (sent >= MAX_PER_LOAD || seen.has(key)) return;
  sent++;
  seen.add(key);
  void fetch("/api/client-error", {
    method: "POST",
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    keepalive: true,
  }).catch(() => {});
}

export function startErrorReports() {
  window.addEventListener("error", (ev) => report(ev.error ?? { name: "ScriptError" }));
  window.addEventListener("unhandledrejection", (ev) => report(ev.reason ?? { name: "UnhandledRejection" }));
}
