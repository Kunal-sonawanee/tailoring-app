import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { CustomerListItem, CustomerRow } from "../../shared/schemas";
import { formatMoney } from "../../shared/money";
import { useMe } from "../me";
import { formatPhone } from "../../shared/phone";
import { Empty, Page, Pending } from "../components/Page";
import { Icon } from "../components/icons";
import { useApi } from "../useApi";
import { navigate } from "../router";

/** Waits until typing pauses, so we don't call the API on every key. */
export function useDebounced(value: string, ms = 300) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setV(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);
  return v;
}

export function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (s: string) => void; placeholder: string }) {
  return (
    <label className="flex h-14 items-center gap-2 rounded-xl border-2 border-gray-200 bg-white px-3 shadow-card transition-colors focus-within:border-brand focus-within:ring-4 focus-within:ring-brand/10">
      <Icon name="search" className="text-muted" />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        autoComplete="off"
        className="h-full min-w-0 flex-1 bg-transparent text-xl outline-none"
      />
    </label>
  );
}

/** Search results as big tappable rows. Shared with the order form's customer picker. */
/** First letter of the name in a soft circle; the colour comes from the name, so it stays the same. */
export function Avatar({ name, size = 44 }: { name: string; size?: number }) {
  const tones = ["bg-brand-soft text-brand-dark", "bg-gold-soft text-amber-900", "bg-blue-50 text-blue-800", "bg-green-50 text-green-800", "bg-rose-50 text-rose-800"];
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.codePointAt(0)!) >>> 0;
  return (
    <span
      style={{ width: size, height: size, fontSize: size * 0.42 }}
      className={`flex shrink-0 items-center justify-center rounded-full font-bold ${tones[h % tones.length]}`}
      aria-hidden="true"
    >
      {[...name.trim()][0]?.toUpperCase()}
    </span>
  );
}

export function CustomerList({ q, onPick, wide = false }: { q: string; onPick: (c: CustomerListItem) => void; wide?: boolean }) {
  const { t } = useTranslation();
  const query = useDebounced(q.trim());
  const { me } = useMe();
  const { data, error, reload } = useApi<CustomerRow[]>(`/customers?q=${encodeURIComponent(query)}`);
  if (!data) return <Pending error={error} onRetry={reload} />;
  if (!data.length) return <Empty text={query ? t("customers.noMatch") : t("customers.empty")} icon="users" />;
  return (
    <ul className={`grid gap-2 ${wide ? "md:grid-cols-2 xl:grid-cols-3" : ""}`}>
      {data.map((c) => (
        <li key={c.id}>
          <button
            type="button"
            onClick={() => onPick(c)}
            className="flex min-h-16 w-full items-center gap-3 rounded-card border border-gray-200/70 bg-white px-3 py-2 text-left shadow-card transition-shadow hover:shadow-md active:bg-gray-50"
          >
            <Avatar name={c.name} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-lg font-semibold">{c.name}</span>
              <span className="block text-base text-muted">{formatPhone(c.phone)}</span>
            </span>
            {/* Low-key numbers: how many orders, and how much business this customer has given. */}
            {c.orderCount > 0 && (
              <span className="shrink-0 text-right text-sm leading-tight text-muted">
                <span className="block">{t("customers.ordersN", { count: c.orderCount })}</span>
                {me.shop.usesPayments && c.business > 0 && <span className="block font-semibold text-ink">{formatMoney(c.business)}</span>}
              </span>
            )}
            <Icon name="forward" size={20} className="text-gray-400" />
          </button>
        </li>
      ))}
    </ul>
  );
}

export function Customers() {
  const { t } = useTranslation();
  const [q, setQ] = useState("");
  return (
    <Page
      title={t("customers.title")}
      action={
        <button
          onClick={() => navigate("/customers/new")}
          className="flex h-12 items-center gap-1 rounded-xl bg-brand px-4 text-lg font-semibold text-white shadow-lift hover:bg-brand-dark"
        >
          <Icon name="plus" />
          {t("nav.customers")}
        </button>
      }
    >
      <div className="md:max-w-xl">
        <SearchBox value={q} onChange={setQ} placeholder={t("customers.search")} />
      </div>
      <CustomerList q={q} wide onPick={(c) => navigate(`/customers/${c.id}`)} />
    </Page>
  );
}
