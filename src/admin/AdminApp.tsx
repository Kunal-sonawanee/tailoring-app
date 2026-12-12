// Kantex's admin dashboard (/#/admin): how every shop is doing, at a glance. Unlocked with ADMIN_SECRET, which is
// kept in this tab only (sessionStorage) and sent as a Bearer header. Reads GET /api/admin/overview: counts, times
// and error names, never a shop's customers or money. Loaded lazily from App.tsx; not part of the tailor's bundle.
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import i18n from "../i18n";
import { FREE_DB_BYTES, FREE_R2_BYTES, type AdminOverview, type AdminShop } from "../../shared/admin";
import { STATUSES, type Status } from "../../shared/orders";
import { formatDate, timeIST } from "../../shared/dates";
import { formatPhone } from "../../shared/phone";
import { Card, Field, PrimaryButton } from "../components/ui";
import { ActivityChart, Meter, Spark, StatusBar, STATUS_COLOR } from "./charts";

const KEY = "kt_admin";
const REFRESH_MS = 60_000;

async function load(secret: string): Promise<AdminOverview | "denied"> {
  const res = await fetch("/api/admin/overview", { headers: { authorization: `Bearer ${secret}` } });
  if (res.status === 404) return "denied";
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as AdminOverview;
}

export default function AdminApp() {
  const { t } = useTranslation();
  const [secret, setSecret] = useState(() => sessionStorage.getItem(KEY) ?? "");
  const [data, setData] = useState<AdminOverview | null>(null);
  const [denied, setDenied] = useState(false);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    document.title = t("admin.title");
    if (i18n.language !== "en" && !sessionStorage.getItem(`${KEY}_lang`)) void i18n.changeLanguage("en");
  }, [t]);

  const refresh = useCallback(async (s: string) => {
    if (!s) return;
    setBusy(true);
    try {
      const r = await load(s);
      if (r === "denied") {
        sessionStorage.removeItem(KEY);
        setDenied(true);
        setData(null);
        setSecret("");
      } else {
        sessionStorage.setItem(KEY, s);
        setDenied(false);
        setFailed(false);
        setData(r);
      }
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    const s = sessionStorage.getItem(KEY);
    if (s) void refresh(s);
  }, [refresh]);

  // Every minute while the tab is visible.
  useEffect(() => {
    if (!data) return;
    const id = setInterval(() => {
      if (document.visibilityState === "visible") void refresh(sessionStorage.getItem(KEY) ?? "");
    }, REFRESH_MS);
    return () => clearInterval(id);
  }, [data, refresh]);

  if (!data) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-5 p-6">
        <h1 className="text-3xl font-bold tracking-tight">{t("admin.title")}</h1>
        <form
          className="flex flex-col gap-4"
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            void refresh(secret.trim());
          }}
        >
          <Field
            label={t("admin.secretLabel")}
            type="password"
            autoComplete="current-password"
            value={secret}
            onChange={(e) => setSecret(e.target.value)}
            error={denied ? t("admin.wrongSecret") : failed ? t("error.server") : null}
          />
          <PrimaryButton busy={busy}>{t("admin.open")}</PrimaryButton>
        </form>
      </main>
    );
  }

  const lock = () => {
    sessionStorage.removeItem(KEY);
    setData(null);
    setSecret("");
  };
  const toggleLang = () => {
    const next = i18n.language === "en" ? "mr" : "en";
    sessionStorage.setItem(`${KEY}_lang`, next);
    void i18n.changeLanguage(next);
  };

  return (
    <div className="min-h-dvh bg-page">
      <header className="sticky top-0 z-10 bg-brand text-white shadow-lift">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3">
          <h1 className="text-2xl font-bold tracking-tight">{t("admin.title")}</h1>
          <span className={`text-base text-white/80 ${failed ? "font-semibold text-gold" : ""}`}>
            {failed ? t("error.server") : t("admin.updated", { time: clock(data.generatedAt) })}
          </span>
          <div className="ml-auto flex gap-2">
            <HeaderButton onClick={toggleLang}>{t("admin.language")}</HeaderButton>
            <HeaderButton onClick={() => void refresh(sessionStorage.getItem(KEY) ?? "")} disabled={busy}>
              {t("admin.refresh")}
            </HeaderButton>
            <HeaderButton onClick={lock}>{t("admin.lock")}</HeaderButton>
          </div>
        </div>
      </header>

      <main className="mx-auto flex max-w-7xl flex-col gap-5 p-4 md:p-6">
        <Health data={data} t={t} />

        <div className="grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <Card title={t("admin.activity")}>
            <ActivityChart days={data.days} daily={data.daily} />
            <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-base text-muted">
              <Legend color="bg-brand">{t("admin.legendOrders")}</Legend>
              <Legend color="bg-brand/30">{t("admin.legendOther")}</Legend>
              <Legend color="bg-red-600">{t("admin.legendErrors")}</Legend>
            </div>
          </Card>
          <Card title={t("admin.usage")}>
            <div className="flex flex-col gap-4">
              <Meter label={t("admin.dbSize")} used={data.totals.dbBytes} limit={FREE_DB_BYTES} text={t("admin.ofLimit", { used: bytes(data.totals.dbBytes), limit: bytes(FREE_DB_BYTES) })} />
              <Meter label={t("admin.photoSize")} used={data.totals.photoBytes} limit={FREE_R2_BYTES} text={t("admin.ofLimit", { used: bytes(data.totals.photoBytes), limit: bytes(FREE_R2_BYTES) })} />
              <p className="text-sm text-muted">{t("admin.privacy")}</p>
            </div>
          </Card>
        </div>

        <section className="flex flex-col gap-3">
          <h2 className="text-2xl font-semibold tracking-tight">
            {t("admin.shops")} <span className="text-muted">({data.shops.length})</span>
          </h2>
          {data.shops.length === 0 ? (
            <p className="text-lg text-muted">{t("admin.noShops")}</p>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
              {[...data.shops]
                .sort((a, b) => (latest(b) ?? "").localeCompare(latest(a) ?? ""))
                .map((s) => (
                  <ShopCard key={s.id} shop={s} data={data} t={t} />
                ))}
            </div>
          )}
        </section>

        <div className="grid gap-5 lg:grid-cols-2">
          <Card title={t("admin.errors")}>
            <ErrorList data={data} t={t} />
          </Card>
          <Card title={t("admin.feed")}>
            <Feed events={data.feed} data={data} t={t} />
          </Card>
        </div>
      </main>
    </div>
  );
}

// ---- Health tiles ----

function Health({ data, t }: { data: AdminOverview; t: TFunction }) {
  const { totals } = data;
  return (
    <section aria-label={t("admin.health")} className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <Tile label={t("admin.errors24h")} value={totals.errors24h} ok={totals.errors24h === 0} word={totals.errors24h === 0 ? t("admin.allGood") : t("admin.check")} />
      <Tile
        label={t("admin.backups")}
        value={totals.shops - totals.backupsLate}
        suffix={`/ ${totals.shops}`}
        ok={totals.backupsLate === 0}
        word={totals.backupsLate === 0 ? t("admin.fresh") : t("admin.late", { n: totals.backupsLate })}
      />
      <Tile
        label={t("admin.activeToday")}
        value={totals.activeToday}
        suffix={`/ ${totals.shops}`}
        ok={totals.shops === 0 || totals.activeToday > 0}
        word={totals.activeToday > 0 ? t("admin.ofShops", { n: totals.shops }) : t("admin.inactive")}
      />
      <Tile label={t("admin.ordersWeek")} value={totals.ordersWeek} ok word={`${t("admin.orders")}: ${totals.orders}`} />
    </section>
  );
}

function Tile({ label, value, suffix, ok, word }: { label: string; value: number; suffix?: string; ok: boolean; word: string }) {
  return (
    <div className={`rounded-card border-2 bg-white p-4 shadow-card ${ok ? "border-transparent" : "border-amber-500"}`}>
      <p className="text-base text-muted">{label}</p>
      <p className="mt-1 text-4xl font-bold tracking-tight">
        {value} {suffix && <span className="text-2xl font-semibold text-muted">{suffix}</span>}
      </p>
      <p className={`mt-1 flex items-center gap-2 text-base font-medium ${ok ? "text-green-800" : "text-amber-800"}`}>
        <span className={`h-2.5 w-2.5 rounded-full ${ok ? "bg-green-600" : "bg-amber-500"}`} aria-hidden="true" />
        {word}
      </p>
    </div>
  );
}

// ---- One shop ----

function ShopCard({ shop: s, data, t }: { shop: AdminShop; data: AdminOverview; t: TFunction }) {
  const [open, setOpen] = useState(false);
  const pct = (n: number) => (s.orders ? Math.round((n / s.orders) * 100) : 0);
  const planTone = s.locked ? "bg-red-100 text-red-800" : s.plan === "active" ? "bg-green-100 text-green-800" : "bg-gold-soft text-amber-900";
  const events = data.feed.filter((e) => e.shopId === s.id);
  const errors = data.errors.filter((e) => e.shopId === s.id);

  return (
    <article className="flex flex-col gap-4 rounded-card border border-gray-200/70 bg-white p-4 shadow-card md:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate text-xl font-bold tracking-tight">{s.name}</h3>
          <p className="text-base text-muted">
            {s.ownerName} · <a className="text-brand underline-offset-2 hover:underline" href={`tel:+91${s.phone}`}>{formatPhone(s.phone)}</a>
          </p>
          <p className="text-sm text-muted">{t("admin.joined", { date: formatDate(s.createdAt) })}</p>
        </div>
        <span className={`shrink-0 rounded-full px-3 py-1 text-sm font-semibold ${planTone}`}>
          {t(`admin.plan.${s.locked ? "locked" : s.plan}`)}
          {!s.locked && s.daysLeft !== null && ` · ${t("admin.daysLeft", { n: s.daysLeft })}`}
        </span>
      </div>

      <dl className="grid grid-cols-3 gap-2 text-base">
        <Fact label={t("admin.lastSeen")} value={ago(t, s.lastSeenAt)} warn={stale(s.lastSeenAt)} />
        <Fact label={t("admin.lastAction")} value={ago(t, s.lastActionAt)} warn={stale(s.lastActionAt)} />
        <Fact label={t("admin.phones")} value={String(s.devices)} />
      </dl>

      <Spark values={s.daily} days={data.days} />

      <dl className="grid grid-cols-4 gap-2 rounded-xl bg-gray-50 p-3 text-center">
        <Num label={t("admin.customers")} n={s.customers} />
        <Num label={t("admin.orders")} n={s.orders} />
        <Num label={t("admin.thisWeek")} n={s.ordersWeek} />
        <Num label={t("admin.overdue")} n={s.overdue} warn={s.overdue > 0} />
      </dl>

      {s.orders > 0 && (
        <div>
          <p className="mb-1.5 text-base font-medium">{t("admin.statusMix")}</p>
          <StatusBar status={s.status} total={s.orders} />
          <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
            {STATUSES.filter((k) => s.status[k] > 0).map((k: Status) => (
              <li key={k} className="flex items-center gap-1.5">
                <span className={`h-2.5 w-2.5 rounded-full ${STATUS_COLOR[k]}`} aria-hidden="true" />
                {t(`status.${k}`)} {s.status[k]}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div>
        <p className="mb-1.5 text-base font-medium">{t("admin.features")}</p>
        <ul className="flex flex-wrap gap-2 text-sm">
          <Chip on={s.ordersWithPhotos > 0}>{t("admin.photos")}: {t("admin.ofOrders", { p: pct(s.ordersWithPhotos) })}</Chip>
          <Chip on={s.waSent > 0}>{t("admin.whatsapp")}: {t("admin.ofOrders", { p: pct(s.waSent) })}</Chip>
          <Chip on={s.billsEdited > 0}>{t("admin.billsEdited")}: {s.billsEdited}</Chip>
          <Chip on={s.staff > 0}>{t("admin.staff")}: {s.staff}</Chip>
        </ul>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-gray-100 pt-3 text-base">
        <span className={`flex items-center gap-1.5 ${s.backupLate ? "font-semibold text-amber-800" : "text-green-800"}`}>
          <span className={`h-2.5 w-2.5 rounded-full ${s.backupLate ? "bg-amber-500" : "bg-green-600"}`} aria-hidden="true" />
          {s.lastBackupAt ? (s.backupLate ? t("admin.backupLate") : t("admin.backupOk", { time: ago(t, s.lastBackupAt) })) : t("admin.backupNever")}
        </span>
        <span className={s.errors7d > 0 ? "font-semibold text-red-700" : "text-muted"}>
          {t("admin.errors7d")}: {s.errors7d}
        </span>
        <button type="button" onClick={() => setOpen(!open)} className="ml-auto min-h-12 rounded-xl px-3 font-semibold text-brand hover:bg-brand-soft">
          {open ? t("admin.hideActivity") : t("admin.showActivity")}
        </button>
      </div>

      {open && (
        <div className="flex flex-col gap-3">
          {errors.length > 0 && <ErrorRows errors={errors} t={t} showShop={false} data={data} />}
          <Feed events={events} data={data} t={t} showShop={false} />
        </div>
      )}
    </article>
  );
}

function Fact({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  return (
    <div>
      <dt className="text-sm text-muted">{label}</dt>
      <dd className={`font-semibold ${warn ? "text-amber-800" : ""}`}>{value}</dd>
    </div>
  );
}

function Num({ label, n, warn }: { label: string; n: number; warn?: boolean }) {
  return (
    <div>
      <dd className={`text-2xl font-bold ${warn ? "text-red-700" : ""}`}>{n}</dd>
      <dt className="text-sm text-muted">{label}</dt>
    </div>
  );
}

function Chip({ on, children }: { on: boolean; children: ReactNode }) {
  return <li className={`rounded-full px-3 py-1 ${on ? "bg-brand-soft text-brand-dark" : "bg-gray-100 text-gray-500"}`}>{children}</li>;
}

function Legend({ color, children }: { color: string; children: ReactNode }) {
  return (
    <span className="flex items-center gap-2">
      <span className={`h-3 w-3 rounded-sm ${color}`} aria-hidden="true" />
      {children}
    </span>
  );
}

function HeaderButton({ children, ...rest }: { children: ReactNode } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" {...rest} className="min-h-12 rounded-xl bg-white/15 px-4 text-base font-semibold hover:bg-white/25 disabled:opacity-60">
      {children}
    </button>
  );
}

// ---- Errors and activity ----

function ErrorList({ data, t }: { data: AdminOverview; t: TFunction }) {
  if (!data.errors.length) return <p className="text-lg text-green-800">{t("admin.noErrors")}</p>;
  return <ErrorRows errors={data.errors} t={t} data={data} showShop />;
}

function ErrorRows({ errors, data, t, showShop }: { errors: AdminOverview["errors"]; data: AdminOverview; t: TFunction; showShop: boolean }) {
  const names = shopNames(data);
  return (
    <ul className="flex flex-col divide-y divide-gray-100">
      {errors.map((e, i) => (
        <li key={i} className="flex flex-col gap-0.5 py-2">
          <div className="flex flex-wrap items-baseline gap-x-3">
            <span className="font-semibold text-red-700">{e.name}</span>
            <span className="text-base">{t(`admin.source.${e.source}`)}</span>
            <span className="ml-auto text-sm text-muted">{ago(t, e.at)}</span>
          </div>
          <div className="flex flex-wrap gap-x-3 text-sm text-muted">
            <code className="break-all">{e.route}</code>
            {showShop && e.shopId && <span>{names.get(e.shopId) ?? ""}</span>}
          </div>
        </li>
      ))}
    </ul>
  );
}

function Feed({ events, data, t, showShop = true }: { events: AdminOverview["feed"]; data: AdminOverview; t: TFunction; showShop?: boolean }) {
  if (!events.length) return <p className="text-base text-muted">{t("admin.noActivity")}</p>;
  const names = shopNames(data);
  return (
    <ul className="flex max-h-[28rem] flex-col divide-y divide-gray-100 overflow-y-auto">
      {events.map((e, i) => (
        <li key={i} className="flex items-baseline gap-3 py-2 text-base">
          <span className="w-28 shrink-0 text-sm text-muted">{ago(t, e.at)}</span>
          <span className="min-w-0 flex-1">
            {t(`admin.entity.${e.entity}`, { defaultValue: e.entity })} · {t(`admin.action.${e.action}`, { defaultValue: e.action })}
          </span>
          {showShop && <span className="truncate text-sm text-muted">{names.get(e.shopId) ?? ""}</span>}
        </li>
      ))}
    </ul>
  );
}

// ---- Helpers ----

const shopNames = (d: AdminOverview) => new Map(d.shops.map((s) => [s.id, s.name]));
const latest = (s: AdminShop) => [s.lastSeenAt, s.lastActionAt].filter(Boolean).sort().pop() ?? s.createdAt;
/** No use in 2 days: worth a call. */
const stale = (iso: string | null) => !iso || Date.now() - Date.parse(iso) > 2 * 24 * 60 * 60 * 1000;

function ago(t: TFunction, iso: string | null): string {
  if (!iso) return t("admin.never");
  const min = Math.floor((Date.now() - Date.parse(iso)) / 60_000);
  if (min < 1) return t("admin.ago.now");
  if (min < 60) return t("admin.ago.min", { n: min });
  if (min < 48 * 60) return t("admin.ago.hour", { n: Math.floor(min / 60) });
  return t("admin.ago.day", { n: Math.floor(min / (24 * 60)) });
}

function clock(iso: string): string {
  const { hm, pm } = timeIST(iso);
  return `${hm} ${pm ? "pm" : "am"}`;
}

function bytes(n: number): string {
  if (n < 1024 * 1024) return `${Math.max(0, Math.round(n / 1024))} KB`;
  if (n < 1024 ** 3) return `${(n / 1024 ** 2).toFixed(1)} MB`;
  return `${(n / 1024 ** 3).toFixed(1)} GB`;
}

