import { Languages } from "lucide-react";
import { LANG_NAMES, useI18n } from "../i18n";
import { LANGS } from "../../shared/lang";

export function LanguagePicker({ compact }: { compact?: boolean }) {
  const { lang, setLang, t } = useI18n();
  return (
    <div role="radiogroup" aria-label={t("language")} className={`flex gap-2 ${compact ? "" : "flex-col"}`}>
      {LANGS.map((l) => (
        <button
          key={l}
          type="button"
          role="radio"
          aria-checked={lang === l}
          onClick={() => setLang(l)}
          className={`inline-flex min-h-12 items-center gap-2 rounded-xl border-2 px-3 font-semibold ${
            lang === l ? "border-accent bg-accent-soft text-accent" : "border-line bg-card text-ink"
          } ${compact ? "text-base" : "text-lg"}`}
        >
          <Languages className="size-5 shrink-0" aria-hidden />
          <span>{LANG_NAMES[l]}</span>
        </button>
      ))}
    </div>
  );
}
