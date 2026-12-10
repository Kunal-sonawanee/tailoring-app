// The app's own "Are you sure?" pop-up (instead of the browser's grey box, which can't be translated
// or styled and looks like an error on Android). Call `ask({...})` anywhere; it resolves true on Yes.
// <ConfirmHost /> is mounted once in App.
import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Icon, type IconName } from "./icons";

export type ConfirmOptions = {
  title: string;
  /** Extra lines: what will happen, and any warning (e.g. "Advance ₹500 was taken"). */
  body?: ReactNode;
  /** Text of the main button. Defaults to "Yes". */
  ok?: string;
  /** Text of the other button. Defaults to "No". */
  cancel?: string;
  /** Red main button for anything that removes or cancels. */
  danger?: boolean;
  icon?: IconName;
};

type Pending = ConfirmOptions & { resolve: (ok: boolean) => void };

let current: Pending | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

/** Shows the pop-up; resolves true when the tailor taps the main button. */
export function ask(opts: ConfirmOptions): Promise<boolean> {
  current?.resolve(false); // only one at a time
  return new Promise((resolve) => {
    current = { ...opts, resolve };
    emit();
  });
}

function close(ok: boolean) {
  const c = current;
  current = null;
  emit();
  c?.resolve(ok);
}

export function ConfirmHost() {
  const { t } = useTranslation();
  const c = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
  );
  const [shown, setShown] = useState(false);

  // Back key / Esc = No.
  useEffect(() => {
    if (!c) return setShown(false);
    requestAnimationFrame(() => setShown(true));
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [c]);

  if (!c) return null;
  const icon = c.icon ?? (c.danger ? "alert" : "check");
  return (
    <div
      className={`fixed inset-0 z-[60] flex items-end justify-center bg-ink/50 backdrop-blur-sm transition-opacity md:items-center md:p-6 ${shown ? "opacity-100" : "opacity-0"}`}
      onClick={() => close(false)}
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="confirm-title"
    >
      <section
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-md rounded-t-3xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl transition-transform md:rounded-3xl ${
          shown ? "translate-y-0" : "translate-y-8"
        }`}
      >
        <div className="flex items-start gap-3">
          <span
            className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full ${
              c.danger ? "bg-red-50 text-red-700" : "bg-brand-soft text-brand"
            }`}
          >
            <Icon name={icon} />
          </span>
          <div className="min-w-0 flex-1 pt-2">
            <h2 id="confirm-title" className="text-xl font-semibold leading-snug">
              {c.title}
            </h2>
            {c.body && <div className="mt-2 text-lg text-muted">{c.body}</div>}
          </div>
        </div>
        <div className="mt-5 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => close(false)}
            className="h-14 rounded-xl border-2 border-gray-200 bg-white text-lg font-semibold hover:bg-gray-50"
          >
            {c.cancel ?? t("common.no")}
          </button>
          <button
            type="button"
            autoFocus
            onClick={() => close(true)}
            className={`h-14 rounded-xl text-lg font-semibold text-white shadow-lift ${
              c.danger ? "bg-red-600 hover:bg-red-700" : "bg-brand hover:bg-brand-dark"
            }`}
          >
            {c.ok ?? t("common.yes")}
          </button>
        </div>
      </section>
    </div>
  );
}
