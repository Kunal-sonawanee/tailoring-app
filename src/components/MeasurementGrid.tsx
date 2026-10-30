import { useI18n } from "../i18n";
import { formatMeasure } from "../../shared/measure";
import { fieldLabel } from "../../shared/whatsapp";
import type { GarmentType, Measurement } from "../../shared/schemas";

/** 2-column grid of label / value, in the garment's field order. Notes below. */
export function MeasurementGrid({ garment, measurement: m }: { garment: GarmentType; measurement: Measurement }) {
  const { lang, t } = useI18n();
  const fields = garment.fields.filter((f) => m.values[f.key] !== undefined);
  return (
    <>
      <dl className="mt-3 grid grid-cols-2 gap-2">
        {fields.map((f) => (
          <div key={f.key} className="rounded-xl border border-line bg-paper px-3 py-2">
            <dt className="truncate text-sm text-muted">{fieldLabel(f, lang)}</dt>
            <dd className="num text-[1.5rem] leading-tight font-bold">{formatMeasure(m.values[f.key])}</dd>
          </div>
        ))}
      </dl>
      {m.notes && (
        <p className="mt-3 rounded-xl bg-warn-soft p-3">
          <span className="font-semibold">{t("note")}: </span>
          <span className="whitespace-pre-wrap">{m.notes}</span>
        </p>
      )}
    </>
  );
}
