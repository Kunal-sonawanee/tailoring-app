// Small charts for the admin dashboard: plain HTML bars, no chart library. Every bar has a title (hover/long-press)
// with its numbers, and every colour is named in a legend or label next to it.
import { formatDate } from "../../shared/dates";
import { STATUSES, type Status } from "../../shared/orders";

export const STATUS_COLOR: Record<Status, string> = {
  received: "bg-sky-500",
  stitching: "bg-brand",
  ready: "bg-gold",
  delivered: "bg-green-600",
  cancelled: "bg-gray-400",
};

/** dd/mm */
const short = (d: string) => formatDate(d).slice(0, 5);

/** Columns per day: new orders (dark) on top of other changes (light); a red count above days with errors. */
export function ActivityChart({ days, daily }: { days: string[]; daily: { orders: number[]; actions: number[]; errors: number[] } }) {
  const max = Math.max(1, ...daily.actions);
  return (
    <div>
      <div className="flex h-48 items-end gap-[3px]" role="img" aria-label={days.map((d, i) => `${short(d)}: ${daily.actions[i]}`).join(", ")}>
        {days.map((d, i) => {
          const all = daily.actions[i];
          const orders = Math.min(daily.orders[i], all);
          return (
            <div key={d} className="flex h-full min-w-0 flex-1 flex-col justify-end" title={`${short(d)} · ${orders} / ${all} · ${daily.errors[i]}`}>
              {daily.errors[i] > 0 && <span className="mb-0.5 text-center text-[11px] font-bold leading-none text-red-600">{daily.errors[i]}</span>}
              <div className="flex flex-col justify-end overflow-hidden rounded-t-sm" style={{ height: `${(all / max) * 100}%` }}>
                <div className="bg-brand/30" style={{ height: `${all ? ((all - orders) / all) * 100 : 0}%` }} />
                <div className="bg-brand" style={{ height: `${all ? (orders / all) * 100 : 0}%` }} />
              </div>
              {all === 0 && <div className="h-px bg-gray-200" />}
            </div>
          );
        })}
      </div>
      <div className="mt-1.5 flex justify-between text-sm text-muted">
        <span>{short(days[0])}</span>
        <span>{short(days[Math.floor(days.length / 2)])}</span>
        <span>{short(days[days.length - 1])}</span>
      </div>
    </div>
  );
}

/** One shop's changes per day: a thin row of bars. */
export function Spark({ values, days }: { values: number[]; days: string[] }) {
  const max = Math.max(1, ...values);
  return (
    <div className="flex h-10 items-end gap-[2px]" role="img" aria-label={values.join(", ")}>
      {values.map((v, i) => (
        <div
          key={days[i]}
          title={`${short(days[i])}: ${v}`}
          className={`min-w-0 flex-1 rounded-t-[2px] ${v ? "bg-brand" : "bg-gray-200"}`}
          style={{ height: v ? `${Math.max(12, (v / max) * 100)}%` : "2px" }}
        />
      ))}
    </div>
  );
}

/** Orders by status as one bar split into coloured parts (labels sit beside it). */
export function StatusBar({ status, total }: { status: Record<Status, number>; total: number }) {
  return (
    <div className="flex h-4 overflow-hidden rounded-full bg-gray-100">
      {STATUSES.filter((k) => status[k] > 0).map((k) => (
        <div key={k} className={STATUS_COLOR[k]} style={{ width: `${(status[k] / total) * 100}%` }} title={`${k}: ${status[k]}`} />
      ))}
    </div>
  );
}

/** How much of a free-plan limit is used. Turns amber past 70%. */
export function Meter({ label, used, limit, text }: { label: string; used: number; limit: number; text: string }) {
  const pct = Math.min(100, (used / limit) * 100);
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <span className="text-base font-medium">{label}</span>
        <span className="text-sm text-muted">{text}</span>
      </div>
      <div className="h-3 overflow-hidden rounded-full bg-gray-100">
        <div className={pct > 70 ? "h-full bg-amber-500" : "h-full bg-green-600"} style={{ width: `${Math.max(pct, 0.5)}%` }} />
      </div>
    </div>
  );
}
