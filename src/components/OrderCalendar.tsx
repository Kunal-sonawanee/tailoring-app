// Orders by due date: a month calendar. Each day shows how many orders are due; red = late (past day,
// still not ready), green ✓ = all ready or delivered. Tap a day to see its orders below.
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { OrderListItem } from "../../shared/schemas";
import { addDays, daysBetween, formatDate, todayIST } from "../../shared/dates";
import { useApi } from "../useApi";
import { Icon } from "./icons";
import { Empty, Pending } from "./Page";
import { OrderRow } from "./OrderRow";
import { locale, monthOf, shiftMonth } from "./DatePicker";

type Day = { total: number; open: number };

const isOpen = (o: OrderListItem) => o.status === "received" || o.status === "stitching";

/** Orders per day; cancelled ones are listed but not counted. */
function countByDay(list: readonly OrderListItem[]): Map<string, Day> {
  const m = new Map<string, Day>();
  for (const o of list) {
    if (o.status === "cancelled") continue;
    const d = m.get(o.dueDate) ?? { total: 0, open: 0 };
    d.total++;
    if (isOpen(o)) d.open++;
    m.set(o.dueDate, d);
  }
  return m;
}

/** Badge colour for a day. Always shown with the number itself (and the legend below). */
function tone(d: Day, late: boolean) {
  if (late) return "bg-red-600 text-white";
  if (d.open === 0) return "bg-green-100 text-green-800";
  return "bg-brand-soft text-brand-dark";
}

export function OrderCalendar({ filters }: { filters: URLSearchParams }) {
  const { t, i18n } = useTranslation();
  const today = todayIST();
  const [month, setMonth] = useState(() => monthOf(today));
  const [picked, setPicked] = useState<string | null>(null);
  const dayHead = useRef<HTMLHeadingElement>(null);
  // Tapping a day scrolls to its orders, so the tap visibly does something on a small phone.
  const pick = (d: string) => {
    setPicked(d);
    requestAnimationFrame(() => dayHead.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };
  const params = new URLSearchParams(filters);
  params.set("month", month);
  const { data, error, reload } = useApi<OrderListItem[]>(`/orders?${params}`);
  const loc = locale(i18n.language);

  const byDay = countByDay(data ?? []);
  const first = `${month}-01`;
  const lead = (new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7; // Monday first
  const days = daysBetween(first, `${shiftMonth(month, 1)}-01`);
  const cells: (string | null)[] = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => addDays(first, i))];
  const title = new Intl.DateTimeFormat(loc, { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${first}T00:00:00Z`));
  // 2026-12-07 is a Monday.
  const weekdays = Array.from({ length: 7 }, (_, i) =>
    new Intl.DateTimeFormat(loc, { weekday: "narrow", timeZone: "UTC" }).format(new Date(`${addDays("2026-12-07", i)}T00:00:00Z`)),
  );
  // Shown day: the one tapped, else today (when in this month), else the first day with orders.
  const day =
    picked && monthOf(picked) === month
      ? picked
      : monthOf(today) === month
        ? today
        : ([...byDay.keys()].sort()[0] ?? null);
  const dayOrders = (data ?? []).filter((o) => o.dueDate === day);
  const go = (by: number) => {
    setMonth(shiftMonth(month, by));
    setPicked(null);
  };
  const monthTotal = [...byDay.values()].reduce((n, d) => n + d.total, 0);
  const navBtn = "flex h-12 w-12 items-center justify-center rounded-xl text-brand hover:bg-brand-soft";

  return (
    <div className="flex flex-col gap-3">
      <section className="seam flex flex-col gap-2 rounded-card border border-gray-200/70 bg-white p-3 shadow-card md:max-w-xl md:p-4">
        <div className="flex items-center justify-between">
          <button type="button" className={navBtn} onClick={() => go(-1)} aria-label={t("orders.calPrev")}>
            <Icon name="back" />
          </button>
          <span className="flex flex-col items-center leading-tight">
            <span className="text-xl font-semibold">{title}</span>
            {data && <span className="text-sm text-muted">{t("orders.calMonthN", { count: monthTotal })}</span>}
          </span>
          <button type="button" className={navBtn} onClick={() => go(1)} aria-label={t("orders.calNext")}>
            <Icon name="forward" />
          </button>
        </div>

        <div className="grid grid-cols-7 text-center text-sm font-medium text-muted" aria-hidden="true">
          {weekdays.map((w, i) => (
            <span key={i}>{w}</span>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-1">
          {cells.map((d, i) => {
            if (!d) return <span key={`x${i}`} />;
            const n = byDay.get(d);
            const on = d === day;
            const isToday = d === today;
            const late = !!n && n.open > 0 && d < today;
            return (
              <button
                key={d}
                type="button"
                aria-pressed={on}
                aria-label={`${formatDate(d)}${n ? ` · ${t("orders.calDayN", { count: n.total })}${late ? ` · ${t("orders.calLate")}` : ""}` : ""}`}
                onClick={() => pick(d)}
                className={`flex h-14 flex-col items-center justify-start gap-0.5 rounded-xl pt-1 text-lg transition-colors ${
                  on ? "bg-brand font-bold text-white shadow-lift" : `hover:bg-brand-soft ${isToday ? "font-bold text-brand ring-2 ring-brand/40" : ""}`
                } ${!on && d < today ? "text-gray-400" : ""}`}
              >
                <span className="leading-6">{Number(d.slice(8))}</span>
                {n && (
                  <span className={`min-w-6 rounded-full px-1 text-xs font-bold leading-5 ${on ? "bg-white text-brand" : tone(n, late)}`}>
                    {n.open === 0 ? "✓" : n.total}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <ul className="flex flex-wrap gap-x-4 gap-y-1 pt-1 text-sm text-muted">
          <li className="flex items-center gap-1">
            <span className="rounded-full bg-brand-soft px-1.5 text-xs font-bold leading-5 text-brand-dark">2</span>
            {t("orders.calLegendDue")}
          </li>
          <li className="flex items-center gap-1">
            <span className="rounded-full bg-red-600 px-1.5 text-xs font-bold leading-5 text-white">2</span>
            {t("orders.calLate")}
          </li>
          <li className="flex items-center gap-1">
            <span className="rounded-full bg-green-100 px-1.5 text-xs font-bold leading-5 text-green-800">✓</span>
            {t("orders.calAllReady")}
          </li>
        </ul>
      </section>

      {!data ? (
        <Pending error={error} onRetry={reload} />
      ) : !day ? (
        <Empty text={t("orders.calMonthEmpty")} />
      ) : (
          <>
            <h2 ref={dayHead} className="flex scroll-mt-24 flex-wrap items-center gap-x-2 text-xl font-semibold">
              <Icon name="calendar" />
              {new Intl.DateTimeFormat(loc, { weekday: "short", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`))} {formatDate(day)}
              {day === today && <span className="text-base font-medium text-brand">· {t("orders.dueToday")}</span>}
              <span className="ml-auto text-base font-medium text-muted">{t("orders.calDayN", { count: dayOrders.length })}</span>
            </h2>
            {dayOrders.length ? (
              <ul className="grid gap-3 lg:grid-cols-2">
                {dayOrders.map((o) => (
                  <OrderRow key={o.id} order={o} onChanged={reload} />
                ))}
              </ul>
            ) : (
              <p className="rounded-card border border-dashed border-gray-300 bg-white/60 p-4 text-center text-lg text-muted">{t("orders.calDayEmpty")}</p>
            )}
          </>
      )}
    </div>
  );
}
