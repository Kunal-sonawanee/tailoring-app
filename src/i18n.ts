import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import mr from "./locales/mr.json";
import en from "./locales/en.json";

// Marathi by default. After login the shop's saved language wins (see App.tsx).
void i18n.use(initReactI18next).init({
  resources: { mr: { translation: mr }, en: { translation: en } },
  lng: "mr",
  fallbackLng: "mr",
  interpolation: { escapeValue: false }, // React already escapes
});

export default i18n;
