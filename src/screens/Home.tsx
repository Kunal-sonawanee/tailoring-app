// Home answers "what needs attention now": bell, two big buttons, range chips, six counts,
// search, and open orders with the late ones first (spec: "Dashboard").
import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { Dashboard, DashboardCards, OrderListItem } from "../../shared/schemas";
import { RANGES, type Range } from "../../shared/dates";
import { TRIAL_BANNER_DAYS } from "../../shared/plan";
import { formatMoney } from "../../shared/money";
import { Page, Pending } from "../components/Page";
import { Icon } from "../components/icons";
import { OrderRow } from "../components/OrderRow";
import { SearchBox, useDebounced } from "./Customers";
import { useApi } from "../useApi";
import { navigate } from "../router";
import { useMe } from "../me";
import { ShopLogo } from "../components/LogoPicker";

/** Card colour always comes with its word (the label). */
const CARD_STYLE: Record<keyof DashboardCards, string> = {
  overdue: "bg-red-50 text-red-900 border-red-200",
  dueToday: "bg-orange-50 text-orange-900 border-orange-200",
  inProgress: "bg-white border-gray-200",
  ready: "bg-green-50 text-green-900 border-green-200",
  delivered: "bg-white border-gray-200",
  balance: "bg-white border-gray-200",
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

  return (
    <Page
      title={me.shop.name}
      icon={me.shop.logoUrl ? <ShopLogo shop={me.shop} size={40} /> : undefined}
      action={
        <button
          onClick={() => setBellOpen(true)}
          className="relative flex h-12 w-12 items-center justify-center rounded-xl"
          aria-label={`${t("bell.open")}: ${count}`}
        >
          <Icon name="bell" size={26} />
          {count > 0 && (
            <span className="absolute right-0.5 top-0.5 flex h-6 min-w-6 items-center justify-center rounded-full bg-red-600 px-1 text-sm font-bold text-white">
              {count > 99 ? "99+" : count}
            </span>
          )}
        </button>
      }
    >
      {showTrial && (
        <p className="rounded-lg bg-amber-100 px-4 py-3 text-lg">{t("home.trialLeft", { n: me.access.daysLeft })}</p>
      )}

      <div className="grid grid-cols-2 gap-3">
        <button
          onClick={() => navigate("/orders/new")}
          className="flex h-16 items-center justify-center gap-2 rounded-2xl bg-brand text-2xl font-bold text-white active:bg-brand-dark"
        >
          {t("home.newOrder")}
        </button>
        <button
          onClick={() => navigate("/customers/new")}
          className="flex h-16 items-center justify-center gap-2 rounded-2xl border-2 border-brand bg-white text-2xl font-bold text-brand active:bg-gray-50"
        >
          {t("home.newCustomer")}
        </button>
      </div>

      <div className="flex gap-2" role="radiogroup">
        {RANGES.map((r) => (
          <button
            key={r}
            role="radio"
            aria-checked={range === r}
            onClick={() => setRange(r)}
            className={`h-12 flex-1 rounded-full border-2 text-lg ${
              range === r ? "border-brand bg-brand text-white" : "border-gray-300 bg-white"
            }`}
          >
            {t(`home.range.${r}`)}
          </button>
        ))}
      </div>

      {data ? <Cards cards={data.cards} /> : <Pending error={error} onRetry={reload} />}

      <SearchBox value={q} onChange={setQ} placeholder={t("home.search")} />

      {data && (
        <>
          <h2 className="text-xl font-semibold">{query ? t("home.listFound") : t("home.listOpen")}</h2>
          {data.orders.length ? (
            <ul className="flex flex-col gap-2">
              {data.orders.map((o) => (
                <OrderRow key={o.id} order={o} onChanged={refresh} />
              ))}
            </ul>
          ) : (
            <p className="py-6 text-center text-lg text-muted">{t("orders.empty")}</p>
          )}
        </>
      )}

      {bellOpen && <BellSheet list={bell.data} onClose={() => setBellOpen(false)} onChanged={refresh} />}
    </Page>
  );
}

function Cards({ cards }: { cards: DashboardCards }) {
  const { t } = useTranslation();
  const keys = CARD_ORDER.filter((k) => k !== "balance" || cards.balance !== null);
  return (
    <div className="grid grid-cols-2 gap-3">
      {keys.map((k) => (
        <div key={k} className={`flex min-h-24 flex-col justify-between rounded-2xl border-2 p-3 ${CARD_STYLE[k]}`}>
          <span className="text-base font-medium leading-tight">{t(`home.cards.${k}`)}</span>
          <span className="text-3xl font-bold">{k === "balance" ? formatMoney(cards.balance ?? 0) : cards[k]}</span>
        </div>
      ))}
    </div>
  );
}

function BellSheet({ list, onClose, onChanged }: { list?: OrderListItem[]; onClose: () => void; onChanged: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="fixed inset-0 z-30 flex flex-col bg-black/40" onClick={onClose} role="dialog" aria-modal="true">
      <section
        className="mx-auto mt-0 flex max-h-[85dvh] w-full max-w-md flex-col gap-3 overflow-y-auto rounded-b-2xl bg-page p-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xl font-semibold">{t("bell.title")}</h2>
          <button onClick={onClose} className="flex h-12 w-12 items-center justify-center rounded-xl" aria-label={t("common.close")}>
            <Icon name="x" />
          </button>
        </div>
        {!list ? (
          <p className="text-lg">{t("common.loading")}</p>
        ) : list.length ? (
          <ul className="flex flex-col gap-2">
            {list.map((o) => (
              <OrderRow key={o.id} order={o} onChanged={onChanged} />
            ))}
          </ul>
        ) : (
          <p className="py-6 text-center text-lg text-muted">✓ {t("bell.empty")}</p>
        )}
      </section>
    </div>
  );
}
