// Pop-up for choosing clothes. "add": pick all the clothes of an order at once, with how many of each
// (tap a picture = +1). "change": tap one picture to change one cloth's type.
// Phones: slides up from the bottom. Tablets and laptops: a dialog in the middle.
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { GARMENTS } from "../../shared/garments";
import { GarmentArt } from "./DesignArt";
import { Icon } from "./icons";
import { PrimaryButton } from "./ui";

export type GarmentPick = { garment: string; count: number };

export function GarmentSheet({
  mode,
  current,
  onDone,
  onClose,
}: {
  mode: "add" | "change";
  /** In "change" mode: the cloth's type now. */
  current?: string;
  onDone: (picks: GarmentPick[]) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [counts, setCounts] = useState<Record<string, number>>({});
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const bump = (key: string, by: number) => setCounts((c) => ({ ...c, [key]: Math.max(0, Math.min(99, (c[key] ?? 0) + by)) }));

  function tap(key: string) {
    if (mode === "change") onDone([{ garment: key, count: 1 }]);
    else bump(key, 1);
  }

  function done() {
    onDone(GARMENTS.filter((g) => counts[g.key]).map((g) => ({ garment: g.key, count: counts[g.key] })));
  }

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-ink/40 backdrop-blur-sm md:items-center md:p-6"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={mode === "add" ? t("orders.chooseClothes") : t("orders.changeGarment")}
    >
      <section
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-page shadow-2xl md:rounded-3xl"
      >
        <header className="flex items-start justify-between gap-2 px-5 pb-2 pt-4">
          <div>
            <h2 className="text-2xl font-bold tracking-tight">{mode === "add" ? t("orders.chooseClothes") : t("orders.changeGarment")}</h2>
            {mode === "add" && <p className="text-base text-muted">{t("orders.chooseHint")}</p>}
          </div>
          <button onClick={onClose} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full hover:bg-gray-200" aria-label={t("common.close")}>
            <Icon name="x" />
          </button>
        </header>

        <div className="grid grid-cols-2 gap-3 overflow-y-auto px-5 pb-4 pt-2 sm:grid-cols-3">
          {GARMENTS.map((g) => {
            const n = counts[g.key] ?? 0;
            const on = mode === "add" ? n > 0 : current === g.key;
            return (
              <div
                key={g.key}
                className={`flex flex-col overflow-hidden rounded-2xl border-2 bg-white transition-colors ${
                  on ? "border-brand bg-brand-soft" : "border-gray-200"
                }`}
              >
                <button type="button" onClick={() => tap(g.key)} className="flex min-h-28 flex-col items-center justify-center gap-1 p-2">
                  <GarmentArt garment={g.key} />
                  <span className={`text-lg leading-tight ${on ? "font-semibold text-brand-dark" : ""}`}>
                    {mode === "change" && on ? "✓ " : ""}
                    {t(`garments.${g.key}`)}
                  </span>
                </button>
                {mode === "add" && (
                  <div className="flex items-center justify-between border-t border-gray-200 bg-white/70">
                    <button
                      type="button"
                      onClick={() => bump(g.key, -1)}
                      disabled={!n}
                      className="h-12 w-14 text-2xl font-bold text-brand disabled:text-gray-300"
                      aria-label={`${t(`garments.${g.key}`)} -1`}
                    >
                      −
                    </button>
                    <span className="text-xl font-bold" aria-live="polite">
                      {n}
                    </span>
                    <button
                      type="button"
                      onClick={() => bump(g.key, 1)}
                      className="h-12 w-14 text-2xl font-bold text-brand"
                      aria-label={`${t(`garments.${g.key}`)} +1`}
                    >
                      +
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {mode === "add" && (
          <footer className="border-t border-gray-200 bg-white px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
            <PrimaryButton onClick={done} disabled={!total}>
              <Icon name="check" />
              {total ? t("orders.addN", { n: total }) : t("orders.chooseClothes")}
            </PrimaryButton>
          </footer>
        )}
      </section>
    </div>
  );
}
