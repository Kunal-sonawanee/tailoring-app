// Add or edit a customer: name (required) + mobile (optional), notes folded under "अधिक".
// Also used inline inside the order form (embedded) and as onboarding screen 3.
import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { api, errorText } from "../api";
import { customerCreateSchema, type CustomerDetail, type CustomerListItem } from "../../shared/schemas";
import { Field, FormError, LinkButton, PrimaryButton, Textarea } from "../components/ui";
import { Page, Pending } from "../components/Page";
import { useApi, clearApiCache } from "../useApi";
import { navigate } from "../router";

export function CustomerFormBody({
  initial,
  id,
  onSaved,
  submitLabel,
}: {
  initial?: { name: string; phone: string; notes: string | null };
  id?: string;
  onSaved: (c: CustomerListItem) => void;
  submitLabel?: string;
}) {
  const { t } = useTranslation();
  const [name, setName] = useState(initial?.name ?? "");
  const [phone, setPhone] = useState(initial?.phone ?? "");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [more, setMore] = useState(!!initial?.notes);
  const [fieldErr, setFieldErr] = useState<Record<string, string>>({});
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    e.stopPropagation(); // embedded inside the order form
    setErr(null);
    const parsed = customerCreateSchema.safeParse({ name, phone, notes });
    if (!parsed.success) {
      setFieldErr(Object.fromEntries(parsed.error.issues.map((i) => [i.path[0], t(`error.${i.message}`)])));
      return;
    }
    setFieldErr({});
    setBusy(true);
    try {
      const body = { name, phone, notes: notes || null };
      const saved = id
        ? await api<CustomerListItem>("PATCH", `/customers/${id}`, body)
        : await api<CustomerListItem>("POST", "/customers", body);
      clearApiCache();
      onSaved(saved);
    } catch (e2) {
      setErr(t(...errorText(e2, { phone_taken: "error.customer_phone_taken" })));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <Field
        label={t("customers.name")}
        autoComplete="off"
        value={name}
        onChange={(e) => setName(e.target.value)}
        error={fieldErr.name}
      />
      <Field
        label={t("customers.phone")}
        type="tel"
        inputMode="numeric"
        autoComplete="off"
        maxLength={14}
        value={phone}
        onChange={(e) => setPhone(e.target.value)}
        error={fieldErr.phone}
      />
      {more ? (
        <Textarea label={t("customers.notes")} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} />
      ) : (
        <button type="button" onClick={() => setMore(true)} className="h-12 self-start text-lg font-medium text-brand">
          + {t("common.more")}
        </button>
      )}
      <FormError text={err} />
      <PrimaryButton busy={busy}>{submitLabel ?? t("common.save")}</PrimaryButton>
    </form>
  );
}

export function NewCustomer({ onboarding = false }: { onboarding?: boolean }) {
  const { t } = useTranslation();
  return (
    <Page title={onboarding ? t("setup.firstCustomer") : t("customers.new")} back={!onboarding} nav={!onboarding} narrow>
      <CustomerFormBody onSaved={(c) => navigate(`/customers/${c.id}`, { replace: true })} />
      {onboarding && <LinkButton onClick={() => navigate("/", { replace: true })}>{t("common.later")}</LinkButton>}
    </Page>
  );
}

export function EditCustomer({ id }: { id: string }) {
  const { t } = useTranslation();
  const { data, error, reload } = useApi<CustomerDetail>(`/customers/${id}`);
  return (
    <Page title={t("customers.edit")} back nav={false} narrow>
      {data ? (
        <CustomerFormBody initial={data} id={id} onSaved={() => history.back()} />
      ) : (
        <Pending error={error} onRetry={reload} />
      )}
    </Page>
  );
}
