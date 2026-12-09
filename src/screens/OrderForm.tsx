// New order (or edit). One order can hold several garments (e.g. a blouse and a kurti); each garment has
// its own design pictures, measurements, sketch, fabric photo and the staff member stitching it. Due date, money and notes are for the whole order.
// Nothing is hidden behind "More": sections slide in as the tailor scrolls.
import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import type { CustomerDetail, OrderCreate, OrderDetail, OrderItem, OrderItemInput, OrderPatch, Staff } from "../../shared/schemas";
import { MAX_PHOTOS } from "../../shared/schemas";
import { GARMENTS, garmentByKey, MAX_CUSTOM_TEXT, type MeasureField, type Measurements } from "../../shared/garments";
import { addDays, formatDate, isValidDate, todayIST } from "../../shared/dates";
import { formatMoney } from "../../shared/money";
import { formatPhone } from "../../shared/phone";
import { api, errorText, uploadPhoto } from "../api";
import { compressPhoto, PhotoTooBig } from "../compress";
import { Page, Pending } from "../components/Page";
import { Card, ChipPicker, Field, FormError, OutlineButton, PrimaryButton, Stepper, Textarea } from "../components/ui";
import { Icon } from "../components/icons";
import { MeasureGrid, fromText, sameMeasures, toText, type MeasureText } from "../components/MeasureGrid";
import { DesignPicker } from "../components/DesignPicker";
import { GarmentArt } from "../components/DesignArt";
import { DrawPad } from "../components/DrawPad";
import { AddPhotoButton, Thumbs, type PendingPhoto } from "../components/Photos";
import { Reveal } from "../components/Reveal";
import { CustomerList, SearchBox } from "./Customers";
import { CustomerFormBody } from "./CustomerForm";
import { newId } from "../garmentText";
import { useApi, clearApiCache } from "../useApi";
import { navigate, goBack } from "../router";
import { useMe } from "../me";

const Figure3D = lazy(() => import("../three/Figure3D"));

/** One garment while the form is open. Measurements stay as typed text until save. */
type Draft = {
  id: string;
  garment: string | null;
  name: string;
  quantity: number;
  design: Record<string, string>;
  staffId: string | null;
  text: MeasureText;
  photos: PendingPhoto[];
  bad: MeasureField[];
};

function emptyDraft(): Draft {
  return { id: newId(), garment: null, name: "", quantity: 1, design: {}, staffId: null, text: {}, photos: [], bad: [] };
}

function draftFrom(i: OrderItem): Draft {
  return {
    id: i.id,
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

/** Fills empty boxes of this garment from the customer's saved measurements. */
function prefill(text: MeasureText, garment: string | null, master: Measurements): MeasureText {
  const fields = garment ? (garmentByKey(garment)?.fields ?? []) : [];
  const next: MeasureText = { ...text };
  for (const f of fields) if (!next[f]?.trim() && master[f] !== undefined) next[f] = String(master[f]);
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

function OrderFormBody({ order, initialCustomer }: { order?: OrderDetail; initialCustomer: CustomerDetail | null }) {
  const { t } = useTranslation();
  const { me } = useMe();
  const editing = !!order;
  const today = todayIST();

  const [customer, setCustomer] = useState<CustomerDetail | null>(initialCustomer);
  const [items, setItems] = useState<Draft[]>(() => (order ? order.items.map(draftFrom) : [emptyDraft()]));
  const [saveToMaster, setSaveToMaster] = useState(true);
  const [due, setDue] = useState(order?.dueDate ?? "");
  const [total, setTotal] = useState(order?.totalAmount?.toString() ?? "");
  const [advance, setAdvance] = useState(order?.advanceAmount?.toString() ?? "");
  const [notes, setNotes] = useState(order?.notes ?? "");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [drawFor, setDrawFor] = useState<string | null>(null);
  const [view3d, setView3d] = useState<string | null>(null);
  const { data: staff } = useApi<Staff[]>("/staff");

  const master: Measurements = customer?.measurements ?? {};
  const unit = me.shop.unit === "cm" ? t("orders.unitCm") : t("orders.unitIn");

  // Free the photo previews when leaving the screen.
  useEffect(() => () => items.forEach((d) => d.photos.forEach((p) => URL.revokeObjectURL(p.url))), []); // eslint-disable-line react-hooks/exhaustive-deps

  function update(id: string, fn: (d: Draft) => Draft) {
    setItems((all) => all.map((d) => (d.id === id ? fn(d) : d)));
  }

  function pickGarment(id: string, key: string) {
    update(id, (d) => (d.garment === key ? d : { ...d, garment: key, design: {}, text: prefill(d.text, key, master) }));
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

  function addGarment() {
    const d = emptyDraft();
    setItems((all) => [...all, d]);
    setTimeout(() => document.getElementById(`item-${d.id}`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
  }

  function removeGarment(id: string) {
    if (!window.confirm(t("orders.confirmRemoveGarment"))) return;
    setItems((all) => all.filter((d) => d.id !== id));
  }

  async function pickCustomer(id: string) {
    try {
      const c = await api<CustomerDetail>("GET", `/customers/${id}`);
      setCustomer(c);
      setItems((all) => all.map((d) => ({ ...d, text: prefill(d.text, d.garment, c.measurements) })));
    } catch (e) {
      setErr(t(...errorText(e)));
    }
  }

  // Offer "also update the customer's measurements" only when some garment's numbers differ from the saved set.
  const changedFromMaster = useMemo(
    () =>
      items.some((d) => {
        const g = d.garment ? garmentByKey(d.garment) : undefined;
        if (!g) return false;
        const { values } = fromText(d.text, g.fields);
        const masterPart = Object.fromEntries(g.fields.filter((f) => master[f] !== undefined).map((f) => [f, master[f]]));
        return Object.keys(values).length > 0 && !sameMeasures(values, masterPart);
      }),
    [items, master],
  );

  const totalN = rupees(total);
  const advanceN = rupees(advance);
  const balance = totalN !== null && !Number.isNaN(totalN) ? totalN - (advanceN && !Number.isNaN(advanceN) ? advanceN : 0) : null;
  const existingPhotos = (itemId: string) => order?.photos.filter((p) => p.itemId === itemId).length ?? 0;

  async function save() {
    setErr(null);
    if (!customer) return setErr(t("error.pick_customer"));
    const body: OrderItemInput[] = [];
    let firstBad: string | null = null;
    const checked = items.map((d) => {
      const g = d.garment ? garmentByKey(d.garment) : undefined;
      const { values, bad } = fromText(d.text, g?.fields ?? []);
      if (!firstBad) {
        if (!g) firstBad = t("error.pick_garment");
        else if (g.key === "custom" && !d.name.trim()) firstBad = t("error.custom_name");
        else if (bad.length) firstBad = t("error.measure");
      }
      if (g) {
        body.push({
          id: d.id,
          garment: g.key,
          name: g.key === "custom" ? d.name.trim() : null,
          quantity: d.quantity,
          design: Object.fromEntries(Object.entries(d.design).map(([k, v]) => [k, v.trim()]).filter(([, v]) => v)),
          staffId: d.staffId,
          measurements: values,
        });
      }
      return { ...d, bad };
    });
    setItems(checked);
    if (firstBad) return setErr(firstBad);
    if (!isValidDate(due)) return setErr(t("error.pick_date"));
    const payments = me.shop.usesPayments;
    if (payments && (Number.isNaN(totalN) || Number.isNaN(advanceN))) return setErr(t("error.measure"));
    if (payments && totalN !== null && advanceN !== null && advanceN > totalN) return setErr(t("error.advance_over_total"));

    const common = {
      items: body,
      saveToMaster: changedFromMaster && saveToMaster,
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
      // Photos go up after the order is saved, each tied to its garment.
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

  return (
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

      {/* Garments */}
      {items.map((d, i) => (
        <ItemCard
          key={d.id}
          draft={d}
          index={i}
          count={items.length}
          unit={unit}
          staff={staff ?? []}
          maxNewPhotos={MAX_PHOTOS - existingPhotos(d.id)}
          showPhotosNote={editing && existingPhotos(d.id) > 0}
          onPickGarment={(k) => pickGarment(d.id, k)}
          onChange={(fn) => update(d.id, fn)}
          onDesign={(k, v) => setDesign(d.id, k, v)}
          onPhoto={(kind, f) => addPhotoFile(d.id, kind, f)}
          onDraw={() => setDrawFor(d.id)}
          on3d={() => setView3d(d.id)}
          onRemove={() => removeGarment(d.id)}
        />
      ))}
      <OutlineButton onClick={addGarment} className="border-dashed border-brand text-brand">
        {t("orders.addGarment")}
      </OutlineButton>

      {/* Due date */}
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
                  className={`min-h-12 rounded-full border-2 px-4 text-lg ${on ? "border-brand bg-brand text-white" : "border-gray-300 bg-white"}`}
                >
                  {on ? "✓ " : ""}
                  {t("orders.plusDays", { n })}
                </button>
              );
            })}
          </div>
          <label className="mt-3 flex h-14 items-center gap-2 rounded-xl border-2 border-gray-300 bg-white px-3">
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

      {customer && changedFromMaster && (
        <label className="flex min-h-12 items-center gap-3 rounded-2xl bg-white px-4 py-2 text-lg shadow-sm">
          <input
            type="checkbox"
            checked={saveToMaster}
            onChange={(e) => setSaveToMaster(e.target.checked)}
            className="h-6 w-6 accent-brand"
          />
          {t("orders.saveToMaster")}
        </label>
      )}

      <FormError text={err} />
      <PrimaryButton busy={busy} onClick={save}>
        <span className="inline-flex items-center gap-2">
          <Icon name="check" />
          {editing ? t("common.save") : t("orders.save")}
        </span>
      </PrimaryButton>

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
            onGarment={(k) => pickGarment(item3d.id, k)}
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
  index,
  count,
  unit,
  staff,
  maxNewPhotos,
  showPhotosNote,
  onPickGarment,
  onChange,
  onDesign,
  onPhoto,
  onDraw,
  on3d,
  onRemove,
}: {
  draft: Draft;
  index: number;
  count: number;
  unit: string;
  staff: Staff[];
  maxNewPhotos: number;
  showPhotosNote: boolean;
  onPickGarment: (key: string) => void;
  onChange: (fn: (d: Draft) => Draft) => void;
  onDesign: (option: string, value: string | undefined) => void;
  onPhoto: (kind: PendingPhoto["kind"], f: File) => Promise<void>;
  onDraw: () => void;
  on3d: () => void;
  onRemove: () => void;
}) {
  const { t } = useTranslation();
  const g = d.garment ? garmentByKey(d.garment) : undefined;
  const canAddPhoto = d.photos.length < maxNewPhotos;
  const thumbs = (kind: PendingPhoto["kind"]) =>
    d.photos.filter((p) => p.kind === kind).map((p) => ({ key: p.url, src: p.url, alt: t(`photo.${kind}`) }));
  const removePhoto = (url: string) => {
    URL.revokeObjectURL(url);
    onChange((x) => ({ ...x, photos: x.photos.filter((p) => p.url !== url) }));
  };

  return (
    <section id={`item-${d.id}`} className="scroll-mt-16 rounded-2xl border-l-4 border-brand bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-xl font-semibold">{count > 1 ? t("orders.garmentN", { n: index + 1 }) : t("orders.garment")}</h2>
        {count > 1 && (
          <button type="button" onClick={onRemove} className="flex h-12 items-center gap-1 px-2 text-lg text-red-700">
            <Icon name="trash" size={18} />
            {t("orders.removeGarment")}
          </button>
        )}
      </div>

      {/* Garment, by picture */}
      <div className="grid grid-cols-3 gap-2">
        {GARMENTS.map((x) => {
          const on = d.garment === x.key;
          return (
            <button
              key={x.key}
              type="button"
              aria-pressed={on}
              onClick={() => onPickGarment(x.key)}
              className={`flex min-h-24 flex-col items-center justify-center gap-0.5 rounded-xl border-2 p-1 ${
                on ? "border-brand bg-brand/10" : "border-gray-200 bg-white"
              }`}
            >
              <GarmentArt garment={x.key} />
              <span className="text-base leading-tight">
                {on ? "✓ " : ""}
                {t(`garments.${x.key}`)}
              </span>
            </button>
          );
        })}
      </div>

      {g?.key === "custom" && (
        <div className="mt-3">
          <Field
            label={t("orders.customName")}
            placeholder={t("orders.customNamePlaceholder")}
            maxLength={MAX_CUSTOM_TEXT}
            value={d.name}
            onChange={(e) => onChange((x) => ({ ...x, name: e.target.value }))}
          />
        </div>
      )}

      {g && (
        <div className="mt-4 flex flex-col gap-5">
          <button
            type="button"
            onClick={on3d}
            className="flex min-h-14 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-brand to-fuchsia-600 text-lg font-semibold text-white active:opacity-90"
          >
            <Icon name="cube" />
            {t("orders.view3dLong")}
          </button>

          {g.design.length > 0 && (
            <Reveal>
              <div className="flex flex-col gap-4">
                <h3 className="text-lg font-semibold">{t("orders.design")}</h3>
                {g.design.map((o) => (
                  <DesignPicker
                    key={`${g.key}-${o.key}`}
                    option={o}
                    value={d.design[o.key]}
                    onChange={(v) => onDesign(o.key, v)}
                    onDraw={onDraw}
                  />
                ))}
              </div>
            </Reveal>
          )}

          <Reveal>
            <div>
              <h3 className="text-lg font-semibold">
                {t("orders.measurements")} ({unit})
              </h3>
              <p className="mb-2 text-base text-muted">{t("orders.measureHint")}</p>
              <MeasureGrid fields={g.fields} value={d.text} onChange={(text) => onChange((x) => ({ ...x, text }))} bad={d.bad} />
            </div>
          </Reveal>

          {/* Sketch: draw it, or a photo of a paper sketch / sample */}
          <Reveal>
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
          </Reveal>

          {/* Fabric: a photo (the colour is in the photo) */}
          <Reveal>
            <div className="flex flex-col gap-2">
              <h3 className="text-lg font-semibold">{t("orders.fabric")}</h3>
              <Thumbs items={thumbs("fabric")} onRemove={removePhoto} />
              {canAddPhoto && <AddPhotoButton label={t("orders.addPhoto")} onFile={(f) => onPhoto("fabric", f)} />}
            </div>
          </Reveal>

          {/* Who stitches this garment. Someone who has left still shows if already tagged. */}
          <Reveal>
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
          </Reveal>

          {showPhotosNote && <p className="text-base text-muted">{t("orders.photosLater")}</p>}

          <Stepper label={t("orders.quantity")} value={d.quantity} onChange={(quantity) => onChange((x) => ({ ...x, quantity }))} />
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
