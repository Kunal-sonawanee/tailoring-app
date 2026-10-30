export const LANGS = ["mr", "hi", "en"] as const;
export type Lang = (typeof LANGS)[number];
