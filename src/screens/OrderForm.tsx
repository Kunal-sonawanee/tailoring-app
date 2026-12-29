// New order (or edit). One order can hold several clothes (e.g. 2 blouses and a kurti), chosen together in one
// pop-up. Each cloth gets a letter (1001A, 1001B…) and a card that opens one at a time: design, measurements,
// sketch, fabric photo and who stitches it. Due date, money and notes are for the whole order.
// Measurements typed here are saved to the customer automatically, per garment type (blouse, kurti…).
import { lazy, Suspense, useEffect, useRef, useState, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import type { CustomerDetail, OrderCreate, OrderDetail, OrderItem, OrderItemInput, OrderPatch, Staff } from "../../shared/schemas";
import { MAX_PHOTOS } from "../../shared/schemas";
import { fieldLabel, garmentByKey, MAX_CUSTOM_TEXT, missingRequired, type MeasureField } from "../../shared/garments";
import { isValidDate, todayIST } from "../../shared/dates";
import { assignLetters, itemNo } from "../../shared/orders";
import { formatMoney } from "../../shared/money";
import { formatPhone } from "../../shared/phone";
import { api, errorText, uploadPhoto } from "../api";
import { compressPhoto, PhotoTooBig } from "../compress";
import { Page, Pending } from "../components/Page";
import { Card, ChipPicker, Field, FormError, OutlineButton, PrimaryButton, StepBadge, Stepper, Textarea } from "../components/ui";
import { Icon } from "../components/icons";
import { MeasureGrid, fromText, savedMeasurements, toText, type MeasureText } from "../components/MeasureGrid";
import { DesignPicker } from "../components/DesignPicker";
import { DatePicker } from "../components/DatePicker";
import { ask } from "../components/Confirm";
import { GarmentArt } from "../components/DesignArt";
import { DrawPad } from "../components/DrawPad";
import { GarmentSheet, type GarmentPick } from "../components/GarmentSheet";
import { AddPhotoButton, PhotoViewer, Thumbs, type PendingPhoto } from "../components/Photos";
import { Reveal } from "../components/Reveal";
import { Avatar, CustomerList, SearchBox } from "./Customers";
import { CustomerFormBody } from "./CustomerForm";
import { garmentName, isOwnDesign, newId, ownDesignName } from "../garmentText";
import { useApi, clearApiCache } from "../useApi";
import { clearDraft, readDraft, writeDraft } from "../orderDraft";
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
  const guard = useLeaveGuard(true);
  return (
    <Page title={t("orders.new")} back onBack={guard.back} nav={false}>
      {customerId && !customer ? <Pending error={error} onRetry={reload} /> : <OrderFormBody initialCustomer={customer ?? null} dirtyRef={guard.dirty} />}
    </Page>
  );
}

export function EditOrder({ id }: { id: string }) {
  const { t } = useTranslation();
  const { data, error, reload } = useApi<OrderDetail>(`/orders/${id}`);
  const { data: customer } = useApi<CustomerDetail>(data ? `/customers/${data.customer.id}` : null);
  const guard = useLeaveGuard();
  return (
    <Page title={data ? t("orders.orderNo", { no: data.orderNo }) : t("orders.edit")} back onBack={guard.back} nav={false}>
      {data && customer ? <OrderFormBody order={data} initialCustomer={customer} dirtyRef={guard.dirty} /> : <Pending error={error} onRetry={reload} />}
    </Page>
  );
}

/** Back from the form asks first when something was typed and not saved. */
function useLeaveGuard(isNew = false) {
  const { t } = useTranslation();
  const dirty = useRef<() => boolean>(() => false);
  async function back() {
    if (dirty.current()) {
      if (!(await ask({ title: t("orders.confirmLeave"), body: t("orders.confirmLeaveBody"), ok: t("orders.leave"), danger: true }))) return;
      if (isNew) clearDraft(); // the tailor chose to throw it away
    }
    goBack();
  }
  return { dirty, back };
}

type Sheet = { mode: "add" } | { mode: "change"; id: string } | null;

/** What one cloth still needs before the order can be saved. */
type ItemNeeds = { fields: MeasureField[]; any: boolean; name: boolean };
const needsCount = (n: ItemNeeds) => n.fields.length + (n.any ? 1 : 0) + (n.name ? 1 : 0);

function OrderFormBody({
  order,
  initialCustomer,
  dirtyRef,
}: {
  order?: OrderDetail;
  initialCustomer: CustomerDetail | null;
  dirtyRef: RefObject<() => boolean>;
}) {
  const { t } = useTranslation();
  const { me } = useMe();
  const editing = !!order;
  const today = todayIST();

  const [customer, setCustomer] = useState<CustomerDetail | null>(initialCustomer);
  const [items, setItems] = useState<Draft[]>(() => (order ? order.items.map(draftFrom) : []));
  const [openId, setOpenId] = useState<string | null>(order?.items[0]?.id ?? null);
  // A new order for a known customer starts with the clothes pop-up.
  // An older unsaved new order to offer back (same customer, or none chosen yet). That question comes first.
  const [offer] = useState(() => {
    if (order) return null;
    const d = readDraft<Omit<Draft, "photos" | "bad">>(me.shop.id);
    return d && !(initialCustomer && d.customerId && d.customerId !== initialCustomer.id) ? d : null;
  });
  const [sheet, setSheet] = useState<Sheet>(!order && initialCustomer && !offer ? { mode: "add" } : null);
  const [due, setDue] = useState(order?.dueDate ?? "");
  const [total, setTotal] = useState(order?.totalAmount?.toString() ?? "");
  const [advance, setAdvance] = useState(order?.advanceAmount?.toString() ?? "");
  const [notes, setNotes] = useState(order?.notes ?? "");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /** Fixed when the form opens: a Save sent twice (slow network) still makes one order. */
  const [orderId, setOrderId] = useState(() => order?.id ?? newId());
  /** New order: the safety copy on this phone is written only after we've checked for an older one. */
  const [draftChecked, setDraftChecked] = useState(!!order);
  const draftAsked = useRef(false);
  /** A save was tried: from now on, what is missing shows in red. */
  const [tried, setTried] = useState(false);
  /** Drawing pad: for a cloth, and for one design option when opened from "Own". */
  const [drawFor, setDrawFor] = useState<{ id: string; option?: string } | null>(null);
  const [view3d, setView3d] = useState<string | null>(null);
  const { data: staff } = useApi<Staff[]>("/staff");

  const unit = me.shop.unit === "cm" ? t("orders.unitCm") : t("orders.unitIn");
  // Letters as they will be after saving: kept ones stay, new clothes get the next free letters.
  const letters = assignLetters(items.map((d) => ({ letter: d.letter }))).map((x) => x.letter);
  const label = (i: number) => (order ? itemNo(order.orderNo, letters[i]) : letters[i]);

  // Unsaved changes? Compared with how the form started; any new photo counts too.
  const snapshot = () => JSON.stringify([customer?.id, items.map(({ photos, bad, ...d }) => d), due, total, advance, notes]); // eslint-disable-line @typescript-eslint/no-unused-vars
  const [start] = useState(snapshot);
  dirtyRef.current = () => snapshot() !== start || items.some((d) => d.photos.length > 0);

  // A half-typed new order from before (closed tab, phone call, crash): offer to continue it.
  useEffect(() => {
    if (order || draftAsked.current) return;
    draftAsked.current = true;
    const d = offer;
    if (!d) {
      setDraftChecked(true);
      return;
    }
    void (async () => {
      const ok = await ask({
        title: t("orders.draftFound", { name: d.customerName ?? "", count: d.items.length }),
        body: d.photoCount ? t("orders.draftPhotos", { count: d.photoCount }) : undefined,
        ok: t("orders.draftContinue"),
        cancel: t("orders.draftDiscard"),
        icon: "edit",
      });
      if (ok) {
        const c =
          initialCustomer ?? (d.customerId ? await api<CustomerDetail>("GET", `/customers/${d.customerId}`).catch(() => null) : null);
        setCustomer(c);
        setItems(d.items.map((x) => ({ ...x, photos: [], bad: [] })));
        setDue(d.due);
        setTotal(d.total);
        setAdvance(d.advance);
        setNotes(d.notes);
        setOrderId(d.orderId);
        setSheet(null);
        setOpenId(d.items[0]?.id ?? null);
      } else {
        clearDraft();
        if (initialCustomer) setSheet({ mode: "add" });
      }
      setDraftChecked(true);
    })();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Every change of a new order is copied to the phone (see orderDraft.ts).
  const draftText = snapshot();
  useEffect(() => {
    if (order || !draftChecked || (!customer && !items.length)) return;
    writeDraft({
      shopId: me.shop.id,
      orderId,
      customerId: customer?.id ?? null,
      customerName: customer?.name ?? null,
      items: items.map(({ photos, bad, ...d }) => d), // eslint-disable-line @typescript-eslint/no-unused-vars
      due,
      total,
      advance,
      notes,
      photoCount: items.reduce((n, d) => n + d.photos.length, 0),
    });
  }, [draftText, draftChecked]); // eslint-disable-line react-hooks/exhaustive-deps

  // Free the photo previews when leaving the screen.
  useEffect(() => () => items.forEach((d) => d.photos.forEach((p) => URL.revokeObjectURL(p.url))), []); // eslint-disable-line react-hooks/exhaustive-deps

  function update(id: string, fn: (d: Draft) => Draft) {
    setItems((all) => all.map((d) => (d.id === id ? fn(d) : d)));
  }

  function open(id: string | null) {
    setOpenId(id);
    if (id) setTimeout(() => document.getElementById(`item-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
  }
  const scrollTo = (elId: string) => document.getElementById(elId)?.scrollIntoView({ behavior: "smooth", block: "start" });

  function addClothes(picks: GarmentPick[]) {
    const added = picks.map(({ garment, count, name }) => {
      const d: Draft = { id: newId(), letter: null, garment, name: name ?? "", quantity: count, design: {}, staffId: null, text: {}, photos: [], bad: [] };
      return { ...d, text: prefill(d, customer) };
    });
    setItems((all) => [...all, ...added]);
    setSheet(null);
    if (added[0]) open(added[0].id);
  }

  /** Changing the cloth type clears its design; ask first when there is something to lose. */
  async function changeGarment(id: string, key: string, askFirst = true, name = "") {
    setSheet(null);
    const d = items.find((x) => x.id === id);
    if (!d || (d.garment === key && (key !== "custom" || d.name === name))) return;
    if (askFirst && Object.keys(d.design).length > 0) {
      const ok = await ask({
        title: t("orders.confirmChangeGarment", { from: garmentName(t, d), to: name || t(`garments.${key}`) }),
        body: t("orders.confirmChangeGarmentBody"),
        ok: t("orders.changeGarment"),
        icon: "edit",
      });
      if (!ok) return;
    }
    update(id, (x) => ({ ...x, garment: key, name, design: {}, text: prefill({ ...x, garment: key, name, text: {} }, customer) }));
  }

  function setDesign(id: string, option: string, value: string | undefined) {
    update(id, (d) => {
      const design = { ...d.design };
      if (value === undefined) delete design[option];
      else design[option] = value;
      return { ...d, design };
    });
  }

  /** A drawing for a design option replaces the earlier one for that option (one picture per design). */
  function addPending(id: string, kind: PendingPhoto["kind"], blob: Blob, designKey?: string) {
    update(id, (d) => {
      const old = designKey ? d.photos.filter((p) => p.designKey === designKey) : [];
      old.forEach((p) => URL.revokeObjectURL(p.url));
      const kept = d.photos.filter((p) => !old.includes(p));
      return { ...d, photos: [...kept, { blob, kind, url: URL.createObjectURL(blob), designKey }] };
    });
  }

  async function addPhotoFile(id: string, kind: PendingPhoto["kind"], file: File) {
    try {
      addPending(id, kind, await compressPhoto(file));
    } catch (e) {
      setErr(t(e instanceof PhotoTooBig ? "error.original_too_big" : "error.server"));
    }
  }

  /** Room for one more photo on this cloth (photos already saved count too). */
  const roomFor = (d: Draft) => d.photos.length < MAX_PHOTOS - existingPhotos(d.id);

  /** "Own" design: straight to the drawing pad; the design is named when the drawing is done. */
  function drawOwn(d: Draft, option: string) {
    // Drawing again replaces the old drawing, so it needs no new room.
    const redraw = d.photos.some((p) => p.designKey === option) || !!designPhoto(d.id, option);
    if (!redraw && !roomFor(d)) return setErr(t("error.too_many_photos"));
    setErr(null);
    setDrawFor({ id: d.id, option });
  }

  // Rule: the last cloth can't be removed (an order needs one). Ask first, saying what goes with it.
  async function removeGarment(id: string) {
    const i = items.findIndex((d) => d.id === id);
    const d = items[i];
    if (!d || items.length < 2) return;
    const typed = Object.values(d.text).some((v) => v?.trim());
    const photos = existingPhotos(id) + d.photos.length;
    const ok = await ask({
      title: t("orders.confirmRemoveGarment", { item: `${label(i)} · ${garmentName(t, d)}` }),
      body:
        typed || photos ? (
          <ul className="list-disc pl-5">
            {typed && <li>{t("orders.removeLosesMeasure")}</li>}
            {photos > 0 && <li>{t("orders.removeLosesPhotos", { n: photos })}</li>}
          </ul>
        ) : undefined,
      ok: t("orders.removeGarment"),
      danger: true,
      icon: "trash",
    });
    if (!ok) return;
    d.photos.forEach((p) => URL.revokeObjectURL(p.url));
    setItems((all) => all.filter((x) => x.id !== id));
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
  /** The saved drawing of one design option of a cloth (editing an order). */
  const designPhoto = (itemId: string, option: string) => order?.photos.find((p) => p.itemId === itemId && p.designKey === option);
  const payments = me.shop.usesPayments;

  // ---- What must be filled in before saving ----
  const needs = new Map<string, ItemNeeds>(
    items.map((d) => {
      const g = garmentByKey(d.garment)!;
      const m = missingRequired(d.garment, g.fields.filter((f) => d.text[f]?.trim()));
      return [d.id, { ...m, name: g.key === "custom" && !d.name.trim() }];
    }),
  );
  const badItems = items.filter((d) => needsCount(needs.get(d.id)!) > 0);
  // A new order can't be due in the past; an old one may keep its date.
  const dueOk = isValidDate(due) && (due >= today || (editing && due === order.dueDate));
  const totalOk = !payments || (totalN !== null && !Number.isNaN(totalN) && totalN > 0);
  const done = { customer: !!customer, clothes: items.length > 0 && !badItems.length, due: dueOk, money: totalOk };
  const left = (done.customer ? 0 : 1) + (items.length ? badItems.length : 1) + (dueOk ? 0 : 1) + (totalOk ? 0 : 1);

  /** The list shown after a save attempt; each line jumps to its place. */
  const problems: { key: string; text: string; go: () => void }[] = [];
  if (!customer) problems.push({ key: "c", text: t("error.pick_customer"), go: () => scrollTo("step-customer") });
  if (!items.length) problems.push({ key: "g", text: t("error.pick_garment"), go: () => setSheet({ mode: "add" }) });
  items.forEach((d, i) => {
    const n = needs.get(d.id)!;
    if (!needsCount(n)) return;
    const what = [
      ...(n.name ? [t("orders.customName")] : []),
      ...n.fields.map((f) => t(fieldLabel(f, garmentByKey(d.garment)?.fields))),
      ...(n.any ? [t("orders.oneMeasure")] : []),
    ].join(", ");
    problems.push({ key: d.id, text: `${label(i)} · ${garmentName(t, d)}: ${what}`, go: () => open(d.id) });
  });
  if (!dueOk) problems.push({ key: "d", text: t(due && due < today ? "error.past_date" : "error.pick_date"), go: () => scrollTo("step-due") });
  if (!totalOk) problems.push({ key: "m", text: t("error.total_required"), go: () => scrollTo("step-money") });

  async function save() {
    setErr(null);
    setTried(true);
    // Numbers that aren't numbers ("1o") are marked on their cloth.
    const body: OrderItemInput[] = [];
    let firstBad: string | null = null;
    const checked = items.map((d) => {
      const g = garmentByKey(d.garment)!;
      const { values, bad } = fromText(d.text, g.fields);
      if (bad.length && !firstBad) firstBad = d.id;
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
      open(firstBad);
      return setErr(t("error.measure"));
    }
    if (problems.length) {
      problems[0].go();
      return;
    }
    if (payments && Number.isNaN(advanceN)) return setErr(t("error.measure"));
    if (payments && totalN !== null && advanceN !== null && advanceN > totalN) return setErr(t("error.advance_over_total"));

    const common = {
      items: body,
      notes: notes.trim() || null,
      dueDate: due,
      ...(payments ? { totalAmount: totalN, advanceAmount: advanceN } : {}),
    };
    setBusy(true);
    try {
      let savedId: string;
      if (editing) {
        const patch: OrderPatch = { ...common, baseUpdatedAt: order.updatedAt };
        await api("PATCH", `/orders/${order.id}`, patch);
        savedId = order.id;
      } else {
        const create: OrderCreate = { ...common, id: orderId, customerId: customer!.id };
        savedId = (await api<OrderDetail>("POST", "/orders", create)).id;
        clearDraft();
      }
      // Photos go up after the order is saved, each tied to its cloth.
      let failed = 0;
      for (const d of items) {
        for (const p of d.photos) {
          try {
            await uploadPhoto(savedId, p.kind, p.blob, d.id, p.designKey);
          } catch {
            failed++;
          }
        }
      }
      clearApiCache();
      dirtyRef.current = () => false;
      if (editing && !failed) goBack();
      else navigate(`/orders/${savedId}?${editing ? "" : "new=1"}${failed ? `&failed=${failed}` : ""}`, { replace: true });
    } catch (e) {
      setErr(t(...errorText(e)));
    } finally {
      setBusy(false);
    }
  }

  const drawItem = items.find((d) => d.id === drawFor?.id);
  const item3d = items.find((d) => d.id === view3d);
  const changing = sheet?.mode === "change" ? items.find((d) => d.id === sheet.id) : undefined;
  const saveLabel = editing ? t("common.save") : t("orders.save");

  return (
    <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start lg:gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
      <div className="flex flex-col gap-4">
        {/* 1. Customer */}
        <Card title={t("orders.customer")} step={1} done={done.customer} id="step-customer" alert={tried && !customer}>
          {customer ? (
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-3">
                <Avatar name={customer.name} />
                <div className="min-w-0">
                  <p className="truncate text-xl font-semibold">{customer.name}</p>
                  <p className="text-base text-muted">{formatPhone(customer.phone)}</p>
                </div>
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

        {/* 2. Clothes: one card each, one open at a time */}
        <h2 className="-mb-1 flex items-center gap-2 px-1 text-xl font-semibold tracking-tight">
          <StepBadge step={2} done={done.clothes} />
          {t("orders.clothes")}
          {items.length > 0 && <span className="text-base font-normal text-muted">({items.length})</span>}
        </h2>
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
                needs={needs.get(d.id)!}
                tried={tried}
                canAddPhoto={roomFor(d)}
                showPhotosNote={editing && existingPhotos(d.id) > 0}
                onChange={(fn) => update(d.id, fn)}
                onNameDone={() => update(d.id, (x) => ({ ...x, text: prefill(x, customer) }))}
                onChangeGarment={() => setSheet({ mode: "change", id: d.id })}
                onDesign={(k, v) => setDesign(d.id, k, v)}
                onOwn={(k) => drawOwn(d, k)}
                savedDesignPhoto={(k) => designPhoto(d.id, k)?.id}
                onPhoto={(kind, f) => addPhotoFile(d.id, kind, f)}
                onDraw={() => setDrawFor({ id: d.id })}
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
            className={`flex min-h-32 flex-col items-center justify-center gap-2 rounded-card border-2 border-dashed bg-brand-soft/40 p-4 text-brand hover:bg-brand-soft ${
              tried ? "border-red-400" : "border-brand/50"
            }`}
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
          <Card title={t("orders.dueDate")} step={3} done={done.due} id="step-due" alert={tried && !dueOk}>
            <DatePicker value={due} onChange={setDue} min={today} />
          </Card>
        </Reveal>

        {/* 4. Money (only when the shop uses payments), for the whole order */}
        {payments && (
          <Reveal>
            <Card title={t("orders.price")} step={4} done={done.money} id="step-money" alert={tried && !totalOk}>
              <div className="grid grid-cols-2 gap-3">
                <Field
                  label={t("orders.total")}
                  mark
                  inputMode="numeric"
                  value={total}
                  onChange={(e) => setTotal(e.target.value)}
                  error={tried && !totalOk ? t("error.total_required") : null}
                />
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

        {tried && problems.length > 0 && (
          <section role="alert" className="rounded-card border border-red-200 bg-red-50 p-4">
            <h3 className="mb-2 flex items-center gap-2 text-lg font-semibold text-red-900">
              <Icon name="alert" size={20} />
              {t("orders.stillToFill")}
            </h3>
            <ul className="flex flex-col gap-1">
              {problems.map((p) => (
                <li key={p.key}>
                  <button type="button" onClick={p.go} className="flex min-h-12 w-full items-center gap-2 rounded-xl bg-white px-3 text-left text-lg text-red-900">
                    <span className="min-w-0 flex-1">{p.text}</span>
                    <Icon name="forward" size={18} />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
        <FormError text={err} />
        {/* Phones use the bar fixed at the bottom instead. */}
        <div className="hidden lg:block">
          <SaveButton busy={busy} onClick={save} label={saveLabel} left={left} />
        </div>
        <div className="h-24 lg:hidden" aria-hidden="true" />
      </aside>

      {/* Phones: Save always in reach of the thumb, with how much is left to fill. */}
      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-gray-200 bg-white/95 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 shadow-[0_-4px_16px_rgba(0,0,0,0.06)] backdrop-blur lg:hidden">
        <div className="mx-auto max-w-2xl">
          <SaveButton busy={busy} onClick={save} label={saveLabel} left={left} />
        </div>
      </div>

      {sheet && (
        <GarmentSheet
          mode={sheet.mode}
          keys={me.shop.garments}
          customNames={me.shop.customGarments}
          current={changing?.garment}
          currentName={changing?.name}
          onClose={() => setSheet(null)}
          onDone={(picks) => (sheet.mode === "add" ? addClothes(picks) : picks[0] && changeGarment(sheet.id, picks[0].garment, true, picks[0].name))}
        />
      )}

      {drawItem && (
        <DrawPad
          garment={drawItem.garment}
          onClose={() => setDrawFor(null)}
          onDone={(jpeg) => {
            const option = drawFor?.option;
            addPending(drawItem.id, "sketch", jpeg, option);
            // Name the drawn design, unless it already has the tailor's own words (drawn again).
            if (option) {
              const cur = drawItem.design[option];
              const known = garmentByKey(drawItem.garment)?.design.find((o) => o.key === option)?.values.includes(cur ?? "");
              if (!cur || known) setDesign(drawItem.id, option, ownDesignName(t, option, customer?.name ?? null));
            }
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
            garments={me.shop.garments}
            onGarment={(k) => changeGarment(item3d.id, k, false)}
            onDesign={(k, v) => setDesign(item3d.id, k, v)}
            onSnapshot={(jpeg) => addPending(item3d.id, "sketch", jpeg)}
            onClose={() => setView3d(null)}
          />
        </Suspense>
      )}
    </div>
  );
}

/** Save, with "3 left to fill" above it until everything needed is there. */
function SaveButton({ busy, onClick, label, left }: { busy: boolean; onClick: () => void; label: string; left: number }) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-1.5">
      <p className={`text-center text-base font-medium ${left ? "text-amber-800" : "text-green-700"}`} aria-live="polite">
        {left ? t("orders.leftN", { count: left }) : `✓ ${t("orders.allFilled")}`}
      </p>
      <PrimaryButton busy={busy} onClick={onClick}>
        <span className="inline-flex items-center gap-2">
          <Icon name="check" />
          {label}
        </span>
      </PrimaryButton>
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
  needs,
  tried,
  canAddPhoto,
  showPhotosNote,
  onChange,
  onNameDone,
  onChangeGarment,
  onDesign,
  onOwn,
  savedDesignPhoto,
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
  /** What this cloth still needs before saving. */
  needs: ItemNeeds;
  /** A save was tried: show what's missing in red. */
  tried: boolean;
  canAddPhoto: boolean;
  showPhotosNote: boolean;
  onChange: (fn: (d: Draft) => Draft) => void;
  onNameDone: () => void;
  onChangeGarment: () => void;
  onDesign: (option: string, value: string | undefined) => void;
  /** "Own" design tile: opens the drawing pad for this option. */
  onOwn: (option: string) => void;
  /** Id of the saved drawing for a design option (editing an order), if any. */
  savedDesignPhoto: (option: string) => string | undefined;
  onPhoto: (kind: PendingPhoto["kind"], f: File) => Promise<void>;
  onDraw: () => void;
  on3d: () => void;
  onRemove: () => void;
}) {
  const { t } = useTranslation();
  const g = garmentByKey(d.garment)!;
  const left = needsCount(needs);
  const filled = g.fields.filter((f) => d.text[f]?.trim()).length;
  const stitcher = staff.find((s) => s.id === d.staffId)?.name;
  // A drawing of an own design shows in its design tile, not among the sketches.
  const inTile = (p: PendingPhoto) => !!p.designKey && isOwnDesign(d.garment, p.designKey, d.design[p.designKey]);
  const ownImage = (option: string): string | undefined => {
    if (!isOwnDesign(d.garment, option, d.design[option])) return undefined;
    const pending = d.photos.find((p) => p.designKey === option);
    if (pending) return pending.url;
    const saved = savedDesignPhoto(option);
    return saved ? `/api/photos/${saved}` : undefined;
  };
  const [viewing, setViewing] = useState<string | null>(null);
  const viewSrc = viewing ? ownImage(viewing) : undefined;
  const thumbs = (kind: PendingPhoto["kind"]) =>
    d.photos.filter((p) => p.kind === kind && !inTile(p)).map((p) => ({ key: p.url, src: p.url, alt: t(`photo.${kind}`) }));
  const removePhoto = (url: string) => {
    URL.revokeObjectURL(url);
    onChange((x) => ({ ...x, photos: x.photos.filter((p) => p.url !== url) }));
  };

  return (
    <section
      id={`item-${d.id}`}
      className={`seam scroll-mt-20 overflow-hidden rounded-card border bg-white shadow-card transition-colors ${
        open ? "border-brand/40" : "border-gray-200/70"
      } ${d.bad.length || (tried && left) ? "!border-red-400" : ""}`}
    >
      {/* Header: always visible. Tap to open or close this cloth. */}
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex w-full items-center gap-3 p-3 text-left hover:bg-gray-50 md:px-4">
        <span className="flex h-12 min-w-12 shrink-0 items-center justify-center rounded-xl bg-brand px-2 text-lg font-bold text-white">{label}</span>
        <span className="shrink-0" aria-hidden="true">
          <GarmentArt garment={d.garment} size={44} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-xl font-semibold">
            {garmentName(t, d)}
            {d.quantity > 1 ? ` ×${d.quantity}` : ""}
          </span>
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-base text-muted">
            {/* Colour always with words: green "Complete" or amber/red "3 to fill". */}
            {left ? (
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 text-sm font-semibold ${
                  tried ? "bg-red-100 text-red-800" : "bg-amber-100 text-amber-900"
                }`}
              >
                <Icon name="alert" size={14} />
                {t("orders.toFillN", { count: left })}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-green-100 px-2 text-sm font-semibold text-green-800">
                <Icon name="check" size={14} />
                {t("orders.complete")}
              </span>
            )}
            <span className="inline-flex items-center gap-2">
              {t("orders.measuredOf", { n: filled, total: g.fields.length })}
              {/* How much is measured, as a measuring tape. */}
              <span className="tape-track inline-block w-14" aria-hidden="true">
                <span className="tape block" style={{ width: `${g.fields.length ? (filled / g.fields.length) * 100 : 0}%` }} />
              </span>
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
              mark
              error={tried && needs.name ? t("error.custom_name") : null}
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
                <DesignPicker
                  key={`${g.key}-${o.key}`}
                  option={o}
                  value={d.design[o.key]}
                  onChange={(v) => onDesign(o.key, v)}
                  onOwn={() => onOwn(o.key)}
                  ownImage={ownImage(o.key)}
                  onView={() => setViewing(o.key)}
                />
              ))}
              {viewing && viewSrc && (
                <PhotoViewer
                  src={viewSrc}
                  title={`${t(`design.${viewing}`)} · ${d.design[viewing] ?? ""}`}
                  onClose={() => setViewing(null)}
                  actions={
                    <PrimaryButton
                      onClick={() => {
                        const k = viewing;
                        setViewing(null);
                        onOwn(k);
                      }}
                    >
                      <Icon name="pen" />
                      {t("photo.drawAgain")}
                    </PrimaryButton>
                  }
                />
              )}
            </div>
          )}

          <div>
            <h3 className="text-lg font-semibold">
              {t("orders.measurements")} ({unit})
            </h3>
            <p className="mb-2 text-base text-muted">
              {t("orders.measureHint")} {g.required.length ? t("orders.requiredHint") : t("orders.oneMeasureHint")}
            </p>
            <MeasureGrid
              fields={g.fields}
              value={d.text}
              onChange={(text) => onChange((x) => ({ ...x, text }))}
              bad={d.bad}
              required={g.required}
              showMissing={tried}
            />
            {tried && needs.any && <p className="mt-2 text-base font-medium text-red-700">{t("orders.oneMeasureHint")}</p>}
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
