// The bill drawn as a picture (1080 px wide JPEG) in the browser: to share on WhatsApp as a photo and to
// save as a PDF (src/pdf.ts). Same content as the on-screen bill. Marathi uses the phone's own fonts.
import type { TFunction } from "i18next";
import type { OrderDetail } from "../shared/schemas";
import { formatDate } from "../shared/dates";
import { formatMoney } from "../shared/money";
import { formatPhone } from "../shared/phone";
import { billView, type BillShop } from "./invoice";
import { jpegToPdf } from "./pdf";

const W = 1080;
const PAD = 64;
const C = { brand: "#6d28d9", ink: "#1d1730", muted: "#625a73", line: "#e5e1ee", soft: "#f1eafd", gold: "#fdf3dc", green: "#166534" };
const FONT = `"Noto Sans Devanagari", "Noto Sans", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;

const font = (px: number, bold = false) => `${bold ? "700" : "400"} ${px}px ${FONT}`;

/** Splits text into lines that fit `max` pixels. */
function wrap(ctx: CanvasRenderingContext2D, text: string, max: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > max && line) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

async function loadImage(url: string): Promise<HTMLImageElement | null> {
  try {
    const img = new Image();
    img.src = url; // same origin (the shop's logo), so the canvas stays exportable
    await img.decode();
    return img;
  } catch {
    return null;
  }
}

export type BillFiles = { jpeg: Blob; pdf: Blob; width: number; height: number };

/** Draws the bill and returns it as a JPEG picture and as a one-page PDF. */
export async function billFiles(
  t: TFunction,
  o: OrderDetail,
  shop: BillShop & { logoUrl: string | null },
  date: string,
): Promise<BillFiles> {
  await document.fonts?.ready;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = 4000; // cut to size at the end
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, W, canvas.height);
  ctx.textBaseline = "alphabetic";
  const right = W - PAD;
  const text = (s: string, x: number, y: number, px: number, opts: { bold?: boolean; color?: string; align?: CanvasTextAlign } = {}) => {
    ctx.font = font(px, opts.bold);
    ctx.fillStyle = opts.color ?? C.ink;
    ctx.textAlign = opts.align ?? "left";
    ctx.fillText(s, x, y);
  };

  // ---- Header: logo, shop, "Bill #1001" ----
  let y = PAD;
  const logo = shop.logoUrl ? await loadImage(shop.logoUrl) : null;
  const L = 128;
  ctx.save();
  ctx.beginPath();
  ctx.arc(PAD + L / 2, y + L / 2, L / 2, 0, Math.PI * 2);
  ctx.clip();
  if (logo) ctx.drawImage(logo, PAD, y, L, L);
  else {
    ctx.fillStyle = C.soft;
    ctx.fillRect(PAD, y, L, L);
    text([...shop.name.trim()][0]?.toUpperCase() ?? "", PAD + L / 2, y + L / 2 + 22, 60, { bold: true, color: C.brand, align: "center" });
  }
  ctx.restore();

  const sx = PAD + L + 28;
  const titleW = 260;
  ctx.font = font(46, true);
  let hy = y + 48;
  for (const l of wrap(ctx, shop.name, right - titleW - sx)) {
    text(l, sx, hy, 46, { bold: true });
    hy += 56;
  }
  ctx.font = font(28);
  for (const l of shop.address ? wrap(ctx, shop.address, right - titleW - sx) : []) {
    text(l, sx, hy, 28, { color: C.muted });
    hy += 38;
  }
  text(`${t("invoice.phone")}: ${formatPhone(shop.phone)}`, sx, hy, 28, { color: C.muted });
  text(t("invoice.title").toUpperCase(), right, y + 48, 40, { bold: true, color: C.brand, align: "right" });
  text(`#${o.orderNo}`, right, y + 98, 36, { bold: true, align: "right" });
  y = Math.max(y + L, hy) + 32;
  ctx.fillStyle = C.brand;
  ctx.fillRect(PAD, y, W - 2 * PAD, 5);
  y += 64;

  // ---- Customer and dates ----
  text(t("invoice.customer"), PAD, y, 26, { color: C.muted });
  text(t("invoice.date"), right, y, 26, { color: C.muted, align: "right" });
  y += 46;
  text(o.customer.name, PAD, y, 36, { bold: true });
  text(formatDate(date), right, y, 34, { bold: true, align: "right" });
  y += 42;
  text(formatPhone(o.customer.phone), PAD, y, 28);
  text(`${t("invoice.orderDate")}: ${formatDate(o.createdAt)}`, right, y, 26, { color: C.muted, align: "right" });
  y += 56;

  // ---- Lines: No. | Item | Qty (| Rate | Amount when the lines have prices) ----
  const v = billView(t, o);
  const amountX = right - 24;
  const rateX = right - 230;
  const qtyX = v.priced ? right - 420 : right - 24;
  const itemX = PAD + 170;
  ctx.fillStyle = C.soft;
  ctx.beginPath();
  ctx.roundRect(PAD, y, W - 2 * PAD, 64, 14);
  ctx.fill();
  text(t("invoice.no"), PAD + 24, y + 42, 28, { bold: true });
  text(t("invoice.item"), itemX, y + 42, 28, { bold: true });
  text(t("invoice.qty"), qtyX, y + 42, 28, { bold: true, align: "right" });
  if (v.priced) {
    text(t("invoice.rate"), rateX, y + 42, 28, { bold: true, align: "right" });
    text(t("invoice.amount"), amountX, y + 42, 28, { bold: true, align: "right" });
  }
  y += 64;
  for (const r of v.rows) {
    ctx.font = font(32);
    const lines = wrap(ctx, r.text, qtyX - 80 - itemX);
    const h = 30 + lines.length * 42;
    if (r.no) text(r.no, PAD + 24, y + 50, 30, { bold: true, color: C.muted });
    lines.forEach((l, k) => text(l, itemX, y + 50 + k * 42, 32));
    text(String(r.qty), qtyX, y + 50, 32, { align: "right" });
    if (v.priced && r.rate !== null) {
      text(formatMoney(r.rate), rateX, y + 50, 30, { color: C.muted, align: "right" });
      text(formatMoney(r.amount ?? 0), amountX, y + 50, 32, { bold: true, align: "right" });
    }
    y += h;
    ctx.fillStyle = C.line;
    ctx.fillRect(PAD, y, W - 2 * PAD, 2);
  }
  y += 40;

  // ---- Money ----
  const boxX = right - 480;
  const row = (label: string, value: string) => {
    text(label, boxX, y + 36, 32);
    text(value, right, y + 36, 32, { bold: true, align: "right" });
    y += 56;
  };
  if (v.discount) {
    row(t("invoice.subtotal"), formatMoney(v.subtotal));
    row(t("invoice.discount"), `− ${formatMoney(v.discount)}`);
  }
  row(t("invoice.total"), formatMoney(v.total));
  row(t("invoice.advance"), `− ${formatMoney(v.advance)}`);
  ctx.fillStyle = C.gold;
  ctx.beginPath();
  ctx.roundRect(boxX - 20, y, right - boxX + 20, 76, 14);
  ctx.fill();
  text(t("orders.balance"), boxX, y + 50, 38, { bold: true });
  text(formatMoney(v.balance), right - 16, y + 50, 38, { bold: true, align: "right" });
  y += 76;

  if (v.paid) {
    y += 40;
    const label = `✓ ${t("invoice.paid")}`;
    ctx.font = font(34, true);
    const w = ctx.measureText(label).width + 48;
    ctx.strokeStyle = C.green;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(PAD, y, w, 66, 12);
    ctx.stroke();
    text(label, PAD + 24, y + 45, 34, { bold: true, color: C.green });
    y += 66;
  }

  if (v.note) {
    y += 40;
    ctx.font = font(28);
    for (const l of wrap(ctx, v.note, W - 2 * PAD)) {
      y += 38;
      text(l, PAD, y, 28, { color: C.muted });
    }
  }

  // ---- Footer ----
  y += 56;
  ctx.fillStyle = C.line;
  ctx.fillRect(PAD, y, W - 2 * PAD, 2);
  y += 64;
  text(t("invoice.thanks"), W / 2, y, 34, { bold: true, align: "center" });
  y += 44;
  text(t("app.name"), W / 2, y, 24, { color: C.muted, align: "center" });
  y += PAD;

  // Cut to the drawn height.
  const out = document.createElement("canvas");
  out.width = W;
  out.height = Math.ceil(y);
  out.getContext("2d")!.drawImage(canvas, 0, 0);
  const jpeg = await new Promise<Blob>((res, rej) => out.toBlob((b) => (b ? res(b) : rej(new Error("toBlob"))), "image/jpeg", 0.9));
  const pdf = new Blob([jpegToPdf(new Uint8Array(await jpeg.arrayBuffer()), out.width, out.height)], { type: "application/pdf" });
  return { jpeg, pdf, width: out.width, height: out.height };
}
