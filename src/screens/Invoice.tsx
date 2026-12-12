// The bill for one order. Main action: send it on WhatsApp as a picture (the phone's share sheet → WhatsApp →
// the customer). Also: download it as a PDF, print it, or send it as a text message. The picture and PDF are
// drawn in the browser (src/billImage.ts); nothing goes to any other service. Only the white bill prints.
// "Edit bill": a price per cloth, extra charges (fall-pico, urgent…), discount, advance and a note. Saved with the
// order; the bill's total becomes the order's total.
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { BillInput, OrderDetail } from "../../shared/schemas";
import { MAX_BILL_LINES, MAX_BILL_TEXT, billTotals, currentBill, type Bill, type BillLine } from "../../shared/bill";
import { formatDate, todayIST } from "../../shared/dates";
import { formatMoney } from "../../shared/money";
import { formatPhone } from "../../shared/phone";
import { itemNo } from "../../shared/orders";
import { Page, Pending } from "../components/Page";
import { Card, FormError, OutlineButton, PrimaryButton, Textarea } from "../components/ui";
import { Icon } from "../components/icons";
import { ShopLogo } from "../components/LogoPicker";
import { ask } from "../components/Confirm";
import { billView, invoiceText } from "../invoice";
import { garmentName, newId } from "../garmentText";
import { waUrl } from "../whatsapp";
import { billFiles, type BillFiles } from "../billImage";
import { api, errorText } from "../api";
import { useApi, clearApiCache } from "../useApi";
import { useMe } from "../me";

export function Invoice({ id }: { id: string }) {
  const { t } = useTranslation();
  const { me } = useMe();
  const { data: o, error, reload, put } = useApi<OrderDetail>(`/orders/${id}`);
  const today = todayIST();
  const [editing, setEditing] = useState(false);
  // Drawn as soon as the order is here, so Share opens at once (phones only allow sharing right after a tap).
  const [files, setFiles] = useState<BillFiles | null>(null);
  const [note, setNote] = useState<string | null>(null);
  useEffect(() => {
    if (!o) return;
    let live = true;
    setFiles(null);
    billFiles(t, o, me.shop, today)
      .then((f) => live && setFiles(f))
      .catch(() => live && setNote(t("invoice.makeFailed")));
    return () => {
      live = false;
    };
  }, [o, t, me.shop, today]);

  if (!o) {
    return (
      <Page title={t("invoice.title")} back nav={false} narrow>
        <Pending error={error} onRetry={reload} />
      </Page>
    );
  }

  if (editing) {
    return (
      <Page title={`${t("invoice.edit")} #${o.orderNo}`} back nav={false} narrow>
        <BillEditor
          o={o}
          onCancel={() => setEditing(false)}
          onSaved={(d) => {
            put(d);
            clearApiCache();
            setEditing(false);
          }}
        />
      </Page>
    );
  }

  const fileName = `${t("invoice.title")}-${o.orderNo}`;
  const sendText = () => window.open(waUrl(o.customer.phone, invoiceText(t, o, me.shop, today)), "_blank", "noopener");

  function download(blob: Blob, name: string) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }

  /** Phone share sheet with the bill picture (pick WhatsApp, then the customer). Elsewhere: save it + open the chat. */
  async function sharePicture() {
    if (!files) return;
    setNote(null);
    const file = new File([files.jpeg], `${fileName}.jpg`, { type: "image/jpeg" });
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], text: t("invoice.caption", { no: o!.orderNo, shop: me.shop.name }) });
      } catch (e) {
        if ((e as Error).name !== "AbortError") setNote(t("invoice.shareFailed"));
      }
      return;
    }
    download(file, file.name);
    window.open(waUrl(o!.customer.phone, t("invoice.caption", { no: o!.orderNo, shop: me.shop.name })), "_blank", "noopener");
    setNote(t("invoice.attachHint"));
  }

  const v = billView(t, o);
  const canEdit = o.status !== "cancelled";

  return (
    <Page title={`${t("invoice.title")} #${o.orderNo}`} back nav={false} narrow>
      <div className="flex flex-col gap-3 print:hidden">
        <button
          type="button"
          onClick={sharePicture}
          disabled={!files}
          className="flex min-h-16 w-full items-center justify-center gap-2 rounded-xl bg-green-600 px-4 text-xl font-semibold text-white shadow-lift active:bg-green-700 disabled:opacity-60"
        >
          {files ? <Icon name="whatsapp" /> : <span className="h-5 w-5 animate-spin rounded-full border-2 border-white/40 border-t-white" aria-hidden="true" />}
          {t("invoice.sendPicture")}
        </button>
        <div className="grid grid-cols-3 gap-2">
          {canEdit && (
            <OutlineButton onClick={() => setEditing(true)} className="min-h-14 flex-col !gap-0.5 border-brand/60 px-1 text-base text-brand">
              <Icon name="edit" />
              {t("invoice.editShort")}
            </OutlineButton>
          )}
          <OutlineButton onClick={() => files && download(files.pdf, `${fileName}.pdf`)} disabled={!files} className="min-h-14 flex-col !gap-0.5 px-1 text-base">
            <Icon name="download" />
            PDF
          </OutlineButton>
          <OutlineButton onClick={() => window.print()} className="min-h-14 flex-col !gap-0.5 px-1 text-base">
            <Icon name="printer" />
            {t("invoice.printShort")}
          </OutlineButton>
        </div>
        <button type="button" onClick={sendText} className="flex h-12 items-center justify-center gap-2 text-lg text-green-800">
          <Icon name="whatsapp" size={18} />
          {t("invoice.sendText")}
        </button>
        {note && <p className="rounded-xl bg-gold-soft px-3 py-2 text-base text-amber-950">{note}</p>}
      </div>

      {/* The bill itself. Fixed light colours so it prints the same on any phone. */}
      <article className="invoice rounded-card border border-gray-200 bg-white p-5 text-[#1d1730] shadow-card md:p-8 print:rounded-none print:border-0 print:p-0 print:shadow-none">
        <header className="flex items-start gap-4 border-b-2 border-[#6d28d9] pb-4">
          <ShopLogo shop={me.shop} size={64} />
          <div className="min-w-0 flex-1">
            <h2 className="text-2xl font-bold leading-tight">{me.shop.name}</h2>
            {me.shop.address && <p className="text-base">{me.shop.address}</p>}
            <p className="text-base">
              {t("invoice.phone")}: {formatPhone(me.shop.phone)}
            </p>
          </div>
          <div className="text-right">
            <p className="text-xl font-bold uppercase tracking-wide text-[#6d28d9]">{t("invoice.title")}</p>
            <p className="text-lg font-semibold">#{o.orderNo}</p>
          </div>
        </header>

        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 py-4 text-base">
          <div>
            <dt className="text-[#625a73]">{t("invoice.customer")}</dt>
            <dd className="text-lg font-semibold">{o.customer.name}</dd>
            {o.customer.phone && <dd>{formatPhone(o.customer.phone)}</dd>}
          </div>
          <div className="text-right">
            <dt className="text-[#625a73]">{t("invoice.date")}</dt>
            <dd className="text-lg font-semibold">{formatDate(today)}</dd>
            <dt className="mt-1 text-[#625a73]">{t("invoice.orderDate")}</dt>
            <dd>{formatDate(o.createdAt)}</dd>
          </div>
        </dl>

        <table className="w-full border-collapse text-left text-lg">
          <thead>
            <tr className="bg-[#f1eafd] text-base">
              <th className="rounded-l-lg px-2 py-2 font-semibold">{t("invoice.no")}</th>
              <th className="px-2 py-2 font-semibold">{t("invoice.item")}</th>
              <th className={`px-2 py-2 text-right font-semibold ${v.priced ? "" : "rounded-r-lg"}`}>{t("invoice.qty")}</th>
              {v.priced && <th className="rounded-r-lg px-2 py-2 text-right font-semibold">{t("invoice.amount")}</th>}
            </tr>
          </thead>
          <tbody>
            {v.rows.map((r) => (
              <tr key={r.key} className="border-b border-[#e5e1ee] align-top">
                <td className="px-2 py-2 text-base font-semibold text-[#625a73]">{r.no ?? "+"}</td>
                <td className="px-2 py-2">
                  {r.text}
                  {v.priced && r.rate !== null && r.qty > 1 && (
                    <span className="block text-sm text-[#625a73]">
                      {r.qty} × {formatMoney(r.rate)}
                    </span>
                  )}
                </td>
                <td className="px-2 py-2 text-right">{r.qty}</td>
                {v.priced && <td className="px-2 py-2 text-right font-semibold">{r.amount !== null ? formatMoney(r.amount) : ""}</td>}
              </tr>
            ))}
          </tbody>
        </table>

        <div className="mt-4 flex justify-end">
          <dl className="w-full max-w-xs text-lg">
            {v.discount > 0 && (
              <>
                <div className="flex justify-between py-1">
                  <dt>{t("invoice.subtotal")}</dt>
                  <dd className="font-semibold">{formatMoney(v.subtotal)}</dd>
                </div>
                <div className="flex justify-between py-1">
                  <dt>{t("invoice.discount")}</dt>
                  <dd className="font-semibold">− {formatMoney(v.discount)}</dd>
                </div>
              </>
            )}
            <div className="flex justify-between py-1">
              <dt>{t("invoice.total")}</dt>
              <dd className="font-semibold">{formatMoney(v.total)}</dd>
            </div>
            <div className="flex justify-between py-1">
              <dt>{t("invoice.advance")}</dt>
              <dd className="font-semibold">− {formatMoney(v.advance)}</dd>
            </div>
            <div className="mt-1 flex justify-between rounded-lg bg-[#fdf3dc] px-3 py-2 text-xl font-bold">
              <dt>{t("orders.balance")}</dt>
              <dd>{formatMoney(v.balance)}</dd>
            </div>
          </dl>
        </div>

        {v.paid && (
          <p className="mt-4 inline-flex items-center gap-2 rounded-lg border-2 border-green-700 px-3 py-1 text-lg font-bold text-green-800">
            <Icon name="check" />
            {t("invoice.paid")}
          </p>
        )}
        {v.note && <p className="mt-4 whitespace-pre-wrap text-base text-[#625a73]">{v.note}</p>}

        <footer className="mt-6 border-t border-[#e5e1ee] pt-3 text-center text-base text-[#625a73]">
          <p className="text-lg font-semibold text-[#1d1730]">{t("invoice.thanks")}</p>
          <p className="mt-1 text-sm">{t("app.name")}</p>
        </footer>
      </article>
    </Page>
  );
}

/** A line while editing: numbers stay as typed text until Save. */
type EditLine = { id: string; itemId: string | null; text: string; qty: number; rate: string };

/** Text in a money box → whole rupees, null when empty, NaN when not a number. */
function rupees(s: string): number | null {
  const d = s.replace(/[,\s₹]/g, "");
  if (!d) return null;
  return /^\d+$/.test(d) ? Number(d) : NaN;
}

/** Quick extra charges a tailor adds often (labels in locales: invoice.charges.*). */
const QUICK_CHARGES = ["fall_pico", "lining", "padding", "urgent", "alteration"] as const;

function BillEditor({ o, onSaved, onCancel }: { o: OrderDetail; onSaved: (d: OrderDetail) => void; onCancel: () => void }) {
  const { t } = useTranslation();
  const start = currentBill(o);
  const [lines, setLines] = useState<EditLine[]>(() =>
    start.lines.map((l) => ({ id: l.id, itemId: l.itemId, text: l.text ?? "", qty: l.qty, rate: l.rate?.toString() ?? "" })),
  );
  const [discount, setDiscount] = useState(start.discount ? String(start.discount) : "");
  const [subtotal, setSubtotal] = useState(start.subtotal?.toString() ?? "");
  const [advance, setAdvance] = useState(o.advanceAmount?.toString() ?? "");
  const [note, setNote] = useState(start.note ?? "");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [initial] = useState(() => JSON.stringify([lines, discount, subtotal, advance, note]));
  const dirty = JSON.stringify([lines, discount, subtotal, advance, note]) !== initial;

  const itemOf = (l: EditLine) => (l.itemId ? o.items.find((i) => i.id === l.itemId) : undefined);
  const update = (id: string, change: Partial<EditLine>) => setLines((all) => all.map((l) => (l.id === id ? { ...l, ...change } : l)));
  const addCharge = (text = "") => {
    if (lines.length >= MAX_BILL_LINES) return;
    const id = `x-${newId()}`;
    setLines((all) => [...all, { id, itemId: null, text, qty: 1, rate: "" }]);
    if (!text) setTimeout(() => document.getElementById(`line-${id}`)?.focus(), 50);
  };

  // Live numbers, from what is typed so far.
  const asBill = (): Bill => ({
    lines: lines.map<BillLine>((l) => ({ id: l.id, itemId: l.itemId, text: l.text.trim() || null, qty: l.qty, rate: rupees(l.rate) })),
    discount: rupees(discount) ?? 0,
    note: note.trim() || null,
    subtotal: rupees(subtotal),
  });
  const bill = asBill();
  const priced = bill.lines.some((l) => l.rate !== null);
  const badNumber = [...bill.lines.map((l) => l.rate), bill.discount, bill.subtotal, rupees(advance)].some((n) => Number.isNaN(n));
  const totals = badNumber ? null : billTotals(bill);
  const adv = rupees(advance);
  const balance = totals && adv !== null && !Number.isNaN(adv) ? totals.total - adv : totals?.total ?? null;

  async function cancel() {
    if (dirty && !(await ask({ title: t("invoice.confirmDiscard"), ok: t("orders.leave"), danger: true }))) return;
    onCancel();
  }

  async function save() {
    setErr(null);
    if (badNumber || !totals) return setErr(t("error.measure"));
    if (lines.some((l) => !l.itemId && !l.text.trim())) return setErr(t("invoice.chargeName"));
    if (bill.discount > totals.subtotal) return setErr(t("invoice.discountTooBig"));
    if (adv !== null && adv > totals.total) return setErr(t("error.advance_over_total"));
    const body: BillInput = { ...bill, advance: adv, baseUpdatedAt: o.updatedAt };
    setBusy(true);
    try {
      onSaved(await api<OrderDetail>("PUT", `/orders/${o.id}/bill`, body));
    } catch (e) {
      setErr(t(...errorText(e)));
    } finally {
      setBusy(false);
    }
  }

  const money = "h-12 w-full rounded-xl border-2 border-gray-200 bg-white px-3 text-right text-xl font-semibold outline-none focus:border-brand focus:ring-4 focus:ring-brand/10";
  const stepBtn = "h-12 w-11 text-2xl font-bold text-brand disabled:text-gray-300";

  return (
    <div className="flex flex-col gap-4">
      <Card title={t("invoice.linesTitle")}>
        <p className="mb-3 text-base text-muted">{t("invoice.linesHint")}</p>
        <ul className="flex flex-col gap-3">
          {lines.map((l) => {
            const item = itemOf(l);
            const amount = rupees(l.rate);
            return (
              <li key={l.id} className="flex flex-col gap-2 rounded-xl border border-gray-200 bg-gray-50/60 p-3">
                <div className="flex items-center gap-2">
                  <span
                    className={`flex h-10 min-w-10 shrink-0 items-center justify-center rounded-lg px-1.5 text-sm font-bold ${
                      item ? "bg-brand text-white" : "bg-gold-soft text-amber-900"
                    }`}
                  >
                    {item ? itemNo(o.orderNo, item.letter) : "+"}
                  </span>
                  <input
                    id={`line-${l.id}`}
                    value={l.text}
                    maxLength={MAX_BILL_TEXT}
                    onChange={(e) => update(l.id, { text: e.target.value })}
                    placeholder={item ? garmentName(t, item) : t("invoice.chargePlaceholder")}
                    aria-label={t("invoice.item")}
                    className={`h-12 min-w-0 flex-1 rounded-xl border-2 bg-white px-3 text-lg outline-none focus:border-brand ${
                      !item && !l.text.trim() ? "border-amber-300" : "border-gray-200"
                    }`}
                  />
                  {!item && (
                    <button
                      type="button"
                      onClick={() => setLines((all) => all.filter((x) => x.id !== l.id))}
                      className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-red-700 hover:bg-red-50"
                      aria-label={t("orders.removeGarment")}
                    >
                      <Icon name="trash" size={20} />
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <div className="flex items-center rounded-xl bg-white shadow-card" aria-label={t("invoice.qty")}>
                    <button type="button" className={stepBtn} disabled={l.qty <= 1} onClick={() => update(l.id, { qty: l.qty - 1 })} aria-label="-1">
                      −
                    </button>
                    <span className="w-7 text-center text-xl font-semibold">{l.qty}</span>
                    <button type="button" className={stepBtn} disabled={l.qty >= 99} onClick={() => update(l.id, { qty: l.qty + 1 })} aria-label="+1">
                      +
                    </button>
                  </div>
                  <span className="text-lg text-muted">×</span>
                  <label className="min-w-0 flex-1">
                    <span className="sr-only">{t("invoice.rate")}</span>
                    <input
                      inputMode="numeric"
                      value={l.rate}
                      onChange={(e) => update(l.id, { rate: e.target.value })}
                      placeholder={`₹ ${t("invoice.rate")}`}
                      className={`${money} ${Number.isNaN(amount) ? "!border-red-600" : ""}`}
                    />
                  </label>
                </div>
                {amount !== null && !Number.isNaN(amount) && (
                  <p className="text-right text-lg font-semibold">= {formatMoney(amount * l.qty)}</p>
                )}
              </li>
            );
          })}
        </ul>

        {lines.length < MAX_BILL_LINES && (
          <div className="mt-3 flex flex-col gap-2">
            <OutlineButton onClick={() => addCharge()} className="min-h-14 border-dashed !border-brand/50 bg-brand-soft/40 text-brand">
              <Icon name="plus" />
              {t("invoice.addCharge")}
            </OutlineButton>
            <div className="flex flex-wrap gap-2">
              {QUICK_CHARGES.map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => addCharge(t(`invoice.charges.${k}`))}
                  className="min-h-12 rounded-full border border-gray-200 bg-white px-4 text-base hover:border-brand/40 hover:bg-brand-soft"
                >
                  + {t(`invoice.charges.${k}`)}
                </button>
              ))}
            </div>
          </div>
        )}
      </Card>

      <Card title={t("invoice.moneyTitle")}>
        <div className="flex flex-col gap-3">
          {/* Without prices on the lines, the bill has one total for everything. */}
          {!priced && (
            <label className="flex items-center gap-3">
              <span className="flex-1 text-lg font-medium">
                {t("invoice.total")}
                <span className="block text-sm font-normal text-muted">{t("invoice.oneTotalHint")}</span>
              </span>
              <input inputMode="numeric" value={subtotal} onChange={(e) => setSubtotal(e.target.value)} className={`${money} !w-36`} placeholder="₹" />
            </label>
          )}
          <label className="flex items-center gap-3">
            <span className="flex-1 text-lg font-medium">{t("invoice.discount")}</span>
            <input inputMode="numeric" value={discount} onChange={(e) => setDiscount(e.target.value)} className={`${money} !w-36`} placeholder="₹ 0" />
          </label>
          <label className="flex items-center gap-3">
            <span className="flex-1 text-lg font-medium">{t("invoice.advance")}</span>
            <input inputMode="numeric" value={advance} onChange={(e) => setAdvance(e.target.value)} className={`${money} !w-36`} placeholder="₹ 0" />
          </label>
        </div>

        {/* Live summary */}
        {totals && (
          <dl className="mt-4 flex flex-col gap-1 rounded-xl bg-gray-50 p-3 text-lg">
            {bill.discount > 0 && (
              <div className="flex justify-between">
                <dt className="text-muted">{t("invoice.subtotal")}</dt>
                <dd>{formatMoney(totals.subtotal)}</dd>
              </div>
            )}
            <div className="flex justify-between">
              <dt className="text-muted">{t("invoice.total")}</dt>
              <dd className="font-semibold">{formatMoney(totals.total)}</dd>
            </div>
            {balance !== null && (
              <div className={`flex justify-between rounded-lg px-2 py-1 text-xl font-bold ${balance < 0 ? "bg-red-50 text-red-800" : "bg-gold-soft"}`}>
                <dt>{t("orders.balance")}</dt>
                <dd>{formatMoney(balance)}</dd>
              </div>
            )}
          </dl>
        )}
      </Card>

      <Card>
        <Textarea label={t("invoice.noteLabel")} placeholder={t("invoice.notePlaceholder")} value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} />
      </Card>

      <p className="text-base text-muted">{t("invoice.savesToOrder")}</p>
      <FormError text={err} />
      <div className="grid grid-cols-[1fr_2fr] gap-3">
        <OutlineButton onClick={cancel} className="min-h-14">
          {t("invoice.cancelEdit")}
        </OutlineButton>
        <PrimaryButton busy={busy} onClick={save}>
          <Icon name="check" />
          {t("invoice.saveBill")}
        </PrimaryButton>
      </div>
    </div>
  );
}
