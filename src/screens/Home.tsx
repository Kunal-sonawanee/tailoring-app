// Home answers "what needs attention now": bell, one big "New order" button (the main job), six counts
// with a small date-range button in the corner (Today / This week / This month / own dates),
// search, and open orders with the late ones first (spec: "Dashboard").
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { MAX_RANGE_DAYS, type Dashboard, type DashboardCards, type DashboardRange, type OrderListItem } from "../../shared/schemas";
import { RANGES, addDays, daysBetween, formatDate, isValidDate, rangeIST, todayIST } from "../../shared/dates";
import { TRIAL_BANNER_DAYS } from "../../shared/plan";
import { formatMoney } from "../../shared/money";
import { Empty, Page, Pending } from "../components/Page";
import { Icon, type IconName } from "../components/icons";
import { OrderRow } from "../components/OrderRow";
import { SearchBox, useDebounced } from "./Customers";
import { useApi } from "../useApi";
import { navigate } from "../router";
import { useMe } from "../me";
import { ShopLogo } from "../components/LogoPicker";

/** Tile colour always comes with its word (the label) and an icon. */
const CARD_STYLE: Record<keyof DashboardCards, { tile: string; dot: string; icon: IconName }> = {
  overdue: { tile: "border-red-200 bg-red-50 text-red-900", dot: "bg-red-600 text-white", icon: "alert" },
  dueToday: { tile: "border-orange-200 bg-orange-50 text-orange-900", dot: "bg-orange-500 text-white", icon: "clock" },
  inProgress: { tile: "border-gray-200/70 bg-white", dot: "bg-brand-soft text-brand", icon: "scissors" },
  ready: { tile: "border-green-200 bg-green-50 text-green-900", dot: "bg-green-600 text-white", icon: "check" },
  delivered: { tile: "border-gray-200/70 bg-white", dot: "bg-gray-100 text-gray-600", icon: "bag" },
  balance: { tile: "border-gray-200/70 bg-white", dot: "bg-gold-soft text-amber-800", icon: "rupee" },
};
const CARD_ORDER: (keyof DashboardCards)[] = ["overdue", "dueToday", "inProgress", "ready", "delivered", "balance"];

/** The range the tailor last chose, kept on this phone. */
type RangePick = { range: DashboardRange; from?: string; to?: string };
const RANGE_KEY = "home.range";
function loadRange(): RangePick {
  try {
    const v = JSON.parse(localStorage.getItem(RANGE_KEY) ?? "null") as RangePick | null;
    if (v && (RANGES as readonly string[]).includes(v.range)) return { range: v.range };
    if (v?.range === "custom" && isValidDate(v.from ?? "") && isValidDate(v.to ?? "")) return v;
  } catch {
    /* ignore */
  }
  return { range: "week" };
}

export function Home() {
  const { t } = useTranslation();
  const { me } = useMe();
  const [pick, setPick] = useState<RangePick>(loadRange);
  const [rangeOpen, setRangeOpen] = useState(false);
  const [q, setQ] = useState("");
  const query = useDebounced(q.trim());
  const params = new URLSearchParams({
    range: pick.range,
    ...(pick.range === "custom" ? { from: pick.from!, to: pick.to! } : {}),
    ...(query ? { q: query } : {}),
  });
  function choose(p: RangePick) {
    setPick(p);
    setRangeOpen(false);
    localStorage.setItem(RANGE_KEY, JSON.stringify(p));
  }
  const { data, error, reload } = useApi<Dashboard>(`/dashboard?${params}`);
  const bell = useApi<OrderListItem[]>("/notifications");
  const [bellOpen, setBellOpen] = useState(false);
  const showTrial = me.shop.plan === "trial" && me.access.daysLeft !== null && me.access.daysLeft <= TRIAL_BANNER_DAYS;
  const refresh = () => {
    void reload();
    void bell.reload();
  };
  const count = bell.data?.length ?? 0;

  const hero = (
    <header className="relative overflow-hidden bg-gradient-to-br from-brand-dark via-brand to-fuchsia-700 text-white">
      <svg className="pointer-events-none absolute -right-16 -top-6 h-48 w-96 opacity-30" viewBox="0 0 400 200" aria-hidden="true">
        <path d="M10 150 C 60 60, 140 60, 190 120 S 320 190, 390 70" fill="none" stroke="var(--color-gold)" strokeWidth="6" strokeLinecap="round" strokeDasharray="2 14" />
      </svg>
      <div className="relative mx-auto flex max-w-6xl flex-col gap-4 px-4 pb-6 pt-4 md:px-6 md:pb-8 md:pt-8">
        <div className="flex items-center gap-3">
          <ShopLogo shop={me.shop} size={48} />
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-2xl font-bold tracking-tight">{me.shop.name}</h1>
            <p className="truncate text-base text-white/80">{t("home.hello", { name: me.shop.ownerName })}</p>
          </div>
          <button
            onClick={() => setBellOpen(true)}
            className="relative flex h-12 w-12 items-center justify-center rounded-full bg-white/15 hover:bg-white/25"
            aria-label={`${t("bell.open")}: ${count}`}
          >
            <Icon name="bell" size={24} />
            {count > 0 && (
              <span className="absolute -right-1 -top-1 flex h-6 min-w-6 items-center justify-center rounded-full bg-gold px-1 text-sm font-bold text-ink ring-2 ring-brand">
                {count > 99 ? "99+" : count}
              </span>
            )}
          </button>
        </div>
        {showTrial && (
          <p className="self-start rounded-full bg-gold px-4 py-1.5 text-base font-semibold text-ink">
            {t("home.trialLeft", { n: me.access.daysLeft })}
          </p>
        )}
        {/* The main job: taking an order. One big button; New customer is the small one beside it. */}
        <div className="flex gap-3 md:max-w-xl">
          <button
            onClick={() => navigate("/orders/new")}
            className="seam seam-gold flex min-h-20 flex-[3] items-center gap-3 rounded-card bg-white px-4 text-left text-brand shadow-xl hover:bg-brand-soft"
          >
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-brand text-white shadow-lift">
              <Icon name="plus" size={28} />
            </span>
            <span className="min-w-0">
              <span className="block text-2xl font-bold leading-tight">{t("home.newOrderBig")}</span>
              <span className="block text-sm text-muted">{t("home.newOrderSub")}</span>
            </span>
          </button>
          <button
            onClick={() => navigate("/customers/new")}
            className="flex min-h-20 flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl border-2 border-white/50 px-2 text-white hover:bg-white/10"
          >
            <Icon name="users" />
            <span className="text-base font-semibold leading-tight">{t("home.newCustomerShort")}</span>
          </button>
        </div>
      </div>
      {/* The edge of the header is a measuring tape. */}
      <div className="tape relative" aria-hidden="true" />
    </header>
  );

  return (
    <Page title={me.shop.name} hero={hero}>
      <div className="-mb-1 flex items-center justify-between gap-2">
        <h2 className="text-xl font-semibold tracking-tight">{t("home.summary")}</h2>
        <button
          type="button"
          onClick={() => setRangeOpen(true)}
          className="flex h-12 items-center gap-1.5 rounded-full border border-gray-200 bg-white px-3 text-base font-medium text-ink shadow-card hover:bg-brand-soft"
          aria-haspopup="dialog"
        >
          <Icon name="calendar" size={18} className="text-brand" />
          {pick.range === "custom" ? `${formatDate(pick.from!).slice(0, 5)} – ${formatDate(pick.to!).slice(0, 5)}` : t(`home.range.${pick.range}`)}
          <span aria-hidden="true" className="text-muted">▾</span>
        </button>
      </div>

      {data ? <Cards cards={data.cards} /> : <Pending error={error} onRetry={reload} />}

      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <h2 className="text-xl font-semibold tracking-tight">{query ? t("home.listFound") : t("home.listOpen")}</h2>
        <div className="md:w-96">
          <SearchBox value={q} onChange={setQ} placeholder={t("home.search")} />
        </div>
      </div>

      {data &&
        (data.orders.length ? (
          <ul className="grid gap-3 lg:grid-cols-2">
            {data.orders.map((o) => (
              <OrderRow key={o.id} order={o} onChanged={refresh} />
            ))}
          </ul>
        ) : (
          <Empty text={t("orders.empty")} />
        ))}

      {rangeOpen && <RangeSheet pick={pick} onPick={choose} onClose={() => setRangeOpen(false)} />}
      {bellOpen && <BellSheet list={bell.data} onClose={() => setBellOpen(false)} onChanged={refresh} />}
    </Page>
  );
}

function Cards({ cards }: { cards: DashboardCards }) {
  const { t } = useTranslation();
  const keys = CARD_ORDER.filter((k) => k !== "balance" || cards.balance !== null);
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
      {keys.map((k) => {
        const st = CARD_STYLE[k];
        return (
          <div key={k} className={`flex min-h-28 flex-col justify-between gap-2 rounded-card border p-3.5 shadow-card ${st.tile}`}>
            <div className="flex items-start justify-between gap-2">
              <span className="text-base font-medium leading-tight">{t(`home.cards.${k}`)}</span>
              <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${st.dot}`}>
                <Icon name={st.icon} size={18} />
              </span>
            </div>
            <span className="text-3xl font-bold tracking-tight">{k === "balance" ? formatMoney(cards.balance ?? 0) : cards[k]}</span>
          </div>
        );
      })}
    </div>
  );
}

/** Today / This week / This month, or the tailor's own two dates. */
function RangeSheet({ pick, onPick, onClose }: { pick: RangePick; onPick: (p: RangePick) => void; onClose: () => void }) {
  const { t } = useTranslation();
  const today = todayIST();
  const [from, setFrom] = useState(pick.from ?? addDays(today, -6));
  const [to, setTo] = useState(pick.to ?? today);
  const span = isValidDate(from) && isValidDate(to) ? daysBetween(from, to) : -1;
  const ok = span >= 0 && span < MAX_RANGE_DAYS;
  const row = (on: boolean) =>
    `flex min-h-14 w-full items-center justify-between gap-2 rounded-xl border-2 px-4 text-left text-lg transition-colors ${
      on ? "border-brand bg-brand-soft font-semibold text-brand-dark" : "border-gray-200 bg-white hover:bg-gray-50"
    }`;
  const dateBox = "h-14 w-full rounded-xl border-2 border-gray-200 bg-white px-3 text-lg outline-none focus:border-brand";
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-ink/40 backdrop-blur-sm md:items-center md:p-6" onClick={onClose} role="dialog" aria-modal="true" aria-label={t("home.rangeTitle")}>
      <section
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92dvh] w-full max-w-md flex-col gap-3 overflow-y-auto rounded-t-3xl bg-page p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl md:rounded-3xl"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-semibold">{t("home.rangeTitle")}</h2>
          <button onClick={onClose} className="flex h-12 w-12 items-center justify-center rounded-full hover:bg-gray-200" aria-label={t("common.close")}>
            <Icon name="x" />
          </button>
        </div>
        {RANGES.map((r) => {
          const [a, b] = rangeIST(r, today);
          return (
            <button key={r} type="button" className={row(pick.range === r)} onClick={() => onPick({ range: r })}>
              <span>
                {pick.range === r ? "✓ " : ""}
                {t(`home.range.${r}`)}
              </span>
              <span className="text-base font-normal text-muted">{a === b ? formatDate(a) : `${formatDate(a).slice(0, 5)} – ${formatDate(b).slice(0, 5)}`}</span>
            </button>
          );
        })}
        <fieldset className={`flex flex-col gap-3 rounded-xl border-2 p-4 ${pick.range === "custom" ? "border-brand bg-brand-soft/40" : "border-gray-200 bg-white"}`}>
          <legend className="px-1 text-lg font-semibold">{t("home.range.custom")}</legend>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="mb-1 block text-base text-muted">{t("home.from")}</span>
              <input type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} className={dateBox} />
            </label>
            <label className="block">
              <span className="mb-1 block text-base text-muted">{t("home.to")}</span>
              <input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} className={dateBox} />
            </label>
          </div>
          {!ok && <p className="text-base text-red-700">{t("home.rangeBad")}</p>}
          <button
            type="button"
            disabled={!ok}
            onClick={() => onPick({ range: "custom", from, to })}
            className="h-14 rounded-xl bg-brand text-lg font-semibold text-white shadow-lift disabled:opacity-50"
          >
            {t("home.apply")}
          </button>
        </fieldset>
      </section>
    </div>
  );
}

function BellSheet({ list, onClose, onChanged }: { list?: OrderListItem[]; onClose: () => void; onChanged: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="fixed inset-0 z-30 flex flex-col bg-ink/40 backdrop-blur-sm md:items-end" onClick={onClose} role="dialog" aria-modal="true">
      <section
        className="mx-auto flex max-h-[85dvh] w-full max-w-md flex-col gap-3 overflow-y-auto rounded-b-3xl bg-page p-4 shadow-2xl md:mx-0 md:h-dvh md:max-h-none md:rounded-none md:rounded-l-3xl md:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xl font-semibold">{t("bell.title")}</h2>
          <button onClick={onClose} className="flex h-12 w-12 items-center justify-center rounded-xl" aria-label={t("common.close")}>
            <Icon name="x" />
          </button>
        </div>
        {!list ? (
          <Pending error={null} onRetry={() => {}} />
        ) : list.length ? (
          <ul className="flex flex-col gap-2">
            {list.map((o) => (
              <OrderRow key={o.id} order={o} onChanged={onChanged} />
            ))}
          </ul>
        ) : (
          <Empty text={t("bell.empty")} icon="check" />
        )}
      </section>
    </div>
  );
}
