import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { en, type Dict, type DictKey } from "./en";
import { mr } from "./mr";
import { hi } from "./hi";
import { LANGS, type Lang } from "../../shared/lang";
import { TIME_ZONE } from "../../shared/dates";

const DICTS: Record<Lang, Dict> = { mr, hi, en };
const LOCALES: Record<Lang, string> = { mr: "mr-IN", hi: "hi-IN", en: "en-IN" };
const STORAGE_KEY = "lang";

export const LANG_NAMES: Record<Lang, string> = { mr: "मराठी", hi: "हिंदी", en: "English" };

function readStoredLang(): Lang | null {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    return LANGS.includes(v as Lang) ? (v as Lang) : null;
  } catch {
    return null;
  }
}

type I18n = {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: (key: DictKey, params?: Record<string, string | number>) => string;
  formatDate: (ms: number) => string;
};

const Ctx = createContext<I18n | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => readStoredLang() ?? "mr");

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    try {
      localStorage.setItem(STORAGE_KEY, l);
    } catch {
      /* private mode: language just won't be remembered */
    }
  }, []);

  const t = useCallback(
    (key: DictKey, params?: Record<string, string | number>) => {
      let s = DICTS[lang][key] ?? en[key];
      if (params) for (const [k, v] of Object.entries(params)) s = s.replaceAll(`{${k}}`, String(v));
      return s;
    },
    [lang],
  );

  // "-u-nu-latn" forces 0-9 digits even in Marathi/Hindi month names.
  const formatDate = useCallback(
    (ms: number) =>
      new Intl.DateTimeFormat(`${LOCALES[lang]}-u-nu-latn`, {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: TIME_ZONE,
      }).format(ms),
    [lang],
  );

  return <Ctx.Provider value={{ lang, setLang, t, formatDate }}>{children}</Ctx.Provider>;
}

export function useI18n(): I18n {
  const v = useContext(Ctx);
  if (!v) throw new Error("useI18n outside I18nProvider");
  return v;
}

/** True if the user has picked a language on this device (otherwise we use the shop default). */
export const hasStoredLang = () => readStoredLang() !== null;
