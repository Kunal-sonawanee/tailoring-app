import type { InputHTMLAttributes, ReactNode } from "react";

/** Labelled text input. 48 px+ tall, 16 px text so phones don't zoom in. */
export function Field({
  label,
  error,
  ...input
}: { label: string; error?: string | null } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="block">
      <span className="mb-1 block text-lg font-medium">{label}</span>
      <input
        {...input}
        className={`h-14 w-full rounded-xl border-2 bg-white px-4 text-xl outline-none focus:border-brand ${
          error ? "border-red-600" : "border-gray-300"
        }`}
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
      className="h-14 w-full rounded-xl bg-brand text-xl font-semibold text-white active:bg-brand-dark disabled:opacity-60"
    >
      {children}
    </button>
  );
}

export function LinkButton({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="h-12 w-full text-lg font-medium text-brand underline">
      {children}
    </button>
  );
}

/** Two or more big chips; exactly one is selected. */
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
      <legend className="mb-1 text-lg font-medium">{label}</legend>
      <div className="flex gap-2">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            aria-pressed={value === o.value}
            onClick={() => onChange(o.value)}
            className={`h-12 min-w-20 flex-1 rounded-full border-2 px-4 text-lg ${
              value === o.value ? "border-brand bg-brand text-white" : "border-gray-300 bg-white"
            }`}
          >
            {value === o.value ? "✓ " : ""}
            {o.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export function FormError({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-lg text-red-800">
      {text}
    </p>
  );
}

export function Screen({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-5 px-4 py-6">
      <h1 className="text-2xl font-bold">{title}</h1>
      {children}
    </main>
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
      {label && <legend className="mb-1 text-base font-medium text-muted">{label}</legend>}
      <div className="flex flex-wrap gap-2">
        {options.map((o) => {
          const on = value === o.value;
          return (
            <button
              key={o.value}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(on && allowClear ? undefined : o.value)}
              className={`min-h-12 rounded-full border-2 px-4 text-lg ${
                on ? "border-brand bg-brand text-white" : "border-gray-300 bg-white"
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
  const btn = "h-12 w-14 rounded-xl border-2 border-gray-300 bg-white text-2xl font-bold disabled:opacity-40";
  return (
    <div className="flex items-center justify-between">
      <span className="text-lg font-medium">{label}</span>
      <div className="flex items-center gap-3">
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

/** White card with an optional heading. */
export function Card({ title, children, right }: { title?: string; children: ReactNode; right?: ReactNode }) {
  return (
    <section className="rounded-2xl bg-white p-4 shadow-sm">
      {(title || right) && (
        <div className="mb-3 flex items-center justify-between gap-2">
          {title && <h2 className="text-xl font-semibold">{title}</h2>}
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
      className={`flex min-h-12 items-center justify-center gap-2 rounded-xl border-2 border-gray-300 bg-white px-4 text-lg font-medium active:bg-gray-100 disabled:opacity-50 ${className}`}
    >
      {children}
    </button>
  );
}

export function Textarea({ label, ...rest }: { label: string } & React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <label className="block">
      <span className="mb-1 block text-lg font-medium">{label}</span>
      <textarea
        rows={2}
        {...rest}
        className="w-full rounded-xl border-2 border-gray-300 bg-white px-4 py-3 text-lg outline-none focus:border-brand"
      />
    </label>
  );
}
