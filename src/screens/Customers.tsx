import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { CustomerListItem } from "../../shared/schemas";
import { formatPhone } from "../../shared/phone";
import { Page, Pending } from "../components/Page";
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
    <label className="flex h-14 items-center gap-2 rounded-xl border-2 border-gray-300 bg-white px-3 focus-within:border-brand">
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
export function CustomerList({ q, onPick }: { q: string; onPick: (c: CustomerListItem) => void }) {
  const { t } = useTranslation();
  const query = useDebounced(q.trim());
  const { data, error, reload } = useApi<CustomerListItem[]>(`/customers?q=${encodeURIComponent(query)}`);
  if (!data) return <Pending error={error} onRetry={reload} />;
  if (!data.length) return <p className="py-6 text-center text-lg text-muted">{query ? t("customers.noMatch") : t("customers.empty")}</p>;
  return (
    <ul className="flex flex-col gap-2">
      {data.map((c) => (
        <li key={c.id}>
          <button
            type="button"
            onClick={() => onPick(c)}
            className="flex min-h-14 w-full items-center justify-between gap-2 rounded-xl bg-white px-4 py-2 text-left shadow-sm active:bg-gray-50"
          >
            <span className="truncate text-lg font-medium">{c.name}</span>
            <span className="shrink-0 text-base text-muted">{formatPhone(c.phone)}</span>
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
          className="flex h-12 items-center gap-1 rounded-xl bg-brand px-4 text-lg font-semibold text-white"
        >
          <Icon name="plus" />
          {t("nav.customers")}
        </button>
      }
    >
      <SearchBox value={q} onChange={setQ} placeholder={t("customers.search")} />
      <CustomerList q={q} onPick={(c) => navigate(`/customers/${c.id}`)} />
    </Page>
  );
}
