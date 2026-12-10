// "Clothes you stitch": three big choices (Ladies / Gents / Both) and, in Settings, one switch per cloth.
// Only these clothes show when taking an order. "Custom" (type any name) is always there; in Settings the shop
// can also keep up to 3 names of its own (Frock, Lehenga…), which show as ready tiles in the order form.
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { GARMENTS, GARMENT_GROUPS, MAX_CUSTOM_TEXT, MAX_SHOP_CUSTOM, groupOf, type GarmentGroup } from "../../shared/garments";
import { Icon } from "./icons";
import { GarmentArt } from "./DesignArt";

const GROUP_ART: Record<GarmentGroup, string[]> = { ladies: ["blouse", "kurti"], gents: ["shirt", "pant"], both: ["kurti", "shirt"] };

export function GarmentChooser({
  value,
  onChange,
  detailed = false,
  customNames,
  onCustomNames,
}: {
  /** Chosen garment keys ("custom" may be in it; it is always kept). */
  value: readonly string[];
  onChange: (list: string[]) => void;
  /** Also show one switch per cloth (Settings). */
  detailed?: boolean;
  /** The shop's own cloth names; with onCustomNames, a section to add / remove them (Settings). */
  customNames?: readonly string[];
  onCustomNames?: (names: string[]) => void;
}) {
  const { t } = useTranslation();
  const group = groupOf(value);
  const chosen = value.filter((k) => k !== "custom");
  const pickGroup = (g: GarmentGroup) => onChange([...GARMENT_GROUPS[g], "custom"]);
  const toggle = (key: string) => {
    const on = chosen.includes(key);
    if (on && chosen.length === 1) return; // keep at least one
    onChange([...(on ? chosen.filter((k) => k !== key) : [...chosen, key]), "custom"]);
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label={t("clothes.title")}>
        {(Object.keys(GARMENT_GROUPS) as GarmentGroup[]).map((g) => {
          const on = group === g;
          return (
            <button
              key={g}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => pickGroup(g)}
              className={`flex min-h-28 flex-col items-center justify-center gap-1 rounded-2xl border-2 p-2 transition-colors ${
                on ? "border-brand bg-brand-soft text-brand-dark" : "border-gray-200 bg-white hover:border-brand/40"
              }`}
            >
              <span className="flex h-16 items-center justify-center">
                {GROUP_ART[g].map((k, i) => (
                  <span key={k} className={i ? "-ml-4 mt-3" : "-mt-1"}>
                    <GarmentArt garment={k} size={52} />
                  </span>
                ))}
              </span>
              <span className={`text-lg leading-tight ${on ? "font-bold" : "font-medium"}`}>
                {on ? "✓ " : ""}
                {t(`clothes.${g}`)}
              </span>
            </button>
          );
        })}
      </div>

      {detailed && (
        <>
          <p className="text-base text-muted">{t("clothes.oneByOne")}</p>
          <div className="grid grid-cols-1 gap-2 min-[400px]:grid-cols-2 sm:grid-cols-3">
            {GARMENTS.filter((g) => g.key !== "custom").map((g) => {
              const on = chosen.includes(g.key);
              return (
                <button
                  key={g.key}
                  type="button"
                  role="switch"
                  aria-checked={on}
                  onClick={() => toggle(g.key)}
                  className={`flex min-h-14 items-center gap-2 rounded-xl border-2 px-2 text-left text-lg transition-colors ${
                    on ? "border-brand bg-brand-soft font-semibold text-brand-dark" : "border-gray-200 bg-white text-muted"
                  }`}
                >
                  <GarmentArt garment={g.key} size={44} />
                  <span className="min-w-0 flex-1 leading-tight">{t(`garments.${g.key}`)}</span>
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-2 text-sm font-bold ${
                      on ? "border-brand bg-brand text-white" : "border-gray-300 bg-white"
                    }`}
                    aria-hidden="true"
                  >
                    {on ? "✓" : ""}
                  </span>
                </button>
              );
            })}
          </div>
        </>
      )}
      {customNames && onCustomNames ? (
        <OwnClothes names={customNames} onChange={onCustomNames} />
      ) : (
        <p className="text-base text-muted">{t("clothes.customAlways")}</p>
      )}
    </div>
  );
}

/** Up to 3 cloth names of the shop's own. Each shows as its own tile when taking an order. */
function OwnClothes({ names, onChange }: { names: readonly string[]; onChange: (names: string[]) => void }) {
  const { t } = useTranslation();
  const [name, setName] = useState("");
  const clean = name.trim();
  const repeat = names.some((n) => n.toLowerCase() === clean.toLowerCase());
  const full = names.length >= MAX_SHOP_CUSTOM;
  const add = () => {
    if (!clean || repeat || full) return;
    onChange([...names, clean]);
    setName("");
  };

  return (
    <div className="flex flex-col gap-2 border-t border-gray-100 pt-3">
      <h3 className="text-lg font-semibold">
        {t("clothes.ownTitle")} <span className="text-base font-normal text-muted">({names.length}/{MAX_SHOP_CUSTOM})</span>
      </h3>
      <p className="text-base text-muted">{t("clothes.ownHint")}</p>
      {names.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {names.map((n) => (
            <li key={n} className="flex min-h-12 items-center gap-1 rounded-full border-2 border-brand bg-brand-soft pl-4 text-lg font-semibold text-brand-dark">
              {n}
              <button
                type="button"
                onClick={() => onChange(names.filter((x) => x !== n))}
                className="flex h-12 w-12 items-center justify-center rounded-full text-brand hover:bg-white/60"
                aria-label={`${t("staff.remove")} ${n}`}
              >
                <Icon name="x" size={18} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {full ? (
        <p className="text-base text-muted">{t("clothes.ownFull", { n: MAX_SHOP_CUSTOM })}</p>
      ) : (
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            add();
          }}
        >
          <input
            value={name}
            maxLength={MAX_CUSTOM_TEXT}
            onChange={(e) => setName(e.target.value)}
            placeholder={t("orders.customNamePlaceholder")}
            aria-label={t("clothes.ownTitle")}
            className="h-12 min-w-0 flex-1 rounded-xl border-2 border-gray-200 bg-white px-3 text-lg outline-none focus:border-brand focus:ring-4 focus:ring-brand/10"
          />
          <button
            type="submit"
            disabled={!clean || repeat}
            className="flex h-12 items-center gap-1 rounded-xl border-2 border-brand px-4 text-lg font-semibold text-brand disabled:opacity-40"
          >
            <Icon name="plus" size={18} />
            {t("common.add")}
          </button>
        </form>
      )}
      {repeat && clean && <p className="text-base text-red-700">{t("clothes.ownRepeat")}</p>}
      <p className="text-base text-muted">{t("clothes.customAlways")}</p>
    </div>
  );
}
