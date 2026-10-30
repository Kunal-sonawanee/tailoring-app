import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";
import { Search, UserPlus, Settings as SettingsIcon, Users, SearchX, X, ChevronRight } from "lucide-react";
import { useMe, useRecent, useSearch } from "../api/hooks";
import { useI18n } from "../i18n";
import { Button, Empty, ErrorBox, Loading } from "../components/ui";
import { formatPhone } from "../../shared/phone";
import type { Customer } from "../../shared/schemas";

const DEBOUNCE_MS = 200;

export function Home() {
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const me = useMe();
  const [text, setText] = useState("");
  const [q, setQ] = useState("");

  useEffect(() => {
    const id = setTimeout(() => setQ(text.trim()), DEBOUNCE_MS);
    return () => clearTimeout(id);
  }, [text]);

  const searching = q.length > 0;
  const recent = useRecent();
  const search = useSearch(q);
  const list = searching ? search : recent;

  const shopName = me.data ? (lang === "en" ? me.data.shop.name : me.data.shop.nameMr || me.data.shop.name) : "";

  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col">
      <header className="sticky top-0 z-10 border-b border-line bg-paper/95 px-4 pt-2 pb-3 backdrop-blur">
        <div className="flex min-h-12 items-center justify-between gap-2">
          <h1 className="truncate text-xl font-bold">{shopName}</h1>
          <Link
            to="/settings"
            className="inline-flex min-h-12 items-center gap-1 rounded-xl px-2 font-semibold text-accent active:bg-accent-soft"
          >
            <SettingsIcon className="size-6" aria-hidden />
            <span className="text-base">{t("settings")}</span>
          </Link>
        </div>
        <label className="relative mt-1 block">
          <span className="sr-only">{t("searchPlaceholder")}</span>
          <Search className="pointer-events-none absolute top-1/2 left-3 size-6 -translate-y-1/2 text-muted" aria-hidden />
          <input
            type="search"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={t("searchPlaceholder")}
            autoComplete="off"
            enterKeyHint="search"
            className="min-h-14 w-full rounded-2xl border-2 border-line bg-card pr-12 pl-12 text-lg outline-none placeholder:text-muted focus:border-accent"
          />
          {text && (
            <button
              type="button"
              onClick={() => setText("")}
              className="absolute top-1/2 right-1 inline-flex size-12 -translate-y-1/2 items-center justify-center rounded-xl text-muted"
              aria-label={t("cancel")}
            >
              <X className="size-6" aria-hidden />
            </button>
          )}
        </label>
      </header>

      <main className="flex-1 px-4 pt-3 pb-4">
        <h2 className="mb-2 text-sm font-semibold tracking-wide text-muted uppercase">
          {searching ? t("results") : t("recentCustomers")}
        </h2>
        {list.isPending && !list.data ? (
          <Loading />
        ) : list.isError ? (
          <ErrorBox error={list.error} onRetry={() => list.refetch()} />
        ) : list.data && list.data.length === 0 ? (
          searching ? (
            <Empty icon={SearchX}>{t("noResults")}</Empty>
          ) : (
            <Empty icon={Users}>{t("noCustomers")}</Empty>
          )
        ) : (
          <ul className="flex flex-col gap-2">
            {list.data?.map((c) => <CustomerRow key={c.id} c={c} />)}
          </ul>
        )}
      </main>

      <div className="sticky bottom-0 border-t border-line bg-paper/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur">
        <Button icon={UserPlus} big className="w-full" onClick={() => navigate("/customers/new")}>
          {t("newCustomer")}
        </Button>
      </div>
    </div>
  );
}

function CustomerRow({ c }: { c: Customer }) {
  // Phone first: on a 360px screen the area is what gets cut off, not the number.
  const sub = [formatPhone(c.phone), c.area].filter(Boolean).join(" · ");
  return (
    <li>
      <Link
        to={`/customers/${c.id}`}
        className="flex min-h-16 items-center gap-3 rounded-2xl border border-line bg-card px-3 py-2 active:bg-line"
      >
        <span className="num flex h-11 min-w-14 items-center justify-center rounded-lg bg-accent-soft px-2 text-lg font-bold text-accent">
          {c.customerNo}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-lg font-semibold">{c.name}</span>
          {sub && <span className="num block truncate text-sm text-muted">{sub}</span>}
        </span>
        <ChevronRight className="size-6 shrink-0 text-muted" aria-hidden />
      </Link>
    </li>
  );
}
