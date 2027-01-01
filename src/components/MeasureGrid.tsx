// Measurements: a small figure on the left showing where each one is taken, and the boxes on the right.
// Tapping a box lights its line on the figure; tapping a line on the figure jumps to its box.
// Values are kept as typed text; parse with parseMeasure on save.
import { useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { MeasureField, Measurements } from "../../shared/garments";
import { fieldLabel, formatMeasure, garmentByKey, measureKey, parseMeasure } from "../../shared/garments";
import type { CustomerDetail } from "../../shared/schemas";

export type MeasureText = Partial<Record<MeasureField, string>>;

export function toText(m: Measurements): MeasureText {
  return Object.fromEntries(Object.entries(m).map(([k, v]) => [k, formatMeasure(v)]));
}

/** Text → numbers. Returns the fields that aren't numbers in `bad`. */
export function fromText(text: MeasureText, fields: readonly MeasureField[]) {
  const values: Measurements = {};
  const bad: MeasureField[] = [];
  for (const f of fields) {
    const raw = text[f] ?? "";
    if (!raw.trim()) continue;
    const n = parseMeasure(raw);
    if (n === null || n > 300) bad.push(f);
    else values[f] = n;
  }
  return { values, bad };
}

// Figure in a 120×240 box. A plain, clothed-looking outline: no body detail.
const BODY =
  "M54 30 L66 30 L66 38 Q86 40 92 48 L100 100 L104 132 L96 133 L88 104 L84 72 L80 90 L86 118 L84 150 L80 230 L66 230 " +
  "L62 150 L60 134 L58 150 L54 230 L40 230 L36 150 L34 118 L40 90 L36 72 L32 104 L24 133 L16 132 L20 100 L28 48 Q34 40 54 38 Z";

/** Where each measurement is drawn: a line ("M…") or a loop (ellipse cx cy rx ry). */
const MARKS: Record<MeasureField, { d?: string; loop?: [number, number, number, number] }> = {
  length: { d: "M73 42 L73 118" },
  shoulder: { d: "M29 45 L91 45" },
  upper_chest: { loop: [60, 51, 24, 3] },
  chest: { loop: [60, 62, 25, 4] },
  waist: { loop: [60, 86, 21, 3.5] },
  hip: { loop: [60, 114, 26, 4] },
  sleeve_length: { d: "M29 46 L19 130" },
  sleeve_round: { loop: [26, 70, 7, 2.5] },
  armhole: { loop: [34, 54, 4, 9] },
  front_neck: { d: "M60 38 L60 55" },
  back_neck: { d: "M64 36 L64 47" },
  back: { d: "M37 74 L83 74" },
  neck_round: { loop: [60, 35, 8, 2.5] },
  bottom_length: { d: "M88 90 L82 228" },
  bottom_waist: { loop: [60, 90, 20, 3.5] },
  seat: { loop: [60, 122, 27, 4] },
  thigh: { loop: [47, 140, 11, 3] },
  knee: { loop: [46, 182, 8, 3] },
  ankle: { loop: [47, 225, 7, 2.5] },
  inseam: { d: "M57 134 L55 228" },
};

function Mark({ f, on, onPick }: { f: MeasureField; on: boolean; onPick: () => void }) {
  const m = MARKS[f];
  const shape = (props: object): ReactNode =>
    m.d ? <path d={m.d} {...props} /> : <ellipse cx={m.loop![0]} cy={m.loop![1]} rx={m.loop![2]} ry={m.loop![3]} {...props} />;
  return (
    <g onClick={onPick} className="cursor-pointer">
      {/* Wide invisible stroke: an easy finger target. */}
      {shape({ stroke: "transparent", strokeWidth: 12, fill: "none" })}
      {shape({
        stroke: on ? "var(--color-brand)" : "#9ca3af",
        strokeWidth: on ? 3.5 : 1.5,
        strokeDasharray: on ? undefined : "3 3",
        fill: "none",
      })}
    </g>
  );
}

export function MeasureFigure({
  fields,
  active,
  onPick,
}: {
  fields: readonly MeasureField[];
  active: MeasureField | null;
  onPick: (f: MeasureField) => void;
}) {
  // Draw the active line last so it sits on top.
  const order = [...fields.filter((f) => f !== active), ...(active ? [active] : [])];
  return (
    <svg viewBox="0 0 120 240" className="h-auto w-full" aria-hidden="true">
      <circle cx="60" cy="17" r="12" fill="#f3f4f6" stroke="#9ca3af" />
      <path d={BODY} fill="#f3f4f6" stroke="#9ca3af" strokeLinejoin="round" />
      {order.map((f) => (
        <Mark key={f} f={f} on={f === active} onPick={() => onPick(f)} />
      ))}
    </svg>
  );
}

export function MeasureGrid({
  fields,
  value,
  onChange,
  bad = [],
  required = [],
  showMissing = false,
}: {
  fields: readonly MeasureField[];
  value: MeasureText;
  onChange: (v: MeasureText) => void;
  bad?: readonly MeasureField[];
  /** Must-fill fields get a red *. */
  required?: readonly MeasureField[];
  /** After a save attempt: empty must-fill boxes turn red. */
  showMissing?: boolean;
}) {
  const { t } = useTranslation();
  const [active, setActive] = useState<MeasureField | null>(null);
  const inputs = useRef<Partial<Record<MeasureField, HTMLInputElement | null>>>({});
  return (
    <div className="flex gap-3 md:gap-6">
      <div className="w-[34%] max-w-48 shrink-0 rounded-2xl bg-gray-50 p-2">
        <div className="sticky top-20">
          <MeasureFigure fields={fields} active={active} onPick={(f) => inputs.current[f]?.focus()} />
          {active && <p className="mt-1 text-center text-base font-semibold text-brand">{t(fieldLabel(active, fields))}</p>}
        </div>
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-2 md:grid md:grid-cols-2 md:content-start md:gap-x-6">
        {fields.map((f, i) => {
          const last = i === fields.length - 1;
          const req = required.includes(f);
          const missing = showMissing && req && !value[f]?.trim();
          const red = missing || bad.includes(f);
          return (
          <label key={f} className="flex items-center gap-2 border-b border-gray-100 pb-2">
            <span
              className={`min-w-0 flex-1 text-base leading-tight ${
                active === f ? "font-semibold text-brand" : missing ? "font-medium text-red-700" : req ? "text-ink" : "text-muted"
              }`}
            >
              {t(fieldLabel(f, fields))}
              {req && (
                <span className="ml-0.5 font-bold text-red-600" aria-hidden="true">
                  *
                </span>
              )}
            </span>
            <input
              ref={(el) => {
                inputs.current[f] = el;
              }}
              inputMode="decimal"
              enterKeyHint={last ? "done" : "next"}
              autoComplete="off"
              // Keyboard's Next/OK: straight to the next box (its old number selected, so typing replaces it).
              // The last box's Done closes the keyboard.
              onKeyDown={(e) => {
                if (e.key !== "Enter") return;
                e.preventDefault();
                const next = last ? null : inputs.current[fields[i + 1]];
                if (next) {
                  next.focus();
                  next.select();
                } else e.currentTarget.blur();
              }}
              value={value[f] ?? ""}
              onFocus={() => setActive(f)}
              onBlur={() => setActive((a) => (a === f ? null : a))}
              onChange={(e) => onChange({ ...value, [f]: e.target.value })}
              className={`h-12 w-20 shrink-0 rounded-xl border-2 px-2 text-center text-[22px] font-semibold outline-none focus:border-brand focus:ring-4 focus:ring-brand/10 ${
                red ? "border-red-600 bg-red-50" : value[f]?.trim() ? "border-brand/30 bg-brand-soft/50" : "border-gray-200 bg-white"
              }`}
              aria-invalid={red}
              aria-required={req}
            />
          </label>
          );
        })}
      </div>
    </div>
  );
}

/** Same values, ignoring key order. */
export function sameMeasures(a: Measurements, b: Measurements): boolean {
  const ka = Object.keys(a) as MeasureField[];
  return ka.length === Object.keys(b).length && ka.every((k) => a[k] === b[k]);
}

/**
 * The customer's saved numbers for one garment type. The older single set (from before per-garment saving)
 * fills any field the garment's own set doesn't have.
 */
export function savedMeasurements(c: CustomerDetail | null, garment: string, name?: string | null): Measurements {
  if (!c) return {};
  const fields = garmentByKey(garment)?.fields ?? [];
  const own = c.garmentMeasurements?.[measureKey(garment, name)] ?? {};
  const old = Object.fromEntries(fields.filter((f) => c.measurements[f] !== undefined).map((f) => [f, c.measurements[f]]));
  return { ...old, ...own };
}
