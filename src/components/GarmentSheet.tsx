// Pop-up for choosing clothes. "add": pick all the clothes of an order at once, with how many of each
// (tap a picture = +1). "change": tap one picture to change one cloth's type.
// The shop's own cloth names (Settings, up to 3) are tiles of their own, already named.
// Phones: slides up from the bottom. Tablets and laptops: a dialog in the middle.
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { GARMENTS } from "../../shared/garments";
import { GarmentArt } from "./DesignArt";
import { Icon } from "./icons";
import { PrimaryButton } from "./ui";

/** `name`: set for one of the shop's own clothes (garment "custom"). */
export type GarmentPick = { garment: string; count: number; name?: string };

/** One tile: a built-in cloth, or the shop's own named cloth. */
type Tile = { id: string; garment: string; name?: string };

export function GarmentSheet({
  mode,
  current,
  currentName,
  keys,
  customNames = [],
  onDone,
  onClose,
}: {
  mode: "add" | "change";
  /** In "change" mode: the cloth's custom name now, if any. */
  currentName?: string | null;
  /** The clothes this shop shows (Settings → Clothes). */
  keys: readonly string[];
  /** The shop's own cloth names. */
  customNames?: readonly string[];
  /** In "change" mode: the cloth's type now. */
  current?: string;
  onDone: (picks: GarmentPick[]) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [counts, setCounts] = useState<Record<string, number>>({});
  // Built-in clothes, then the shop's own names, then plain "Custom" (type any name) last.
  const tiles: Tile[] = [
    ...GARMENTS.filter((g) => g.key !== "custom" && (keys.includes(g.key) || g.key === current)).map((g) => ({ id: g.key, garment: g.key })),
    ...customNames.map((name) => ({ id: `custom:${name}`, garment: "custom", name })),
    { id: "custom", garment: "custom" },
  ];
  // In "change" mode: which tile is the cloth now (a shop name, or plain Custom with any other name).
  const curName = current === "custom" ? customNames.find((n) => n.toLowerCase() === (currentName ?? "").trim().toLowerCase()) : undefined;
  const isCurrent = (x: Tile) => x.garment === current && x.name === curName;
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const bump = (key: string, by: number) => setCounts((c) => ({ ...c, [key]: Math.max(0, Math.min(99, (c[key] ?? 0) + by)) }));

  function tap(x: Tile) {
    if (mode === "change") onDone([{ garment: x.garment, count: 1, name: x.name }]);
    else bump(x.id, 1);
  }

  function done() {
    onDone(tiles.filter((x) => counts[x.id]).map((x) => ({ garment: x.garment, count: counts[x.id], name: x.name })));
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

        <div className="grid min-h-0 flex-1 auto-rows-max grid-cols-2 gap-3 overflow-y-auto px-5 pb-4 pt-2 sm:grid-cols-3">
          {tiles.map((g) => {
            const n = counts[g.id] ?? 0;
            const on = mode === "add" ? n > 0 : isCurrent(g);
            const label = g.name ?? t(`garments.${g.garment}`);
            return (
              <div
                key={g.id}
                className={`flex flex-col overflow-hidden rounded-2xl border-2 bg-white transition-colors ${
                  on ? "border-brand bg-brand-soft" : "border-gray-200"
                }`}
              >
                <button type="button" onClick={() => tap(g)} className="flex min-h-28 flex-col items-center justify-center gap-1 p-2">
                  <GarmentArt garment={g.garment} size={84} />
                  <span className={`text-lg leading-tight ${on ? "font-semibold text-brand-dark" : ""}`}>
                    {mode === "change" && on ? "✓ " : ""}
                    {label}
                  </span>
                </button>
                {mode === "add" && (
                  <div className="flex items-center justify-between border-t border-gray-200 bg-white/70">
                    <button
                      type="button"
                      onClick={() => bump(g.id, -1)}
                      disabled={!n}
                      className="h-12 w-14 text-2xl font-bold text-brand disabled:text-gray-300"
                      aria-label={`${label} -1`}
                    >
                      −
                    </button>
                    <span className="text-xl font-bold" aria-live="polite">
                      {n}
                    </span>
                    <button
                      type="button"
                      onClick={() => bump(g.id, 1)}
                      className="h-12 w-14 text-2xl font-bold text-brand"
                      aria-label={`${label} +1`}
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
