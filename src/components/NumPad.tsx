import { Delete, ArrowDown, Check } from "lucide-react";
import type { LucideIcon } from "lucide-react";

export type PadKey = "0" | "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9" | "." | "¼" | "½" | "¾";

type Props = {
  onKey: (k: PadKey) => void;
  onBackspace: () => void;
  /** Bottom-right key: "Next" for measurements, "Open" for PIN. */
  action: { label: string; icon?: LucideIcon; onPress: () => void; disabled?: boolean };
  /** PIN pad has no "." and no fractions. */
  digitsOnly?: boolean;
};

const keyCls =
  "flex min-h-14 select-none items-center justify-center rounded-xl text-2xl font-semibold num active:scale-95 transition-transform";

/**
 * Our own keypad instead of the phone keyboard: same layout on every Android phone,
 * big keys, and ¼ ½ ¾ in one tap (Gboard/Samsung decimal keyboards have no "/" or "½").
 */
export function NumPad({ onKey, onBackspace, action, digitsOnly }: Props) {
  const ActionIcon = action.icon ?? (digitsOnly ? Check : ArrowDown);
  const k = (key: PadKey, extra = "") => (
    <button
      key={key}
      type="button"
      className={`${keyCls} bg-card border border-line active:bg-line ${extra}`}
      onClick={() => onKey(key)}
      aria-label={key}
    >
      {key}
    </button>
  );
  const back = (
    <button
      type="button"
      className={`${keyCls} bg-card border border-line active:bg-line`}
      onClick={onBackspace}
      aria-label="⌫"
    >
      <Delete className="size-7" aria-hidden />
    </button>
  );
  const act = (
    <button
      type="button"
      disabled={action.disabled}
      className={`${keyCls} gap-1 bg-accent text-white text-lg disabled:opacity-40 active:bg-accent-dark`}
      onClick={action.onPress}
    >
      <ActionIcon className="size-6 shrink-0" aria-hidden />
      <span className="truncate">{action.label}</span>
    </button>
  );

  if (digitsOnly) {
    return (
      <div className="grid grid-cols-3 gap-2">
        {(["1", "2", "3", "4", "5", "6", "7", "8", "9"] as const).map((d) => k(d))}
        {back}
        {k("0")}
        {act}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-4 gap-1.5">
      {k("1")}
      {k("2")}
      {k("3")}
      {k("¼", "text-accent")}
      {k("4")}
      {k("5")}
      {k("6")}
      {k("½", "text-accent")}
      {k("7")}
      {k("8")}
      {k("9")}
      {k("¾", "text-accent")}
      {k(".")}
      {k("0")}
      {back}
      {act}
    </div>
  );
}
