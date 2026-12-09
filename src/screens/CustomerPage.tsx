// Customer: details, Call + WhatsApp, master measurements (edit in place), order history, + Order.
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { CustomerDetail } from "../../shared/schemas";
import { LOWER_FIELDS, UPPER_FIELDS, ALL_FIELDS, type MeasureField } from "../../shared/garments";
import { formatDate } from "../../shared/dates";
import { formatPhone } from "../../shared/phone";
import { api, errorText } from "../api";
import { Page, Pending } from "../components/Page";
import { Card, FormError, OutlineButton, PrimaryButton } from "../components/ui";
import { Icon } from "../components/icons";
import { MeasureGrid, fromText, sameMeasures, toText, type MeasureText } from "../components/MeasureGrid";
import { OrderRow } from "../components/OrderRow";
import { useApi } from "../useApi";
import { navigate } from "../router";
import { useMe } from "../me";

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
      <p className="text-xl">{formatPhone(c.phone)}</p>
      {c.notes && <p className="rounded-lg bg-amber-50 px-3 py-2 text-lg">{c.notes}</p>}
      <div className="grid grid-cols-2 gap-3">
        <a href={`tel:+91${c.phone}`} className="flex h-14 items-center justify-center gap-2 rounded-xl border-2 border-gray-300 bg-white text-lg font-medium">
          <Icon name="phone" />
          {t("customers.call")}
        </a>
        <a
          href={`https://wa.me/91${c.phone}`}
          target="_blank"
          rel="noopener noreferrer"
          className="flex h-14 items-center justify-center gap-2 rounded-xl border-2 border-green-600 bg-white text-lg font-medium text-green-800"
        >
          <Icon name="whatsapp" />
          {t("customers.whatsapp")}
        </a>
      </div>

      <PrimaryButton onClick={() => navigate(`/orders/new?customer=${id}`)}>{t("home.newOrder")}</PrimaryButton>

      <MasterMeasurements customer={c} onSaved={reload} />

      <Card title={t("customers.orders")}>
        {c.orders.length ? (
          <ul className="flex flex-col gap-2">
            {c.orders.map((o) => (
              <OrderRow key={o.id} order={o} onChanged={reload} />
            ))}
          </ul>
        ) : (
          <p className="text-lg text-muted">{t("customers.noOrders")}</p>
        )}
      </Card>
    </Page>
  );
}

function MasterMeasurements({ customer, onSaved }: { customer: CustomerDetail; onSaved: () => void }) {
  const { t } = useTranslation();
  const { me } = useMe();
  const [text, setText] = useState<MeasureText>(() => toText(customer.measurements));
  const [bad, setBad] = useState<MeasureField[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [savedFlash, setSavedFlash] = useState(false);

  // Refresh when the server copy changes (e.g. an order saved its measurements back).
  const serverJson = JSON.stringify(customer.measurements);
  useEffect(() => setText(toText(JSON.parse(serverJson))), [serverJson]);

  const dirty = !sameMeasures(fromText(text, ALL_FIELDS).values, customer.measurements);

  async function save() {
    const { values, bad: badFields } = fromText(text, ALL_FIELDS);
    setBad(badFields);
    if (badFields.length) return setErr(t("error.measure"));
    setBusy(true);
    setErr(null);
    try {
      await api("PUT", `/customers/${customer.id}/measurements`, { measurements: values });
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
      <h3 className="mb-1 text-lg font-semibold">{t("customers.upper")}</h3>
      <MeasureGrid fields={UPPER_FIELDS} value={text} onChange={setText} bad={bad} />
      <h3 className="mb-1 mt-4 text-lg font-semibold">{t("customers.lower")}</h3>
      <MeasureGrid fields={LOWER_FIELDS} value={text} onChange={setText} bad={bad} />
      <div className="mt-4 flex flex-col gap-2">
        <FormError text={err} />
        {dirty && (
          <OutlineButton onClick={save} disabled={busy} className="border-brand text-brand">
            <Icon name="check" />
            {t("common.save")}
          </OutlineButton>
        )}
      </div>
    </Card>
  );
}
