// Due date: a month calendar with big day buttons. Past days can't be picked. Each day shows how many
// clothes are already due then (from GET /due-load), so the tailor can spread the work.
import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { DueLoad } from "../../shared/schemas";
import { addDays, daysBetween, formatDate } from "../../shared/dates";
import { useApi } from "../useApi";
import { Icon } from "./icons";

/** Latin digits in every language (Marathi Intl would otherwise use Devanagari digits). */
export const locale = (lang: string) => `${lang === "mr" ? "mr-IN" : "en-IN"}-u-nu-latn`;

export function monthOf(date: string) {
  return date.slice(0, 7);
}
export function shiftMonth(month: string, by: number): string {
  const d = new Date(`${month}-01T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + by);
  return d.toISOString().slice(0, 7);
}

/** Busy days get a warmer badge. Colour always comes with the number itself. */
function loadTone(n: number) {
  if (n >= 8) return "bg-red-100 text-red-800";
  if (n >= 4) return "bg-amber-100 text-amber-900";
  return "bg-gray-100 text-gray-700";
}

export function DatePicker({ value, onChange, min }: { value: string; onChange: (d: string) => void; min: string }) {
  const { t, i18n } = useTranslation();
  const [month, setMonth] = useState(() => monthOf(value || min));
  const { data: load } = useApi<DueLoad>(`/due-load?month=${month}`);
  const loc = locale(i18n.language);

  const first = `${month}-01`;
  const lead = (new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7; // Monday first
  const days = daysBetween(first, `${shiftMonth(month, 1)}-01`);
  const cells: (string | null)[] = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => addDays(first, i))];
  const title = new Intl.DateTimeFormat(loc, { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${first}T00:00:00Z`));
  // 2026-12-07 is a Monday.
  const weekdays = Array.from({ length: 7 }, (_, i) =>
    new Intl.DateTimeFormat(loc, { weekday: "narrow", timeZone: "UTC" }).format(new Date(`${addDays("2026-12-07", i)}T00:00:00Z`)),
  );
  const canBack = month > monthOf(min);
  const inDays = value ? daysBetween(min, value) : null;
  const navBtn = "flex h-12 w-12 items-center justify-center rounded-xl text-brand hover:bg-brand-soft disabled:text-gray-300 disabled:hover:bg-transparent";

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <button type="button" className={navBtn} disabled={!canBack} onClick={() => setMonth(shiftMonth(month, -1))} aria-label="‹">
          <Icon name="back" />
        </button>
        <span className="text-lg font-semibold">{title}</span>
        <button type="button" className={navBtn} onClick={() => setMonth(shiftMonth(month, 1))} aria-label="›">
          <Icon name="forward" />
        </button>
      </div>

      <div className="grid grid-cols-7 text-center text-sm font-medium text-muted" aria-hidden="true">
        {weekdays.map((w, i) => (
          <span key={i}>{w}</span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1" role="grid">
        {cells.map((d, i) => {
          if (!d) return <span key={`x${i}`} />;
          const past = d < min;
          const on = d === value;
          const isToday = d === min;
          const n = load?.[d] ?? 0;
          return (
            <button
              key={d}
              type="button"
              disabled={past}
              aria-pressed={on}
              aria-label={`${formatDate(d)}${n ? ` · ${t("orders.dueLoad", { n })}` : ""}`}
              onClick={() => onChange(d)}
              className={`relative flex h-12 flex-col items-center justify-center rounded-xl text-lg transition-colors ${
                on
                  ? "bg-brand font-bold text-white shadow-lift"
                  : past
                    ? "text-gray-300"
                    : `hover:bg-brand-soft ${isToday ? "font-bold text-brand ring-2 ring-brand/40" : ""}`
              }`}
            >
              {Number(d.slice(8))}
              {n > 0 && !past && (
                <span
                  className={`absolute -right-0.5 -top-1 min-w-5 rounded-full px-1 text-xs font-bold leading-5 ${on ? "bg-white text-brand" : loadTone(n)}`}
                >
                  {n}
                </span>
              )}
            </button>
          );
        })}
      </div>
      <p className="text-sm text-muted">{t("orders.dueLoadHint")}</p>

      {value && (
        <p className="flex items-center gap-2 rounded-xl bg-brand-soft px-3 py-2 text-xl font-semibold text-brand-dark">
          <Icon name="calendar" />
          {new Intl.DateTimeFormat(loc, { weekday: "short", timeZone: "UTC" }).format(new Date(`${value}T00:00:00Z`))}{" "}
          {formatDate(value)}
          {inDays !== null && inDays >= 0 && (
            <span className="ml-auto text-base font-medium text-muted">
              {inDays === 0 ? t("orders.dueToday") : t("orders.inDays", { n: inDays })}
            </span>
          )}
        </p>
      )}
    </div>
  );
}
