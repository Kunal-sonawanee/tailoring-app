// Shared building blocks. Every touch target is 48 px or more; body text 16 px+; inputs 20 px so phones don't zoom.
import type { InputHTMLAttributes, ReactNode } from "react";
import { useTranslation } from "react-i18next";

const inputBase =
  "w-full rounded-xl border-2 bg-white px-4 outline-none transition-colors placeholder:text-gray-400 focus:border-brand focus:ring-4 focus:ring-brand/10";

/** Labelled text input. */
export function Field({
  label,
  error,
  mark,
  ...input
}: { label: string; error?: string | null; /** Shows a red * after the label. */ mark?: boolean } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-lg font-medium">
        {label}
        {mark && <Req />}
      </span>
      <input
        {...input}
        className={`h-14 text-xl ${inputBase} ${error ? "border-red-600" : "border-gray-200"}`}
        aria-invalid={!!error}
      />
      {error && <span className="mt-1 block text-base text-red-700">{error}</span>}
    </label>
  );
}

export function PrimaryButton({
  children,
  busy,
  ...rest
}: { children: ReactNode; busy?: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...rest}
      disabled={busy || rest.disabled}
      className="flex h-14 w-full items-center justify-center gap-2 rounded-xl bg-brand text-xl font-semibold text-white shadow-lift transition-colors hover:bg-brand-dark active:bg-brand-dark disabled:opacity-60 disabled:shadow-none"
    >
      {busy && <span className="h-5 w-5 animate-spin rounded-full border-2 border-white/40 border-t-white" aria-hidden="true" />}
      {children}
    </button>
  );
}

export function LinkButton({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="h-12 w-full rounded-xl text-lg font-semibold text-brand hover:bg-brand-soft"
    >
      {children}
    </button>
  );
}

/** Segmented control: two or more options, exactly one selected. */
export function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-lg font-medium">{label}</legend>
      <div className="flex gap-1 rounded-2xl bg-gray-100 p-1">
        {options.map((o) => {
          const on = value === o.value;
          return (
            <button
              key={o.value}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(o.value)}
              className={`h-12 min-w-20 flex-1 rounded-xl px-4 text-lg transition-colors ${
                on ? "bg-white font-semibold text-brand shadow-card" : "text-muted hover:text-ink"
              }`}
            >
              {on ? "✓ " : ""}
              {o.label}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

/** Red * for a must-fill field. */
export function Req() {
  return (
    <span className="ml-0.5 font-bold text-red-600" aria-hidden="true">
      *
    </span>
  );
}

export function FormError({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <p role="alert" className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-lg text-red-800">
      <span aria-hidden="true" className="font-bold">!</span>
      {text}
    </p>
  );
}

/**
 * Sign-in style screens (login, sign-up, shop setup). Phones: a violet band with the app name on top of the form.
 * Tablets and laptops: the band becomes a panel on the left and the form sits in a card on the right.
 */
export function Screen({ title, children }: { title: string; children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <div className="min-h-dvh md:grid md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <aside className="relative overflow-hidden bg-gradient-to-br from-brand-dark via-brand to-fuchsia-700 px-6 pb-14 pt-8 text-white md:flex md:flex-col md:justify-between md:p-12">
        <Thread />
        <div className="relative flex items-center gap-3">
          <img src="/icons/icon.svg" alt="" className="h-12 w-12 rounded-2xl shadow-lg ring-2 ring-white/30" />
          <span className="text-xl font-bold">{t("app.name")}</span>
        </div>
        <p className="relative mt-6 max-w-sm text-2xl font-semibold leading-snug md:text-4xl">{t("app.tagline")}</p>
        <p className="relative mt-2 hidden text-lg text-white/80 md:block">{t("app.taglineSub")}</p>
      </aside>
      <main className="-mt-8 flex justify-center px-4 pb-10 md:mt-0 md:items-center md:px-10 md:py-12">
        <div className="relative flex w-full max-w-md flex-col gap-5 rounded-3xl bg-white p-5 shadow-card md:p-8">
          <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
          {children}
        </div>
      </main>
    </div>
  );
}

/** The gold thread from the app icon, as a soft decoration. */
function Thread() {
  return (
    <svg className="pointer-events-none absolute -bottom-6 -right-10 h-48 w-96 opacity-40 md:bottom-10 md:h-72 md:w-[36rem]" viewBox="0 0 400 200" aria-hidden="true">
      <path d="M10 150 C 60 60, 140 60, 190 120 S 320 190, 390 70" fill="none" stroke="var(--color-gold)" strokeWidth="6" strokeLinecap="round" strokeDasharray="2 14" />
    </svg>
  );
}

/** A row of chips; tapping the selected one again clears it (design choices are optional). */
export function ChipPicker({
  label,
  options,
  value,
  onChange,
  allowClear = true,
}: {
  label?: string;
  options: { value: string; label: string }[];
  value: string | undefined;
  onChange: (v: string | undefined) => void;
  allowClear?: boolean;
}) {
  return (
    <fieldset>
      {label && <legend className="mb-1.5 text-base font-medium text-muted">{label}</legend>}
      <div className="flex flex-wrap gap-2">
        {options.map((o) => {
          const on = value === o.value;
          return (
            <button
              key={o.value}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(on && allowClear ? undefined : o.value)}
              className={`min-h-12 rounded-full border px-4 text-lg transition-colors ${
                on
                  ? "border-brand bg-brand font-medium text-white shadow-lift"
                  : "border-gray-200 bg-white text-ink hover:border-brand/40 hover:bg-brand-soft"
              }`}
            >
              {on ? "✓ " : ""}
              {o.label}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

/** − 1 + stepper for quantity. */
export function Stepper({ label, value, onChange, min = 1, max = 99 }: {
  label: string;
  value: number;
  onChange: (n: number) => void;
  min?: number;
  max?: number;
}) {
  const btn =
    "h-12 w-14 rounded-xl bg-white text-2xl font-bold text-brand shadow-card hover:bg-brand-soft disabled:text-gray-300 disabled:shadow-none";
  return (
    <div className="flex items-center justify-between">
      <span className="text-lg font-medium">{label}</span>
      <div className="flex items-center gap-2 rounded-2xl bg-gray-100 p-1">
        <button type="button" className={btn} disabled={value <= min} onClick={() => onChange(value - 1)} aria-label="-1">
          −
        </button>
        <span className="w-10 text-center text-2xl font-semibold">{value}</span>
        <button type="button" className={btn} disabled={value >= max} onClick={() => onChange(value + 1)} aria-label="+1">
          +
        </button>
      </div>
    </div>
  );
}

/** A form step's number in a circle; a green tick once that step is filled in. */
export function StepBadge({ step, done }: { step: number; done?: boolean }) {
  return (
    <span
      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-base font-bold ${
        done ? "bg-green-600 text-white" : "bg-brand-soft text-brand"
      }`}
      aria-hidden="true"
    >
      {done ? (
        <svg viewBox="0 0 24 24" className="stitch-draw h-5 w-5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 12l5 5 9-10" />
        </svg>
      ) : (
        step
      )}
    </span>
  );
}

/** White card with an optional heading. Form steps pass `step` (and `done`) for a numbered badge. */
export function Card({
  title,
  children,
  right,
  step,
  done,
  id,
  alert,
}: {
  title?: string;
  children: ReactNode;
  right?: ReactNode;
  step?: number;
  done?: boolean;
  id?: string;
  /** Red border: something here still has to be filled in. */
  alert?: boolean;
}) {
  return (
    <section
      id={id}
      className={`seam scroll-mt-20 rounded-card border bg-white p-4 shadow-card md:p-5 ${alert ? "border-red-400" : "border-gray-200/70"}`}
    >
      {(title || right) && (
        <div className="mb-3 flex items-center justify-between gap-2">
          {title && (
            <h2 className="flex items-center gap-2 text-xl font-semibold tracking-tight">
              {step !== undefined && <StepBadge step={step} done={done} />}
              {title}
            </h2>
          )}
          {right}
        </div>
      )}
      {children}
    </section>
  );
}

/** Secondary button: icon + text, outlined. */
export function OutlineButton({
  children,
  className = "",
  ...rest
}: { children: ReactNode } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...rest}
      className={`flex min-h-12 items-center justify-center gap-2 rounded-xl border-2 border-gray-200 bg-white px-4 text-lg font-medium transition-colors hover:border-gray-300 hover:bg-gray-50 active:bg-gray-100 disabled:opacity-50 ${className}`}
    >
      {children}
    </button>
  );
}

export function Textarea({ label, ...rest }: { label: string } & React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-lg font-medium">{label}</span>
      <textarea rows={2} {...rest} className={`py-3 text-lg ${inputBase} border-gray-200`} />
    </label>
  );
}
