// Built-in garment templates (spec: "Design templates"). Custom templates come in v2.
// Keys are stored in the database, so never rename them; labels live in src/locales/*.json
// (fields.<key>, garments.<key>, design.<option>, chips.<value>).

export const UPPER_FIELDS = [
  "length",
  "shoulder",
  "chest",
  "waist",
  "hip",
  "sleeve_length",
  "sleeve_round",
  "armhole",
  "front_neck",
  "back_neck",
  "neck_round",
] as const;

export const LOWER_FIELDS = ["bottom_length", "bottom_waist", "seat", "thigh", "knee", "ankle", "inseam"] as const;

export const ALL_FIELDS = [...UPPER_FIELDS, ...LOWER_FIELDS] as const;
export type MeasureField = (typeof ALL_FIELDS)[number];
export type Measurements = Partial<Record<MeasureField, number>>;

/**
 * A design option, e.g. "front_neck" with its common values. The tailor can also type a value of
 * their own ("custom"), so a value outside `values` is allowed and shown as typed.
 * `art` says which picture family draws the values (see src/components/DesignArt.tsx); yes/no options have none.
 */
export type DesignOption = { key: string; values: readonly string[]; art?: "neck" | "back" | "sleeve" | "fit" | "bottom" | "collar" | "pocket" | "waistband" };
/** Body part a garment covers, used by the 3D figure to colour and zoom. */
export type Area = "top" | "long_top" | "bottom";
export type Garment = { key: string; area: Area; fields: readonly MeasureField[]; design: readonly DesignOption[] };

const YES_NO = ["yes", "no"] as const;
const SLEEVE = ["sleeveless", "cap", "short", "elbow", "three_quarter", "full", "puff", "bell"] as const;
const FRONT_NECK = ["round", "v", "u", "square", "boat", "sweetheart", "keyhole", "high", "halter"] as const;
const BACK_NECK = ["round", "deep_u", "v", "square", "boat", "keyhole", "dori", "button"] as const;

export const GARMENTS: readonly Garment[] = [
  {
    key: "blouse",
    area: "top",
    fields: ["length", "shoulder", "chest", "waist", "sleeve_length", "sleeve_round", "armhole", "front_neck", "back_neck"],
    design: [
      { key: "front_neck", values: FRONT_NECK, art: "neck" },
      { key: "back_neck", values: BACK_NECK, art: "back" },
      { key: "sleeve", values: SLEEVE, art: "sleeve" },
      { key: "lining", values: YES_NO },
      { key: "padding", values: YES_NO },
    ],
  },
  {
    key: "kurti",
    area: "long_top",
    fields: ["length", "shoulder", "chest", "waist", "hip", "sleeve_length", "sleeve_round", "armhole", "front_neck"],
    design: [
      { key: "neck", values: ["round", "v", "u", "square", "boat", "collar", "mandarin", "keyhole"], art: "neck" },
      { key: "back_neck", values: BACK_NECK, art: "back" },
      { key: "sleeve", values: SLEEVE, art: "sleeve" },
      { key: "fit", values: ["straight", "a_line", "anarkali"], art: "fit" },
      { key: "side_slit", values: YES_NO },
      { key: "lining", values: YES_NO },
    ],
  },
  {
    key: "salwar",
    area: "bottom",
    fields: ["bottom_length", "bottom_waist", "seat", "thigh", "knee", "ankle"],
    design: [
      { key: "style", values: ["salwar", "churidar", "palazzo", "patiala", "dhoti", "pant"], art: "bottom" },
      { key: "waistband", values: ["nada", "elastic"], art: "waistband" },
    ],
  },
  {
    key: "pant",
    area: "bottom",
    fields: ["bottom_length", "bottom_waist", "seat", "thigh", "knee", "ankle", "inseam"],
    design: [
      { key: "fit", values: ["regular", "slim", "loose"], art: "bottom" },
      { key: "pleats", values: YES_NO },
    ],
  },
  {
    key: "shirt",
    area: "top",
    fields: ["length", "shoulder", "chest", "waist", "sleeve_length", "sleeve_round", "neck_round"],
    design: [
      { key: "collar", values: ["regular", "mandarin", "button_down"], art: "collar" },
      { key: "sleeve", values: ["half", "full"], art: "sleeve" },
      { key: "fit", values: ["regular", "slim"], art: "fit" },
      { key: "pocket", values: ["none", "one", "two"], art: "pocket" },
    ],
  },
  // The tailor types the garment's name (e.g. "Frock", "Lehenga"). Every field shows.
  {
    key: "custom",
    area: "top",
    fields: ALL_FIELDS,
    design: [
      { key: "front_neck", values: FRONT_NECK, art: "neck" },
      { key: "back_neck", values: BACK_NECK, art: "back" },
      { key: "sleeve", values: SLEEVE, art: "sleeve" },
    ],
  },
];

export const GARMENT_KEYS = GARMENTS.map((g) => g.key) as [string, ...string[]];

export function garmentByKey(key: string): Garment | undefined {
  return GARMENTS.find((g) => g.key === key);
}

/**
 * Key for a customer's saved measurements of one garment type: "blouse", "kurti"…, and for a custom
 * garment its name ("custom:frock"), so a frock's and a lehenga's numbers don't mix.
 */
export function measureKey(garment: string, name?: string | null): string {
  return garment === "custom" ? `custom:${(name ?? "").trim().toLowerCase()}` : garment;
}

/** The garment template behind a saved-measurements key ("custom:frock" → the Custom template). */
export function garmentOfKey(key: string): Garment | undefined {
  return garmentByKey(key.startsWith("custom:") ? "custom" : key);
}

/** Longest custom text (garment name or design value). */
export const MAX_CUSTOM_TEXT = 40;

/** Measurements are in 0.25 steps. Rounds to the nearest quarter. */
export function roundQuarter(n: number): number {
  return Math.round(n * 4) / 4;
}

/**
 * Reads what the tailor typed: "14", "14.5", "14½", "14 1/2", "14.25". Returns null if empty or not a number.
 * Rounded to 0.25.
 */
export function parseMeasure(raw: string): number | null {
  const s = raw.trim().replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x0966));
  if (!s) return null;
  const frac: Record<string, number> = { "¼": 0.25, "½": 0.5, "¾": 0.75 };
  const m = s.match(/^(\d+(?:\.\d+)?)?\s*(?:([¼½¾])|(\d)\/(\d))?$/);
  if (!m || (!m[1] && !m[2] && !m[3])) return null;
  let n = m[1] ? parseFloat(m[1]) : 0;
  if (m[2]) n += frac[m[2]];
  if (m[3]) n += Number(m[3]) / Number(m[4]);
  return Number.isFinite(n) ? roundQuarter(n) : null;
}

/** 14.5 → "14.5", 14 → "14", 14.25 → "14.25" */
export function formatMeasure(n: number | undefined): string {
  return n === undefined ? "" : String(n);
}
