import type { GarmentType, Lang, Measurement } from "./schemas";
import { formatMeasure } from "./measure";

export function garmentLabel(g: Pick<GarmentType, "labelMr" | "labelHi" | "labelEn">, lang: Lang): string {
  return lang === "mr" ? g.labelMr : lang === "hi" ? g.labelHi : g.labelEn;
}

export function fieldLabel(f: { label_mr: string; label_hi: string; label_en: string }, lang: Lang): string {
  return lang === "mr" ? f.label_mr : lang === "hi" ? f.label_hi : f.label_en;
}

const NOTE_LABEL: Record<Lang, string> = { mr: "टीप", hi: "नोट", en: "Note" };

/** Plain text for sending one garment's measurements to the karigar. */
export function measurementShareText(opts: {
  shopName: string;
  customerName: string;
  customerNo: number;
  garment: GarmentType;
  measurement: Measurement;
  dateText: string;
  lang: Lang;
}): string {
  const { garment, measurement: m, lang } = opts;
  const lines = [
    `*${opts.shopName}*`,
    `${opts.customerName} (#${opts.customerNo})`,
    `${garmentLabel(garment, lang)} — ${opts.dateText}`,
    "",
  ];
  for (const f of garment.fields) {
    const v = m.values[f.key];
    if (v === undefined) continue;
    lines.push(`${fieldLabel(f, lang)}: ${formatMeasure(v)}`);
  }
  if (m.notes) lines.push("", `${NOTE_LABEL[lang]}: ${m.notes}`);
  return lines.join("\n");
}

/** wa.me link. Without a phone, WhatsApp asks who to send it to. */
export function waLink(text: string, phone?: string | null): string {
  return `https://wa.me/${phone ?? ""}?text=${encodeURIComponent(text)}`;
}
