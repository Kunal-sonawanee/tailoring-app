// "History" at the bottom of an order or customer: what changed, when, from what to what.
// Closed by default (rarely needed: a question from a customer, a mistake to check). Loads only when opened.
import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { AuditEvent } from "../../shared/audit";
import { useApi } from "../useApi";
import { actionTitle, changeText, whenText } from "../auditText";
import { Icon } from "./icons";
import { StitchLoader } from "./Page";

export function History({ path, entity }: { path: string; entity: "order" | "customer" }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const { data, error, reload } = useApi<AuditEvent[]>(open ? path : null);
  return (
    <section className="rounded-card border border-gray-200/70 bg-white shadow-card print:hidden">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex min-h-14 w-full items-center gap-3 px-4 text-left text-lg font-semibold"
      >
        <Icon name="clock" className="text-muted" />
        <span className="flex-1">{t("history.title")}</span>
        <Icon name="forward" className={`text-gray-400 transition-transform ${open ? "rotate-90" : ""}`} />
      </button>
      {open && (
        <div className="border-t border-dashed border-gray-200 px-4 pb-4 pt-3">
          {!data && !error && <StitchLoader />}
          {error != null && (
            <button type="button" onClick={reload} className="h-12 text-lg text-brand">
              {t("common.retry")}
            </button>
          )}
          {data && !data.length && <p className="text-base text-muted">{t("history.empty")}</p>}
          {data && data.length > 0 && (
            // A thread down the side, one stitch per change.
            <ol className="relative ml-2 border-l-2 border-dashed border-brand/25 pl-5">
              {data.map((e) => (
                <li key={e.id} className="relative pb-4 last:pb-0">
                  <span className="absolute -left-[27px] top-1.5 h-3 w-3 rounded-full border-2 border-white bg-brand ring-2 ring-brand/20" aria-hidden="true" />
                  <p className="text-sm text-muted">{whenText(t, e.at)}</p>
                  <p className="text-base font-semibold">{actionTitle(t, e.action, entity)}</p>
                  {e.changes.length > 0 && (
                    <ul className="mt-0.5 flex flex-col gap-0.5 text-base">
                      {e.changes.map((c, i) => (
                        <li key={i}>{changeText(t, c)}</li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
    </section>
  );
}
