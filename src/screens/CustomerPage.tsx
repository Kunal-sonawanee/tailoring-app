// Customer: details, Call + WhatsApp, master measurements (edit in place), order history, + Order.
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { CustomerDetail } from "../../shared/schemas";
import { GARMENTS, garmentOfKey, measureKey, type MeasureField } from "../../shared/garments";
import { formatDate } from "../../shared/dates";
import { formatPhone } from "../../shared/phone";
import { formatMoney } from "../../shared/money";
import { api, errorText } from "../api";
import { Empty, Page, Pending } from "../components/Page";
import { Avatar } from "./Customers";
import { Card, FormError, PrimaryButton } from "../components/ui";
import { Icon } from "../components/icons";
import { MeasureGrid, fromText, sameMeasures, savedMeasurements, toText, type MeasureText } from "../components/MeasureGrid";
import { OrderRow } from "../components/OrderRow";
import { useApi } from "../useApi";
import { navigate } from "../router";
import { useMe } from "../me";
import { History } from "../components/History";

export function CustomerPage({ id }: { id: string }) {
  const { t } = useTranslation();
  const { data, error, reload } = useApi<CustomerDetail>(`/customers/${id}`);
  if (!data) {
    return (
      <Page title={t("customers.title")} back>
        <Pending error={error} onRetry={reload} />
      </Page>
    );
  }
  const c = data;
  return (
    <Page
      title={c.name}
      back
      action={
        <button
          onClick={() => navigate(`/customers/${id}/edit`)}
          className="flex h-12 items-center gap-1 rounded-xl px-3 text-lg text-brand"
        >
          <Icon name="edit" />
          {t("common.edit")}
        </button>
      }
    >
      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start lg:gap-6">
      <div className="flex flex-col gap-4">
      <section className="flex flex-col gap-4 rounded-card border border-gray-200/70 bg-white p-4 shadow-card md:p-5">
      <div className="flex items-center gap-4">
        <Avatar name={c.name} size={64} />
        <div className="min-w-0">
          <p className="truncate text-2xl font-bold tracking-tight">{c.name}</p>
          {c.phone && <p className="text-xl text-muted">{formatPhone(c.phone)}</p>}
        </div>
      </div>
      <CustomerStats customer={c} />
      {c.notes && <p className="rounded-xl bg-gold-soft px-3 py-2 text-lg">{c.notes}</p>}
      {c.phone && (
      <div className="grid grid-cols-2 gap-3">
        <a href={`tel:+91${c.phone}`} className="flex h-14 items-center justify-center gap-2 rounded-xl border-2 border-gray-200 bg-white text-lg font-medium hover:bg-gray-50">
          <Icon name="phone" />
          {t("customers.call")}
        </a>
        <a
          href={`https://wa.me/91${c.phone}`}
          target="_blank"
          rel="noopener noreferrer"
          className="flex h-14 items-center justify-center gap-2 rounded-xl border-2 border-green-600 bg-green-50 text-lg font-medium text-green-800 hover:bg-green-100"
        >
          <Icon name="whatsapp" />
          {t("customers.whatsapp")}
        </a>
      </div>
      )}

      <PrimaryButton onClick={() => navigate(`/orders/new?customer=${id}`)}>{t("home.newOrder")}</PrimaryButton>
      </section>

      <MasterMeasurements customer={c} onSaved={reload} />
      <History path={`/customers/${id}/history`} entity="customer" />
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-semibold tracking-tight">{t("customers.orders")}</h2>
        {c.orders.length ? (
          <ul className="flex flex-col gap-3">
            {c.orders.map((o) => (
              <OrderRow key={o.id} order={o} onChanged={reload} />
            ))}
          </ul>
        ) : (
          <Empty text={t("customers.noOrders")} />
        )}
      </section>
      </div>
    </Page>
  );
}

/** Orders, business given and balance still due: small, below the name. Cancelled orders don't count. */
function CustomerStats({ customer }: { customer: CustomerDetail }) {
  const { t } = useTranslation();
  const { me } = useMe();
  const live = customer.orders.filter((o) => o.status !== "cancelled");
  if (!live.length) return null;
  const business = live.reduce((n, o) => n + (o.totalAmount ?? 0), 0);
  // Same rule as Home's "Balance pending": orders not yet delivered.
  const due = live
    .filter((o) => o.status !== "delivered" && o.totalAmount !== null)
    .reduce((n, o) => n + Math.max(0, o.totalAmount! - (o.advanceAmount ?? 0)), 0);
  const stats: [string, string][] = [[t("customers.statOrders"), String(live.length)]];
  if (me.shop.usesPayments) {
    stats.push([t("customers.statBusiness"), formatMoney(business)]);
    stats.push([t("customers.statDue"), formatMoney(due)]);
  }
  return (
    <dl className={`grid gap-2 rounded-xl bg-gray-50 p-2 text-center ${stats.length === 3 ? "grid-cols-3" : "grid-cols-1"}`}>
      {stats.map(([label, value]) => (
        <div key={label}>
          <dt className="text-sm text-muted">{label}</dt>
          <dd className="text-lg font-semibold">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * The customer's saved measurements, one set per garment type (blouse, kurti…, and named custom clothes).
 * Orders save here automatically; this card is for checking or correcting them.
 */
function MasterMeasurements({ customer, onSaved }: { customer: CustomerDetail; onSaved: () => void }) {
  const { t } = useTranslation();
  const { me } = useMe();
  const saved = customer.garmentMeasurements ?? {};
  // The shop's clothes (Settings), plus any cloth this customer already has numbers for.
  const keys = [
    ...GARMENTS.filter((g) => g.key !== "custom" && (me.shop.garments.includes(g.key) || saved[g.key])).map((g) => g.key),
    // Named custom clothes: the shop's own (Settings) and any this customer has numbers for ("custom:frock").
    ...new Set([
      ...me.shop.customGarments.map((n) => measureKey("custom", n)),
      ...Object.keys(saved).filter((k) => k.startsWith("custom:")),
    ]),
  ];
  const [key, setKey] = useState(() => keys.find((k) => saved[k] && Object.keys(saved[k]).length) ?? keys[0] ?? "blouse");
  const g = garmentOfKey(key)!;
  const name = key.startsWith("custom:") ? key.slice(7) : null;
  const current = savedMeasurements(customer, g.key, name);
  const fromOld = !saved[key] && Object.keys(current).length > 0;

  const [text, setText] = useState<MeasureText>(() => toText(current));
  const [bad, setBad] = useState<MeasureField[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [savedFlash, setSavedFlash] = useState(false);

  // Switch garment, or refresh when the server copy changes (e.g. an order saved its measurements).
  const serverJson = JSON.stringify(current);
  useEffect(() => {
    setText(toText(JSON.parse(serverJson)));
    setBad([]);
  }, [serverJson, key]);

  const dirty = fromOld || !sameMeasures(fromText(text, g.fields).values, current);

  async function save() {
    const { values, bad: badFields } = fromText(text, g.fields);
    setBad(badFields);
    if (badFields.length) return setErr(t("error.measure"));
    setBusy(true);
    setErr(null);
    try {
      await api("PUT", `/customers/${customer.id}/measurements`, { garment: key, measurements: values });
      setSavedFlash(true);
      setTimeout(() => setSavedFlash(false), 2000);
      onSaved();
    } catch (e) {
      setErr(t(...errorText(e)));
    } finally {
      setBusy(false);
    }
  }

  const unit = me.shop.unit === "cm" ? t("orders.unitCm") : t("orders.unitIn");
  const keyLabel = (k: string) =>
    k.startsWith("custom:")
      ? (me.shop.customGarments.find((n) => measureKey("custom", n) === k) ?? k.slice(7))
      : t(`garments.${k}`);
  return (
    <Card
      title={`${t("customers.measurements")} (${unit})`}
      right={
        savedFlash ? (
          <span className="flex items-center gap-1 text-lg text-green-700">
            <Icon name="check" />
            {t("common.saved")}
          </span>
        ) : null
      }
    >
      <p className="mb-3 text-base text-muted">
        {customer.measurementsUpdatedAt
          ? t("customers.updatedOn", { date: formatDate(customer.measurementsUpdatedAt) })
          : t("customers.notMeasured")}
      </p>
      <div className="no-scrollbar -mx-4 mb-4 overflow-x-auto px-4 md:-mx-5 md:px-5">
        <div className="flex w-max gap-2">
          {keys.map((k) => {
            const on = k === key;
            const has = !!saved[k] && Object.keys(saved[k]).length > 0;
            return (
              <button
                key={k}
                type="button"
                aria-pressed={on}
                onClick={() => setKey(k)}
                className={`min-h-12 rounded-full border px-4 text-lg transition-colors ${
                  on ? "border-brand bg-brand font-medium text-white shadow-lift" : "border-gray-200 bg-white hover:bg-brand-soft"
                }`}
              >
                {has ? "✓ " : ""}
                {keyLabel(k)}
              </button>
            );
          })}
        </div>
      </div>
      {fromOld && <p className="mb-3 rounded-xl bg-gold-soft px-3 py-2 text-base">{t("customers.fromOld")}</p>}
      <MeasureGrid fields={g.fields} value={text} onChange={setText} bad={bad} />
      <div className="mt-4 flex flex-col gap-2">
        <FormError text={err} />
        {dirty && (
          <PrimaryButton onClick={save} busy={busy}>
            <Icon name="check" />
            {t("common.save")} · {keyLabel(key)}
          </PrimaryButton>
        )}
      </div>
    </Card>
  );
}
