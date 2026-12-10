// One design option (e.g. Front neck) as a grid of pictures, plus "Own". One tap on "Own" opens the
// drawing pad; when the drawing is done the design gets a name by itself (ownDesignName in garmentText.ts), which the
// tailor may change later. Options without pictures (yes/no) are two big chips.
import { useTranslation } from "react-i18next";
import { MAX_CUSTOM_TEXT, type DesignOption } from "../../shared/garments";
import { DesignArt } from "./DesignArt";
import { ChipPicker } from "./ui";
import { Icon } from "./icons";

export function DesignPicker({
  option,
  value,
  onChange,
  onOwn,
  ownImage,
  onView,
}: {
  option: DesignOption;
  value: string | undefined;
  onChange: (v: string | undefined) => void;
  /** Opens the drawing pad for this option; the form names the design when the drawing is done. Without it (3D view) there is no "Own" tile. */
  onOwn?: () => void;
  /** The drawing for this option, if one was made: shown in the "Own" tile instead of the pen. */
  ownImage?: string;
  /** Opens the drawing full screen (tap on the "Own" tile once it has a drawing). */
  onView?: () => void;
}) {
  const { t } = useTranslation();
  const isOwn = value !== undefined && !option.values.includes(value);

  if (!option.art) {
    return (
      <ChipPicker
        label={t(`design.${option.key}`)}
        options={option.values.map((v) => ({ value: v, label: t(`chips.${v}`) }))}
        value={value}
        onChange={onChange}
      />
    );
  }

  const tile = (on: boolean) =>
    `flex min-h-24 flex-col items-center justify-start gap-0.5 rounded-xl border-2 p-1 text-ink transition-colors ${
      on ? "border-brand bg-brand-soft" : "border-gray-200 bg-white hover:border-brand/40"
    }`;

  return (
    <fieldset>
      <legend className="mb-1 text-lg font-medium">{t(`design.${option.key}`)}</legend>
      <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 lg:grid-cols-5 xl:grid-cols-6">
        {option.values.map((v) => {
          const on = value === v;
          return (
            <button
              key={v}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(on ? undefined : v)}
              className={tile(on)}
            >
              <DesignArt art={option.art} value={v} />
              <span className="text-sm leading-tight">
                {on ? "✓ " : ""}
                {t(`chips.${v}`)}
              </span>
            </button>
          );
        })}
        {/* One tap: straight to the drawing pad. With a drawing: the tile shows it, a tap opens it big. */}
        {onOwn && (
        <button
          type="button"
          aria-pressed={isOwn}
          onClick={isOwn && ownImage && onView ? onView : onOwn}
          className={tile(isOwn)}
        >
          {isOwn && ownImage ? (
            <span className="relative h-16 w-16">
              <img src={ownImage} alt="" className="h-16 w-16 rounded-lg border border-brand/30 bg-white object-cover" />
              <span className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full bg-brand text-white shadow">
                <Icon name="search" size={14} />
              </span>
            </span>
          ) : (
            <span className="flex h-16 w-16 items-center justify-center text-brand">
              <Icon name="pen" size={30} />
            </span>
          )}
          <span className="text-sm font-medium leading-tight">
            {isOwn ? "✓ " : ""}
            {t("orders.ownDesign")}
          </span>
        </button>
        )}
      </div>
      {isOwn && (
        <div className="mt-2 flex gap-2">
          <label className="flex h-12 min-w-0 flex-1 items-center gap-2 rounded-xl border-2 border-gray-200 bg-white px-3 focus-within:border-brand focus-within:ring-4 focus-within:ring-brand/10">
            <Icon name="edit" size={18} className="shrink-0 text-muted" />
            <input
              value={value}
              maxLength={MAX_CUSTOM_TEXT}
              aria-label={t("orders.ownDesignPlaceholder")}
              onChange={(e) => onChange(e.target.value.trim() ? e.target.value : undefined)}
              className="h-full min-w-0 flex-1 bg-transparent text-lg outline-none"
            />
          </label>
          {onOwn && (
            <button
              type="button"
              onClick={onOwn}
              className="flex h-12 items-center gap-1 rounded-xl border-2 border-brand px-3 text-lg font-medium text-brand"
            >
              <Icon name="pen" size={18} />
              {t("orders.drawAgain")}
            </button>
          )}
        </div>
      )}
    </fieldset>
  );
}
