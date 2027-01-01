// Built-in garment templates (spec: "Design templates"). Custom templates come in v2.
// Keys are stored in the database, so never rename them; labels live in src/locales/*.json
// (fields.<key>, garments.<key>, design.<option>, chips.<value>).

export const UPPER_FIELDS = [
  "length",
  "shoulder",
  "upper_chest",
  "chest",
  "waist",
  "hip",
  "sleeve_length",
  "sleeve_round",
  "armhole",
  "front_neck",
  "back_neck",
  "back",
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
/**
 * `required`: measurements the order form insists on before saving (the rest are optional).
 * A custom garment has none listed but needs at least one measurement.
 */
export type Garment = {
  key: string;
  area: Area;
  fields: readonly MeasureField[];
  required: readonly MeasureField[];
  design: readonly DesignOption[];
};

const YES_NO = ["yes", "no"] as const;
const SLEEVE = ["sleeveless", "cap", "short", "elbow", "three_quarter", "full", "puff", "bell"] as const;
const FRONT_NECK = ["round", "v", "u", "square", "boat", "sweetheart", "keyhole", "high", "halter"] as const;
const BACK_NECK = ["round", "deep_u", "v", "square", "boat", "keyhole", "dori", "button"] as const;

export const GARMENTS: readonly Garment[] = [
  {
    key: "blouse",
    area: "top",
    fields: ["length", "shoulder", "upper_chest", "chest", "waist", "sleeve_length", "sleeve_round", "armhole", "front_neck", "back_neck", "back"],
    required: ["length", "shoulder", "chest", "waist"],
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
    fields: ["length", "shoulder", "upper_chest", "chest", "waist", "hip", "sleeve_length", "sleeve_round", "armhole", "front_neck", "back"],
    required: ["length", "shoulder", "chest", "waist", "hip"],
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
    required: ["bottom_length", "bottom_waist"],
    design: [
      { key: "style", values: ["salwar", "churidar", "palazzo", "patiala", "dhoti", "pant"], art: "bottom" },
      { key: "waistband", values: ["nada", "elastic"], art: "waistband" },
    ],
  },
  {
    key: "pant",
    area: "bottom",
    fields: ["bottom_length", "bottom_waist", "seat", "thigh", "knee", "ankle", "inseam"],
    required: ["bottom_length", "bottom_waist", "seat"],
    design: [
      { key: "fit", values: ["regular", "slim", "loose"], art: "bottom" },
      { key: "pleats", values: YES_NO },
    ],
  },
  {
    key: "shirt",
    area: "top",
    fields: ["length", "shoulder", "chest", "waist", "sleeve_length", "sleeve_round", "neck_round"],
    required: ["length", "shoulder", "chest", "sleeve_length"],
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
    required: [],
    design: [
      { key: "front_neck", values: FRONT_NECK, art: "neck" },
      { key: "back_neck", values: BACK_NECK, art: "back" },
      { key: "sleeve", values: SLEEVE, art: "sleeve" },
    ],
  },
];

export const GARMENT_KEYS = GARMENTS.map((g) => g.key) as [string, ...string[]];

/** Quick choice at setup: who the shop stitches for. "custom" (own name) is always offered on top. */
export const GARMENT_GROUPS = {
  ladies: ["blouse", "kurti", "salwar"],
  gents: ["shirt", "pant"],
  both: ["blouse", "kurti", "salwar", "shirt", "pant"],
} as const;
export type GarmentGroup = keyof typeof GARMENT_GROUPS;

/** The clothes a shop shows when taking orders. Stored null = all. "custom" is always included. */
export function shopGarments(stored: readonly string[] | null | undefined): string[] {
  const on = new Set(stored?.length ? stored : GARMENT_KEYS);
  on.add("custom");
  return GARMENT_KEYS.filter((k) => on.has(k));
}

/** Which quick choice a shop's list matches, or null when it was picked garment by garment. */
export function groupOf(list: readonly string[]): GarmentGroup | null {
  const set = list.filter((k) => k !== "custom").sort().join();
  return (Object.keys(GARMENT_GROUPS) as GarmentGroup[]).find((g) => [...GARMENT_GROUPS[g]].sort().join() === set) ?? null;
}

/**
 * What a cloth still needs before the order can be saved: required measurements that are empty, and
 * `any` when it has no required list (custom) and no measurement at all.
 */
export function missingRequired(garment: string, filled: readonly string[]): { fields: MeasureField[]; any: boolean } {
  const g = garmentByKey(garment);
  if (!g) return { fields: [], any: false };
  return { fields: g.required.filter((f) => !filled.includes(f)), any: !g.required.length && !filled.length };
}

/**
 * Label key (fields.<…>) for a measurement. Clothes that take two chest measurements show "chest" as
 * "Lower chest"; its stored key stays "chest", so numbers saved before the split still show.
 */
export function fieldLabel(f: string, fields: readonly MeasureField[] = []): string {
  return `fields.${f === "chest" && fields.includes("upper_chest") ? "lower_chest" : f}`;
}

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

/** How many of its own cloth names a shop can keep (Settings → Clothes you stitch). */
export const MAX_SHOP_CUSTOM = 3;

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
  // Marathi digits → 0-9; "14,5" (keyboards with only a comma) → 14.5
  const s = raw
    .trim()
    .replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x0966))
    .replace(/^(\d+),(\d+)$/, "$1.$2");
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
