// Home answers "what needs attention now": bell, two big buttons, range chips, six counts,
// search, and open orders with the late ones first (spec: "Dashboard").
import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { Dashboard, DashboardCards, OrderListItem } from "../../shared/schemas";
import { RANGES, type Range } from "../../shared/dates";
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

export function Home() {
  const { t } = useTranslation();
  const { me } = useMe();
  const [range, setRange] = useState<Range>("week");
  const [q, setQ] = useState("");
  const query = useDebounced(q.trim());
  const params = new URLSearchParams({ range, ...(query ? { q: query } : {}) });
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
        <div className="grid grid-cols-2 gap-3 md:max-w-xl">
          <button
            onClick={() => navigate("/orders/new")}
            className="flex h-16 items-center justify-center gap-2 rounded-2xl bg-white text-2xl font-bold text-brand shadow-lg hover:bg-brand-soft"
          >
            {t("home.newOrder")}
          </button>
          <button
            onClick={() => navigate("/customers/new")}
            className="flex h-16 items-center justify-center gap-2 rounded-2xl border-2 border-white/60 text-2xl font-bold text-white hover:bg-white/10"
          >
            {t("home.newCustomer")}
          </button>
        </div>
      </div>
    </header>
  );

  return (
    <Page title={me.shop.name} hero={hero}>
      <div className="flex gap-1 rounded-2xl bg-gray-200/60 p-1 md:max-w-md" role="radiogroup">
        {RANGES.map((r) => (
          <button
            key={r}
            role="radio"
            aria-checked={range === r}
            onClick={() => setRange(r)}
            className={`h-12 flex-1 rounded-xl text-lg transition-colors ${
              range === r ? "bg-white font-semibold text-brand shadow-card" : "text-muted hover:text-ink"
            }`}
          >
            {t(`home.range.${r}`)}
          </button>
        ))}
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
