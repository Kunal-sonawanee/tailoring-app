// One design option (e.g. Front neck) as a grid of pictures, plus "Own": the tailor types a name
// and can draw it. Options without pictures (yes/no) are two big chips.
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { MAX_CUSTOM_TEXT, type DesignOption } from "../../shared/garments";
import { DesignArt } from "./DesignArt";
import { ChipPicker } from "./ui";
import { Icon } from "./icons";

export function DesignPicker({
  option,
  value,
  onChange,
  onDraw,
}: {
  option: DesignOption;
  value: string | undefined;
  onChange: (v: string | undefined) => void;
  /** Opens the drawing pad for this garment. */
  onDraw?: () => void;
}) {
  const { t } = useTranslation();
  const isOwn = value !== undefined && !option.values.includes(value);
  const [ownOpen, setOwnOpen] = useState(isOwn);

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
              onClick={() => {
                setOwnOpen(false);
                onChange(on ? undefined : v);
              }}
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
        <button
          type="button"
          aria-pressed={isOwn || ownOpen}
          onClick={() => setOwnOpen(true)}
          className={tile(isOwn || ownOpen)}
        >
          <span className="flex h-16 w-16 items-center justify-center">
            <Icon name="edit" size={30} />
          </span>
          <span className="text-sm leading-tight">{t("orders.ownDesign")}</span>
        </button>
      </div>
      {ownOpen && (
        <div className="mt-2 flex gap-2">
          <input
            autoFocus={!isOwn}
            value={isOwn ? value : ""}
            maxLength={MAX_CUSTOM_TEXT}
            placeholder={t("orders.ownDesignPlaceholder")}
            onChange={(e) => onChange(e.target.value.trim() ? e.target.value : undefined)}
            className="h-12 min-w-0 flex-1 rounded-xl border-2 border-gray-200 bg-white px-3 text-lg outline-none focus:border-brand focus:ring-4 focus:ring-brand/10"
          />
          {onDraw && (
            <button
              type="button"
              onClick={onDraw}
              className="flex h-12 items-center gap-1 rounded-xl border-2 border-brand px-3 text-lg font-medium text-brand"
            >
              <Icon name="pen" size={18} />
              {t("orders.draw")}
            </button>
          )}
        </div>
      )}
    </fieldset>
  );
}
