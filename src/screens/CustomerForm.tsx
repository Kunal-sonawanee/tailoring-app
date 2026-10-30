import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { ulid } from "ulidx";
import { Save, Ruler, Trash2, AlertTriangle, ChevronRight } from "lucide-react";
import { useAreas, useCustomer, useDeleteCustomer, useMe, useNextNo, usePhoneCheck, useSaveCustomer } from "../api/hooks";
import { ApiError } from "../api/client";
import { useI18n } from "../i18n";
import { BottomBar, Button, ErrorBox, Loading, TopBar, errorText } from "../components/ui";
import { formatPhone, normalizePhone } from "../../shared/phone";
import { toLatinDigits } from "../../shared/digits";
import type { Customer } from "../../shared/schemas";

/** /customers/new and /customers/:id/edit */
export function CustomerForm() {
  const { id } = useParams();
  const existing = useCustomer(id);
  const nextNo = useNextNo(!id);

  if (id) {
    if (existing.isPending) return <Loading />;
    if (existing.isError) return <ErrorBox error={existing.error} onRetry={() => existing.refetch()} />;
    return <Form initial={existing.data.customer} />;
  }
  if (nextNo.isPending) return <Loading />;
  if (nextNo.isError) return <ErrorBox error={nextNo.error} onRetry={() => nextNo.refetch()} />;
  return <Form suggestedNo={nextNo.data.next} />;
}

const inputCls =
  "min-h-14 w-full rounded-xl border-2 border-line bg-card px-3 text-lg outline-none focus:border-accent aria-[invalid=true]:border-late";

function Form({ initial, suggestedNo }: { initial?: Customer; suggestedNo?: number }) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const me = useMe();
  const save = useSaveCustomer();
  const del = useDeleteCustomer();
  const areas = useAreas();
  const isNew = !initial;
  const [id] = useState(() => initial?.id ?? ulid());

  const [no, setNo] = useState(String(initial?.customerNo ?? suggestedNo ?? ""));
  const [name, setName] = useState(initial?.name ?? "");
  const [phone, setPhone] = useState(formatPhone(initial?.phone));
  const [area, setArea] = useState(initial?.area ?? "");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [errors, setErrors] = useState<{ no?: string; name?: string; phone?: string; form?: string }>({});

  const phoneRef = useRef<HTMLInputElement>(null);
  const areaRef = useRef<HTMLInputElement>(null);

  const normalized = normalizePhone(phone);
  const phoneTyped = phone.replace(/\D/g, "").length > 0;
  const dupes = usePhoneCheck(normalized, initial?.id);

  // Clear "number taken" once they change it
  useEffect(() => setErrors((e) => ({ ...e, no: undefined })), [no]);

  const submit = () => {
    const errs: typeof errors = {};
    const customerNo = Number(toLatinDigits(no).trim());
    if (!Number.isInteger(customerNo) || customerNo < 1) errs.no = t("noRequired");
    if (!name.trim()) errs.name = t("nameRequired");
    if (phoneTyped && !normalized) errs.phone = t("mobileInvalid");
    setErrors(errs);
    if (Object.keys(errs).length) return;

    save.mutate(
      { id, input: { customerNo, name: name.trim(), phone: normalized, area: area.trim(), notes: notes.trim() } },
      {
        onSuccess: () =>
          isNew ? navigate(`/customers/${id}/measure`, { replace: true }) : navigate(`/customers/${id}`, { replace: true }),
        onError: (err) => {
          if (err instanceof ApiError && err.code === "customer_no_taken") setErrors({ no: t("noTaken", { n: customerNo }) });
          else setErrors({ form: errorText(err, t) });
        },
      },
    );
  };

  const onDelete = () => {
    if (!initial || !window.confirm(t("deleteConfirm", { name: initial.name }))) return;
    del.mutate(initial.id, {
      onSuccess: () => navigate("/", { replace: true, state: { toast: t("deleted") } }),
      onError: (err) => setErrors({ form: errorText(err, t) }),
    });
  };

  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col">
      <TopBar back title={isNew ? t("newCustomerTitle") : t("editCustomerTitle")} />
      <form
        className="flex flex-1 flex-col gap-5 px-4 pt-4 pb-6"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <Field label={t("name")} error={errors.name}>
          <input
            className={inputCls}
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoFocus={isNew}
            autoComplete="off"
            autoCapitalize="words"
            enterKeyHint="next"
            aria-invalid={!!errors.name}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                phoneRef.current?.focus();
              }
            }}
          />
        </Field>

        <Field label={t("mobile")} hint={t("mobileOptional")} error={errors.phone}>
          <input
            ref={phoneRef}
            className={`${inputCls} num`}
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            type="tel"
            inputMode="numeric"
            autoComplete="off"
            enterKeyHint="next"
            placeholder="98220 12345"
            aria-invalid={!!errors.phone}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                areaRef.current?.focus();
              }
            }}
          />
        </Field>

        {dupes.data && dupes.data.length > 0 && (
          <div className="-mt-2 rounded-xl border-2 border-warn/40 bg-warn-soft p-3" role="status">
            <p className="flex items-center gap-2 font-semibold text-warn">
              <AlertTriangle className="size-5 shrink-0" aria-hidden />
              {t("dupMobile")}
            </p>
            <ul className="mt-2 flex flex-col gap-2">
              {dupes.data.map((d) => (
                <li key={d.id}>
                  <Link
                    to={`/customers/${d.id}`}
                    className="flex min-h-12 items-center gap-2 rounded-lg bg-card px-3 font-semibold active:bg-line"
                  >
                    <span className="num text-accent">#{d.customerNo}</span>
                    <span className="flex-1 truncate">{d.name}</span>
                    <span className="text-accent">{t("open")}</span>
                    <ChevronRight className="size-5 text-accent" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-sm text-muted">{t("dupMobileHint")}</p>
          </div>
        )}

        <Field label={t("area")}>
          <input
            ref={areaRef}
            className={inputCls}
            value={area}
            onChange={(e) => setArea(e.target.value)}
            autoComplete="off"
            enterKeyHint="done"
          />
          {areas.data && areas.data.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-2">
              {areas.data.map((a) => (
                <button
                  key={a}
                  type="button"
                  onClick={() => setArea(a)}
                  className={`min-h-12 rounded-full border-2 px-4 text-base ${
                    area === a ? "border-accent bg-accent-soft font-semibold text-accent" : "border-line bg-card"
                  }`}
                >
                  {a}
                </button>
              ))}
            </div>
          )}
        </Field>

        <Field label={t("customerNo")} error={errors.no}>
          <input
            className={`${inputCls} num w-40`}
            value={no}
            onChange={(e) => setNo(e.target.value)}
            inputMode="numeric"
            autoComplete="off"
            aria-invalid={!!errors.no}
          />
        </Field>

        <Field label={t("notes")}>
          <textarea className={`${inputCls} min-h-24 py-3`} value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
        </Field>

        {errors.form && (
          <p className="font-semibold text-late" role="alert">
            {errors.form}
          </p>
        )}

        {!isNew && me.data?.user.role === "owner" && (
          <Button icon={Trash2} variant="danger" className="mt-6" onClick={onDelete} busy={del.isPending}>
            {t("deleteCustomer")}
          </Button>
        )}
        <button type="submit" hidden />
      </form>

      <BottomBar>
        <Button icon={isNew ? Ruler : Save} big className="w-full" onClick={submit} busy={save.isPending}>
          {isNew ? t("saveAndMeasure") : t("save")}
        </Button>
      </BottomBar>
    </div>
  );
}

function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block font-semibold">
        {label}
        {hint && <span className="ml-2 text-sm font-normal text-muted">({hint})</span>}
      </span>
      {children}
      {error && (
        <span className="mt-1 block font-semibold text-late" role="alert">
          {error}
        </span>
      )}
    </label>
  );
}
