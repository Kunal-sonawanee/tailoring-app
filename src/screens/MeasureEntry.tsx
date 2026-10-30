import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { Save, Copy, Ruler, ChevronRight, AlertTriangle } from "lucide-react";
import { useCustomer, useGarments, useSaveMeasurement } from "../api/hooks";
import { useI18n } from "../i18n";
import { Button, ErrorBox, Loading, TopBar, errorText } from "../components/ui";
import { NumPad, type PadKey } from "../components/NumPad";
import { formatMeasure, parseMeasure } from "../../shared/measure";
import { fieldLabel, garmentLabel } from "../../shared/whatsapp";
import type { GarmentType, Measurement } from "../../shared/schemas";

const FRACTIONS = ["¼", "½", "¾"];
const MAX_LEN = 6;

/** /customers/:id/measure (pick garment) and /customers/:id/measure/:garmentId (enter values) */
export function MeasureEntry() {
  const { id = "", garmentId } = useParams();
  const profile = useCustomer(id);
  const garments = useGarments();

  if (profile.isPending || garments.isPending) return <Loading />;
  if (profile.isError) return <ErrorBox error={profile.error} onRetry={() => profile.refetch()} />;
  if (garments.isError) return <ErrorBox error={garments.error} onRetry={() => garments.refetch()} />;

  const garment = garments.data.find((g) => g.id === garmentId);
  if (!garment) return <GarmentPicker customerId={id} name={profile.data.customer.name} garments={garments.data} />;

  const previous = profile.data.latest.find((m) => m.garmentTypeId === garment.id);
  return <Entry key={garment.id} customerId={id} name={profile.data.customer.name} garment={garment} previous={previous} />;
}

function GarmentPicker({ customerId, name, garments }: { customerId: string; name: string; garments: GarmentType[] }) {
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col">
      <TopBar back={`/customers/${customerId}`} title={name} />
      <main className="px-4 pt-4">
        <h2 className="mb-3 text-xl font-bold">{t("chooseGarment")}</h2>
        <div className="flex flex-col gap-3">
          {garments.map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => navigate(`/customers/${customerId}/measure/${g.id}`, { replace: true })}
              className="flex min-h-16 items-center gap-3 rounded-2xl border-2 border-line bg-card px-4 text-left text-xl font-semibold active:bg-line"
            >
              <Ruler className="size-7 text-accent" aria-hidden />
              <span className="flex-1">{garmentLabel(g, lang)}</span>
              <ChevronRight className="size-6 text-muted" aria-hidden />
            </button>
          ))}
        </div>
      </main>
    </div>
  );
}

function Entry({
  customerId,
  name,
  garment,
  previous,
}: {
  customerId: string;
  name: string;
  garment: GarmentType;
  previous?: Measurement;
}) {
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const save = useSaveMeasurement();
  const fields = useMemo(() => garment.fields.filter((f) => !f.hidden), [garment]);

  const [raw, setRaw] = useState<Record<string, string>>({});
  const [active, setActive] = useState<number | null>(0); // index into fields; null = keypad hidden
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const rowRefs = useRef<(HTMLDivElement | null)[]>([]);

  useEffect(() => {
    if (active !== null) rowRefs.current[active]?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [active]);

  const dirty = note.trim() !== "" || Object.values(raw).some((v) => v !== "");
  const activeKey = active === null ? null : fields[active]?.key;

  const setActiveValue = (fn: (v: string) => string) => {
    if (!activeKey) return;
    setMsg(null);
    setRaw((r) => ({ ...r, [activeKey]: fn(r[activeKey] ?? "") }));
  };

  const onKey = (k: PadKey) =>
    setActiveValue((v) => {
      const endsWithFraction = FRACTIONS.includes(v.slice(-1));
      if (FRACTIONS.includes(k)) {
        if (v.includes(".")) return v; // 14.5½ makes no sense
        return endsWithFraction ? v.slice(0, -1) + k : v + k;
      }
      if (endsWithFraction || v.length >= MAX_LEN) return v;
      if (k === ".") return v.includes(".") ? v : v + k;
      return v + k;
    });

  const next = () => setActive((a) => (a === null || a + 1 >= fields.length ? null : a + 1));

  const copyPrevious = (key: string, index: number) => {
    const p = previous?.values[key];
    if (p === undefined) return;
    setMsg(null);
    setRaw((r) => ({ ...r, [key]: formatMeasure(p) }));
    setActive(index + 1 >= fields.length ? null : index + 1);
  };

  const copyAll = () => {
    if (!previous) return;
    setRaw((r) => {
      const out = { ...r };
      for (const f of fields) {
        const p = previous.values[f.key];
        if (p !== undefined && !out[f.key]) out[f.key] = formatMeasure(p);
      }
      return out;
    });
    setActive(null);
  };

  const submit = () => {
    const values: Record<string, number> = {};
    for (let i = 0; i < fields.length; i++) {
      const parsed = parseMeasure(raw[fields[i].key] ?? "");
      if (parsed.ok) values[fields[i].key] = parsed.value;
      else if (!parsed.empty) {
        setActive(i);
        setMsg(t("fixErrors"));
        return;
      }
    }
    if (Object.keys(values).length === 0 && !note.trim()) {
      setActive(0);
      setMsg(t("enterOneValue"));
      return;
    }
    save.mutate(
      { customerId, garmentTypeId: garment.id, values, notes: note.trim() },
      {
        onSuccess: () => navigate(`/customers/${customerId}`, { replace: true, state: { toast: t("saved") } }),
        onError: (err) => setMsg(errorText(err, t)),
      },
    );
  };

  const goBack = () => {
    if (dirty && !window.confirm(t("leaveUnsaved"))) return;
    navigate(`/customers/${customerId}`, { replace: true });
  };

  const hasPrevious = !!previous && fields.some((f) => previous.values[f.key] !== undefined);

  return (
    <div className="mx-auto flex h-dvh max-w-xl flex-col">
      <header className="flex min-h-14 items-center gap-1 border-b border-line bg-paper px-2">
        <button
          type="button"
          onClick={goBack}
          className="inline-flex min-h-12 items-center gap-1 rounded-xl px-2 font-semibold text-accent active:bg-accent-soft"
        >
          <span aria-hidden className="text-2xl leading-none">←</span>
          <span className="text-base">{t("back")}</span>
        </button>
        <h1 className="min-w-0 flex-1 truncate px-1 text-lg font-bold">
          {garmentLabel(garment, lang)} · <span className="font-semibold text-muted">{name}</span>
        </h1>
      </header>

      <main className="flex-1 overflow-y-auto px-3 pt-2 pb-4">
        {hasPrevious && (
          <Button icon={Copy} variant="ghost" className="mb-1 w-full" onClick={copyAll}>
            {t("copyAllPrevious")}
          </Button>
        )}
        <div className="flex flex-col gap-1.5">
          {fields.map((f, i) => {
            const value = raw[f.key] ?? "";
            const parsed = parseMeasure(value);
            const invalid = !parsed.ok && !parsed.empty;
            const warn = parsed.ok && parsed.warn;
            const isActive = active === i;
            const prev = previous?.values[f.key];
            return (
              <div
                key={f.key}
                ref={(el) => {
                  rowRefs.current[i] = el;
                }}
                className={`rounded-xl border-2 ${
                  isActive ? "border-accent bg-accent-soft" : invalid ? "border-late bg-late-soft" : "border-line bg-card"
                }`}
              >
                <div className="flex min-h-14 items-center gap-2 pl-3">
                  <button
                    type="button"
                    onClick={() => setActive(i)}
                    className="flex min-h-14 min-w-0 flex-1 items-center text-left text-lg font-semibold"
                  >
                    <span className="truncate">{fieldLabel(f, lang)}</span>
                  </button>
                  {prev !== undefined && (
                    <button
                      type="button"
                      onClick={() => copyPrevious(f.key, i)}
                      className="num flex min-h-12 shrink-0 flex-col items-center justify-center rounded-lg px-2 text-muted active:bg-line"
                      aria-label={`${t("previous")} ${formatMeasure(prev)}`}
                    >
                      <span className="text-[0.65rem] leading-none">{t("previous")}</span>
                      <span className="text-lg leading-tight">{formatMeasure(prev)}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setActive(i)}
                    aria-label={fieldLabel(f, lang)}
                    className={`num mr-1.5 flex min-h-12 w-24 shrink-0 items-center justify-end rounded-lg border-2 px-2 text-[1.6rem] font-bold ${
                      isActive ? "border-accent bg-white" : "border-line bg-paper"
                    } ${warn ? "text-warn" : invalid ? "text-late" : ""}`}
                  >
                    {value}
                    {isActive && <span className="ml-0.5 h-7 w-0.5 animate-pulse bg-accent" aria-hidden />}
                  </button>
                </div>
                {(warn || invalid) && (
                  <p className={`flex items-center gap-1 px-3 pb-2 text-sm font-semibold ${invalid ? "text-late" : "text-warn"}`}>
                    <AlertTriangle className="size-4 shrink-0" aria-hidden />
                    {invalid ? t("notANumber") : t("checkValue", { v: value })}
                  </p>
                )}
              </div>
            );
          })}
        </div>

        <label className="mt-4 block">
          <span className="mb-1 block font-semibold">{t("note")}</span>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            onFocus={() => setActive(null)}
            placeholder={t("notePlaceholder")}
            rows={2}
            className="min-h-20 w-full rounded-xl border-2 border-line bg-card px-3 py-2 text-lg outline-none focus:border-accent"
          />
        </label>
      </main>

      <div className="border-t border-line bg-paper px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
        {msg && (
          <p className="mb-2 text-center font-semibold text-late" role="alert">
            {msg}
          </p>
        )}
        <Button icon={Save} className="w-full" onClick={submit} busy={save.isPending}>
          {t("save")}
        </Button>
        {active !== null && (
          <div className="mt-2">
            <NumPad
              onKey={onKey}
              onBackspace={() => setActiveValue((v) => v.slice(0, -1))}
              action={{ label: t("next"), onPress: next }}
            />
          </div>
        )}
      </div>
    </div>
  );
}
