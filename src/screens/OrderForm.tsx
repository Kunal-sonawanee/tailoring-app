// New order (or edit). One order can hold several clothes (e.g. 2 blouses and a kurti), chosen together in one
// pop-up. Each cloth gets a letter (1001A, 1001B…) and a card that opens one at a time: design, measurements,
// sketch, fabric photo and who stitches it. Due date, money and notes are for the whole order.
// Measurements typed here are saved to the customer automatically, per garment type (blouse, kurti…).
import { lazy, Suspense, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { CustomerDetail, OrderCreate, OrderDetail, OrderItem, OrderItemInput, OrderPatch, Staff } from "../../shared/schemas";
import { MAX_PHOTOS } from "../../shared/schemas";
import { garmentByKey, MAX_CUSTOM_TEXT, type MeasureField } from "../../shared/garments";
import { addDays, formatDate, isValidDate, todayIST } from "../../shared/dates";
import { assignLetters, itemNo } from "../../shared/orders";
import { formatMoney } from "../../shared/money";
import { formatPhone } from "../../shared/phone";
import { api, errorText, uploadPhoto } from "../api";
import { compressPhoto, PhotoTooBig } from "../compress";
import { Page, Pending } from "../components/Page";
import { Card, ChipPicker, Field, FormError, OutlineButton, PrimaryButton, Stepper, Textarea } from "../components/ui";
import { Icon } from "../components/icons";
import { MeasureGrid, fromText, savedMeasurements, toText, type MeasureText } from "../components/MeasureGrid";
import { DesignPicker } from "../components/DesignPicker";
import { GarmentArt } from "../components/DesignArt";
import { DrawPad } from "../components/DrawPad";
import { GarmentSheet, type GarmentPick } from "../components/GarmentSheet";
import { AddPhotoButton, Thumbs, type PendingPhoto } from "../components/Photos";
import { Reveal } from "../components/Reveal";
import { CustomerList, SearchBox } from "./Customers";
import { CustomerFormBody } from "./CustomerForm";
import { garmentName, newId } from "../garmentText";
import { useApi, clearApiCache } from "../useApi";
import { navigate, goBack } from "../router";
import { useMe } from "../me";

const Figure3D = lazy(() => import("../three/Figure3D"));

/** One cloth while the form is open. Measurements stay as typed text until save. */
type Draft = {
  id: string;
  /** Letter already given by the server (editing); new clothes get theirs on save. */
  letter: string | null;
  garment: string;
  name: string;
  quantity: number;
  design: Record<string, string>;
  staffId: string | null;
  text: MeasureText;
  photos: PendingPhoto[];
  bad: MeasureField[];
};

function draftFrom(i: OrderItem): Draft {
  return {
    id: i.id,
    letter: i.letter,
    garment: i.garment,
    name: i.name ?? "",
    quantity: i.quantity,
    design: i.design,
    staffId: i.staffId,
    text: toText(i.measurements),
    photos: [],
    bad: [],
  };
}

/** Fills empty boxes of this cloth from the customer's saved measurements. */
function prefill(d: Draft, c: CustomerDetail | null): MeasureText {
  const saved = savedMeasurements(c, d.garment, d.name);
  const fields = garmentByKey(d.garment)?.fields ?? [];
  const next: MeasureText = { ...d.text };
  for (const f of fields) if (!next[f]?.trim() && saved[f] !== undefined) next[f] = String(saved[f]);
  return next;
}

/** Text in a money box → whole rupees, or null when empty. NaN when not a number. */
function rupees(s: string): number | null {
  const d = s.replace(/[,\s₹]/g, "");
  if (!d) return null;
  return /^\d+$/.test(d) ? Number(d) : NaN;
}

export function NewOrder({ customerId }: { customerId: string | null }) {
  const { t } = useTranslation();
  const { data: customer, error, reload } = useApi<CustomerDetail>(customerId ? `/customers/${customerId}` : null);
  return (
    <Page title={t("orders.new")} back nav={false}>
      {customerId && !customer ? <Pending error={error} onRetry={reload} /> : <OrderFormBody initialCustomer={customer ?? null} />}
    </Page>
  );
}

export function EditOrder({ id }: { id: string }) {
  const { t } = useTranslation();
  const { data, error, reload } = useApi<OrderDetail>(`/orders/${id}`);
  const { data: customer } = useApi<CustomerDetail>(data ? `/customers/${data.customer.id}` : null);
  return (
    <Page title={data ? t("orders.orderNo", { no: data.orderNo }) : t("orders.edit")} back nav={false}>
      {data && customer ? <OrderFormBody order={data} initialCustomer={customer} /> : <Pending error={error} onRetry={reload} />}
    </Page>
  );
}

type Sheet = { mode: "add" } | { mode: "change"; id: string } | null;

function OrderFormBody({ order, initialCustomer }: { order?: OrderDetail; initialCustomer: CustomerDetail | null }) {
  const { t } = useTranslation();
  const { me } = useMe();
  const editing = !!order;
  const today = todayIST();

  const [customer, setCustomer] = useState<CustomerDetail | null>(initialCustomer);
  const [items, setItems] = useState<Draft[]>(() => (order ? order.items.map(draftFrom) : []));
  const [openId, setOpenId] = useState<string | null>(order?.items[0]?.id ?? null);
  // A new order for a known customer starts with the clothes pop-up.
  const [sheet, setSheet] = useState<Sheet>(!order && initialCustomer ? { mode: "add" } : null);
  const [due, setDue] = useState(order?.dueDate ?? "");
  const [total, setTotal] = useState(order?.totalAmount?.toString() ?? "");
  const [advance, setAdvance] = useState(order?.advanceAmount?.toString() ?? "");
  const [notes, setNotes] = useState(order?.notes ?? "");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [drawFor, setDrawFor] = useState<string | null>(null);
  const [view3d, setView3d] = useState<string | null>(null);
  const { data: staff } = useApi<Staff[]>("/staff");

  const unit = me.shop.unit === "cm" ? t("orders.unitCm") : t("orders.unitIn");
  // Letters as they will be after saving: kept ones stay, new clothes get the next free letters.
  const letters = assignLetters(items.map((d) => ({ letter: d.letter }))).map((x) => x.letter);
  const label = (i: number) => (order ? itemNo(order.orderNo, letters[i]) : letters[i]);

  // Free the photo previews when leaving the screen.
  useEffect(() => () => items.forEach((d) => d.photos.forEach((p) => URL.revokeObjectURL(p.url))), []); // eslint-disable-line react-hooks/exhaustive-deps

  function update(id: string, fn: (d: Draft) => Draft) {
    setItems((all) => all.map((d) => (d.id === id ? fn(d) : d)));
  }

  function open(id: string | null) {
    setOpenId(id);
    if (id) setTimeout(() => document.getElementById(`item-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
  }

  function addClothes(picks: GarmentPick[]) {
    const added = picks.map(({ garment, count }) => {
      const d: Draft = { id: newId(), letter: null, garment, name: "", quantity: count, design: {}, staffId: null, text: {}, photos: [], bad: [] };
      return { ...d, text: prefill(d, customer) };
    });
    setItems((all) => [...all, ...added]);
    setSheet(null);
    if (added[0]) open(added[0].id);
  }

  function changeGarment(id: string, key: string) {
    update(id, (d) => (d.garment === key ? d : { ...d, garment: key, name: "", design: {}, text: prefill({ ...d, garment: key, name: "", text: {} }, customer) }));
    setSheet(null);
  }

  function setDesign(id: string, option: string, value: string | undefined) {
    update(id, (d) => {
      const design = { ...d.design };
      if (value === undefined) delete design[option];
      else design[option] = value;
      return { ...d, design };
    });
  }

  function addPending(id: string, kind: PendingPhoto["kind"], blob: Blob) {
    update(id, (d) => ({ ...d, photos: [...d.photos, { blob, kind, url: URL.createObjectURL(blob) }] }));
  }

  async function addPhotoFile(id: string, kind: PendingPhoto["kind"], file: File) {
    try {
      addPending(id, kind, await compressPhoto(file));
    } catch (e) {
      setErr(t(e instanceof PhotoTooBig ? "error.original_too_big" : "error.server"));
    }
  }

  function removeGarment(id: string) {
    if (!window.confirm(t("orders.confirmRemoveGarment"))) return;
    setItems((all) => all.filter((d) => d.id !== id));
  }

  async function pickCustomer(id: string) {
    try {
      const c = await api<CustomerDetail>("GET", `/customers/${id}`);
      setCustomer(c);
      setItems((all) => all.map((d) => ({ ...d, text: prefill(d, c) })));
      if (!items.length) setSheet({ mode: "add" });
    } catch (e) {
      setErr(t(...errorText(e)));
    }
  }

  const totalN = rupees(total);
  const advanceN = rupees(advance);
  const balance = totalN !== null && !Number.isNaN(totalN) ? totalN - (advanceN && !Number.isNaN(advanceN) ? advanceN : 0) : null;
  const existingPhotos = (itemId: string) => order?.photos.filter((p) => p.itemId === itemId).length ?? 0;

  async function save() {
    setErr(null);
    if (!customer) return setErr(t("error.pick_customer"));
    if (!items.length) {
      setSheet({ mode: "add" });
      return setErr(t("error.pick_garment"));
    }
    const body: OrderItemInput[] = [];
    let firstBad: { id: string; msg: string } | null = null;
    const checked = items.map((d) => {
      const g = garmentByKey(d.garment)!;
      const { values, bad } = fromText(d.text, g.fields);
      if (!firstBad) {
        if (g.key === "custom" && !d.name.trim()) firstBad = { id: d.id, msg: t("error.custom_name") };
        else if (bad.length) firstBad = { id: d.id, msg: t("error.measure") };
      }
      body.push({
        id: d.id,
        garment: g.key,
        name: g.key === "custom" ? d.name.trim() : null,
        quantity: d.quantity,
        design: Object.fromEntries(Object.entries(d.design).map(([k, v]) => [k, v.trim()]).filter(([, v]) => v)),
        staffId: d.staffId,
        measurements: values,
      });
      return { ...d, bad };
    });
    setItems(checked);
    if (firstBad) {
      const { id, msg } = firstBad as { id: string; msg: string };
      open(id); // show the cloth that needs fixing
      return setErr(msg);
    }
    if (!isValidDate(due)) return setErr(t("error.pick_date"));
    const payments = me.shop.usesPayments;
    if (payments && (Number.isNaN(totalN) || Number.isNaN(advanceN))) return setErr(t("error.measure"));
    if (payments && totalN !== null && advanceN !== null && advanceN > totalN) return setErr(t("error.advance_over_total"));

    const common = {
      items: body,
      notes: notes.trim() || null,
      dueDate: due,
      ...(payments ? { totalAmount: totalN, advanceAmount: advanceN } : {}),
    };
    setBusy(true);
    try {
      let orderId: string;
      if (editing) {
        const patch: OrderPatch = common;
        await api("PATCH", `/orders/${order.id}`, patch);
        orderId = order.id;
      } else {
        const create: OrderCreate = { ...common, customerId: customer.id };
        orderId = (await api<OrderDetail>("POST", "/orders", create)).id;
      }
      // Photos go up after the order is saved, each tied to its cloth.
      let failed = 0;
      for (const d of items) {
        for (const p of d.photos) {
          try {
            await uploadPhoto(orderId, p.kind, p.blob, d.id);
          } catch {
            failed++;
          }
        }
      }
      clearApiCache();
      if (editing && !failed) goBack();
      else navigate(`/orders/${orderId}?${editing ? "" : "new=1"}${failed ? `&failed=${failed}` : ""}`, { replace: true });
    } catch (e) {
      setErr(t(...errorText(e)));
    } finally {
      setBusy(false);
    }
  }

  const drawItem = items.find((d) => d.id === drawFor);
  const item3d = items.find((d) => d.id === view3d);
  const changing = sheet?.mode === "change" ? items.find((d) => d.id === sheet.id) : undefined;

  return (
    <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start lg:gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
      <div className="flex flex-col gap-4">
        {/* Customer */}
        <Card title={t("orders.customer")}>
          {customer ? (
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-xl font-semibold">{customer.name}</p>
                <p className="text-base text-muted">{formatPhone(customer.phone)}</p>
              </div>
              {!editing && (
                <OutlineButton onClick={() => setCustomer(null)}>
                  <Icon name="edit" />
                  {t("orders.change")}
                </OutlineButton>
              )}
            </div>
          ) : (
            <CustomerPicker onPick={pickCustomer} />
          )}
        </Card>

        {/* Clothes: one card each, one open at a time */}
        {items.length ? (
          <div className="flex flex-col gap-3">
            {items.map((d, i) => (
              <ItemCard
                key={d.id}
                draft={d}
                label={label(i)}
                open={openId === d.id}
                onToggle={() => open(openId === d.id ? null : d.id)}
                canRemove={items.length > 1}
                unit={unit}
                staff={staff ?? []}
                maxNewPhotos={MAX_PHOTOS - existingPhotos(d.id)}
                showPhotosNote={editing && existingPhotos(d.id) > 0}
                onChange={(fn) => update(d.id, fn)}
                onNameDone={() => update(d.id, (x) => ({ ...x, text: prefill(x, customer) }))}
                onChangeGarment={() => setSheet({ mode: "change", id: d.id })}
                onDesign={(k, v) => setDesign(d.id, k, v)}
                onPhoto={(kind, f) => addPhotoFile(d.id, kind, f)}
                onDraw={() => setDrawFor(d.id)}
                on3d={() => setView3d(d.id)}
                onRemove={() => removeGarment(d.id)}
              />
            ))}
            <OutlineButton
              onClick={() => setSheet({ mode: "add" })}
              className="min-h-14 border-dashed !border-brand/50 bg-brand-soft/40 text-brand hover:!bg-brand-soft"
            >
              {t("orders.addGarment")}
            </OutlineButton>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setSheet({ mode: "add" })}
            className="flex min-h-32 flex-col items-center justify-center gap-2 rounded-card border-2 border-dashed border-brand/50 bg-brand-soft/40 p-4 text-brand hover:bg-brand-soft"
          >
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-brand text-white shadow-lift">
              <Icon name="plus" />
            </span>
            <span className="text-xl font-semibold">{t("orders.chooseClothes")}</span>
            <span className="text-base text-muted">{t("orders.chooseHint")}</span>
          </button>
        )}
      </div>

      {/* Laptops: due date, money and Save stay in view on the right while the clothes scroll. */}
      <aside className="flex flex-col gap-4 lg:sticky lg:top-20">
        <Reveal>
          <Card title={t("orders.dueDate")}>
            <div className="flex flex-wrap gap-2">
              {[3, 7, 10].map((n) => {
                const d = addDays(today, n);
                const on = due === d;
                return (
                  <button
                    key={n}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setDue(d)}
                    className={`min-h-12 rounded-full border px-4 text-lg transition-colors ${
                      on ? "border-brand bg-brand font-medium text-white shadow-lift" : "border-gray-200 bg-white hover:bg-brand-soft"
                    }`}
                  >
                    {on ? "✓ " : ""}
                    {t("orders.plusDays", { n })}
                  </button>
                );
              })}
            </div>
            <label className="mt-3 flex h-14 items-center gap-2 rounded-xl border-2 border-gray-200 bg-white px-3 focus-within:border-brand focus-within:ring-4 focus-within:ring-brand/10">
              <Icon name="calendar" className="text-muted" />
              <input
                type="date"
                value={due}
                onChange={(e) => setDue(e.target.value)}
                aria-label={t("orders.dueDate")}
                className="h-full flex-1 bg-transparent text-xl outline-none"
              />
            </label>
            {due && <p className="mt-2 text-xl font-semibold">{formatDate(due)}</p>}
          </Card>
        </Reveal>

        {/* Money (only when the shop uses payments), for the whole order */}
        {me.shop.usesPayments && (
          <Reveal>
            <Card>
              <div className="grid grid-cols-2 gap-3">
                <Field label={t("orders.total")} inputMode="numeric" value={total} onChange={(e) => setTotal(e.target.value)} />
                <Field label={t("orders.advance")} inputMode="numeric" value={advance} onChange={(e) => setAdvance(e.target.value)} />
              </div>
              {balance !== null && (
                <p className={`mt-3 text-[22px] font-semibold ${balance < 0 ? "text-red-700" : ""}`}>
                  {t("orders.balance")}: {formatMoney(balance)}
                </p>
              )}
            </Card>
          </Reveal>
        )}

        <Reveal>
          <Card>
            <Textarea label={t("orders.notes")} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} />
          </Card>
        </Reveal>

        <FormError text={err} />
        <PrimaryButton busy={busy} onClick={save}>
          <span className="inline-flex items-center gap-2">
            <Icon name="check" />
            {editing ? t("common.save") : t("orders.save")}
          </span>
        </PrimaryButton>
      </aside>

      {sheet && (
        <GarmentSheet
          mode={sheet.mode}
          current={changing?.garment}
          onClose={() => setSheet(null)}
          onDone={(picks) => (sheet.mode === "add" ? addClothes(picks) : picks[0] && changeGarment(sheet.id, picks[0].garment))}
        />
      )}

      {drawItem && (
        <DrawPad
          garment={drawItem.garment}
          onClose={() => setDrawFor(null)}
          onDone={(jpeg) => {
            addPending(drawItem.id, "sketch", jpeg);
            setDrawFor(null);
          }}
        />
      )}

      {item3d && (
        <Suspense
          fallback={<p className="fixed inset-0 z-50 flex items-center justify-center bg-page text-lg">{t("three.loading")}</p>}
        >
          <Figure3D
            garment={item3d.garment}
            design={item3d.design}
            onGarment={(k) => changeGarment(item3d.id, k)}
            onDesign={(k, v) => setDesign(item3d.id, k, v)}
            onSnapshot={(jpeg) => addPending(item3d.id, "sketch", jpeg)}
            onClose={() => setView3d(null)}
          />
        </Suspense>
      )}
    </div>
  );
}

function ItemCard({
  draft: d,
  label,
  open,
  onToggle,
  canRemove,
  unit,
  staff,
  maxNewPhotos,
  showPhotosNote,
  onChange,
  onNameDone,
  onChangeGarment,
  onDesign,
  onPhoto,
  onDraw,
  on3d,
  onRemove,
}: {
  draft: Draft;
  /** "1001A" when editing, "A" on a new order (the number comes on save). */
  label: string;
  open: boolean;
  onToggle: () => void;
  canRemove: boolean;
  unit: string;
  staff: Staff[];
  maxNewPhotos: number;
  showPhotosNote: boolean;
  onChange: (fn: (d: Draft) => Draft) => void;
  onNameDone: () => void;
  onChangeGarment: () => void;
  onDesign: (option: string, value: string | undefined) => void;
  onPhoto: (kind: PendingPhoto["kind"], f: File) => Promise<void>;
  onDraw: () => void;
  on3d: () => void;
  onRemove: () => void;
}) {
  const { t } = useTranslation();
  const g = garmentByKey(d.garment)!;
  const canAddPhoto = d.photos.length < maxNewPhotos;
  const filled = g.fields.filter((f) => d.text[f]?.trim()).length;
  const stitcher = staff.find((s) => s.id === d.staffId)?.name;
  const thumbs = (kind: PendingPhoto["kind"]) =>
    d.photos.filter((p) => p.kind === kind).map((p) => ({ key: p.url, src: p.url, alt: t(`photo.${kind}`) }));
  const removePhoto = (url: string) => {
    URL.revokeObjectURL(url);
    onChange((x) => ({ ...x, photos: x.photos.filter((p) => p.url !== url) }));
  };

  return (
    <section
      id={`item-${d.id}`}
      className={`scroll-mt-20 overflow-hidden rounded-card border bg-white shadow-card transition-colors ${
        open ? "border-brand/40" : "border-gray-200/70"
      } ${d.bad.length ? "!border-red-400" : ""}`}
    >
      {/* Header: always visible. Tap to open or close this cloth. */}
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex w-full items-center gap-3 p-3 text-left hover:bg-gray-50 md:px-4">
        <span className="flex h-12 min-w-12 shrink-0 items-center justify-center rounded-xl bg-brand px-2 text-lg font-bold text-white">{label}</span>
        <span className="hidden shrink-0 sm:block">
          <GarmentArt garment={d.garment} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-xl font-semibold">
            {garmentName(t, d)}
            {d.quantity > 1 ? ` ×${d.quantity}` : ""}
          </span>
          <span className="flex flex-wrap gap-x-3 text-base text-muted">
            <span className={filled === g.fields.length ? "text-green-700" : ""}>
              {t("orders.measuredOf", { n: filled, total: g.fields.length })}
            </span>
            {stitcher && (
              <span className="inline-flex items-center gap-1">
                <Icon name="users" size={15} />
                {stitcher}
              </span>
            )}
          </span>
        </span>
        <Icon name="forward" className={`text-gray-400 transition-transform ${open ? "rotate-90" : ""}`} />
      </button>

      {open && (
        <div className="flex flex-col gap-5 border-t border-gray-100 p-4 md:p-5">
          {g.key === "custom" && (
            <Field
              label={t("orders.customName")}
              placeholder={t("orders.customNamePlaceholder")}
              maxLength={MAX_CUSTOM_TEXT}
              value={d.name}
              onChange={(e) => onChange((x) => ({ ...x, name: e.target.value }))}
              onBlur={onNameDone}
            />
          )}

          <button
            type="button"
            onClick={on3d}
            className="flex min-h-14 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-brand to-fuchsia-600 text-lg font-semibold text-white active:opacity-90"
          >
            <Icon name="cube" />
            {t("orders.view3dLong")}
          </button>

          {g.design.length > 0 && (
            <div className="flex flex-col gap-4">
              <h3 className="text-lg font-semibold">{t("orders.design")}</h3>
              {g.design.map((o) => (
                <DesignPicker key={`${g.key}-${o.key}`} option={o} value={d.design[o.key]} onChange={(v) => onDesign(o.key, v)} onDraw={onDraw} />
              ))}
            </div>
          )}

          <div>
            <h3 className="text-lg font-semibold">
              {t("orders.measurements")} ({unit})
            </h3>
            <p className="mb-2 text-base text-muted">{t("orders.measureHint")}</p>
            <MeasureGrid fields={g.fields} value={d.text} onChange={(text) => onChange((x) => ({ ...x, text }))} bad={d.bad} />
            <p className="mt-2 flex items-center gap-2 rounded-xl bg-green-50 px-3 py-2 text-base text-green-900">
              <Icon name="check" size={18} />
              {t("orders.measureAutoSave")}
            </p>
          </div>

          {/* Sketch: draw it, or a photo of a paper sketch / sample */}
          <div className="flex flex-col gap-2">
            <h3 className="text-lg font-semibold">{t("orders.sketch")}</h3>
            <p className="text-base text-muted">{t("orders.sketchHint")}</p>
            <Thumbs items={thumbs("sketch")} onRemove={removePhoto} />
            {canAddPhoto && (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={onDraw}
                  className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl border-2 border-brand bg-white text-lg font-medium text-brand"
                >
                  <Icon name="pen" />
                  {t("orders.draw")}
                </button>
                <AddPhotoButton label={t("orders.addPhoto")} onFile={(f) => onPhoto("sketch", f)} />
              </div>
            )}
          </div>

          {/* Fabric: a photo (the colour is in the photo) */}
          <div className="flex flex-col gap-2">
            <h3 className="text-lg font-semibold">{t("orders.fabric")}</h3>
            <Thumbs items={thumbs("fabric")} onRemove={removePhoto} />
            {canAddPhoto && <AddPhotoButton label={t("orders.addPhoto")} onFile={(f) => onPhoto("fabric", f)} />}
          </div>

          {/* Who stitches this cloth. Someone who has left still shows if already tagged. */}
          <div className="flex flex-col gap-2">
            <h3 className="flex items-center gap-2 text-lg font-semibold">
              <Icon name="users" size={20} />
              {t("staff.stitchedBy")}
            </h3>
            {staff.length ? (
              <ChipPicker
                options={staff.filter((s) => s.active || s.id === d.staffId).map((s) => ({ value: s.id, label: s.name }))}
                value={d.staffId ?? undefined}
                onChange={(v) => onChange((x) => ({ ...x, staffId: v ?? null }))}
              />
            ) : (
              <p className="text-base text-muted">{t("staff.noneYet")}</p>
            )}
          </div>

          {showPhotosNote && <p className="text-base text-muted">{t("orders.photosLater")}</p>}

          <Stepper label={t("orders.quantity")} value={d.quantity} onChange={(quantity) => onChange((x) => ({ ...x, quantity }))} />

          <div className="flex flex-wrap gap-2 border-t border-gray-100 pt-3">
            <OutlineButton onClick={onChangeGarment} className="flex-1">
              <Icon name="edit" size={18} />
              {t("orders.changeGarment")}
            </OutlineButton>
            {canRemove && (
              <OutlineButton onClick={onRemove} className="flex-1 text-red-700">
                <Icon name="trash" size={18} />
                {t("orders.removeGarment")}
              </OutlineButton>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

function CustomerPicker({ onPick }: { onPick: (id: string) => void }) {
  const { t } = useTranslation();
  const [q, setQ] = useState("");
  const [adding, setAdding] = useState(false);
  if (adding) {
    return (
      <div className="flex flex-col gap-3">
        <CustomerFormBody onSaved={(c) => onPick(c.id)} submitLabel={t("home.newCustomer")} />
        <button type="button" onClick={() => setAdding(false)} className="h-12 text-lg text-muted">
          {t("common.back")}
        </button>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      <SearchBox value={q} onChange={setQ} placeholder={t("customers.search")} />
      <OutlineButton onClick={() => setAdding(true)}>
        <Icon name="plus" />
        {t("customers.new")}
      </OutlineButton>
      <div className="max-h-80 overflow-y-auto">
        <CustomerList q={q} onPick={(c) => onPick(c.id)} />
      </div>
    </div>
  );
}
