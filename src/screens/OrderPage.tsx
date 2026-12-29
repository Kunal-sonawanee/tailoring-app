// One order. Main action: move status one step forward. Back one step is a small link;
// Cancel lives in the ⋮ menu. One card per garment with who stitches it, its design, measurements and photos
// (up to 4 per garment; add a photo or a drawing, or remove one here).
import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { OrderDetail, OrderItemView, Photo } from "../../shared/schemas";
import { MAX_PHOTOS } from "../../shared/schemas";
import { fieldLabel, garmentByKey, type MeasureField } from "../../shared/garments";
import { itemNo, nextStatus, prevStatus, priority, waStageFor, type Status } from "../../shared/orders";
import { formatDate } from "../../shared/dates";
import { formatMoney } from "../../shared/money";
import { formatPhone } from "../../shared/phone";
import { api, errorText, uploadPhoto } from "../api";
import { compressPhoto, PhotoTooBig } from "../compress";
import { Page, Pending } from "../components/Page";
import { Card, FormError, OutlineButton, PrimaryButton } from "../components/ui";
import { Icon } from "../components/icons";
import { BAR, PriorityWord, STATUS_CHIP, STATUS_DOT } from "../components/OrderRow";
import { Avatar } from "./Customers";
import { DesignArt, GarmentArt } from "../components/DesignArt";
import { DrawPad } from "../components/DrawPad";
import { AddPhotoButton, PhotoViewer, Thumbs } from "../components/Photos";
import { designValueText, garmentName, isOwnDesign, itemsText } from "../garmentText";
import { sendWhatsApp } from "../whatsapp";
import { useApi, clearApiCache } from "../useApi";
import { navigate } from "../router";
import { useMe } from "../me";
import { ask } from "../components/Confirm";
import { History } from "../components/History";

export function OrderPage({ id, isNew, failedPhotos }: { id: string; isNew: boolean; failedPhotos: number }) {
  const { t } = useTranslation();
  const { me } = useMe();
  const { data: o, error, reload, put } = useApi<OrderDetail>(`/orders/${id}`);
  const [menu, setMenu] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [drawFor, setDrawFor] = useState<{ item: OrderItemView; option?: string } | null>(null);

  if (!o) {
    return (
      <Page title={t("orders.title")} back>
        <Pending error={error} onRetry={reload} />
      </Page>
    );
  }

  async function move(to: Status) {
    setBusy(true);
    setErr(null);
    try {
      put(await api<OrderDetail>("POST", `/orders/${id}/status`, { status: to }));
      clearApiCache();
    } catch (e) {
      setErr(t(...errorText(e)));
      void reload();
    } finally {
      setBusy(false);
      setMenu(false);
    }
  }

  /** designKey: the drawing of one own design (e.g. front neck); it replaces the earlier drawing of that design. */
  async function addPhoto(itemId: string | null, kind: "fabric" | "sketch", source: File | Blob, designKey?: string) {
    setErr(null);
    try {
      const jpeg = source instanceof File ? await compressPhoto(source) : source;
      await uploadPhoto(id, kind, jpeg, itemId, designKey);
      await reload();
    } catch (e) {
      setErr(e instanceof PhotoTooBig ? t("error.original_too_big") : t(...errorText(e)));
    }
  }

  async function deletePhoto(photoId: string) {
    setErr(null);
    try {
      await api("DELETE", `/photos/${photoId}`);
      await reload();
    } catch (e) {
      setErr(t(...errorText(e)));
    }
  }

  const next = nextStatus(o.status);
  const prev = prevStatus(o.status);
  const p = priority(o.status, o.dueDate);
  const canCancel = o.status !== "delivered" && o.status !== "cancelled";
  const canEdit = o.status !== "cancelled"; // a cancelled order is closed (the server refuses edits too)
  const balance = o.totalAmount !== null ? o.totalAmount - (o.advanceAmount ?? 0) : null;

  // Rules: a delivered order is edited only after a warning; cancelling reminds about any advance taken.
  async function edit() {
    if (o!.status === "delivered" && !(await ask({ title: t("orders.confirmEditDelivered"), body: t("orders.confirmEditDeliveredBody"), ok: t("common.edit"), icon: "edit" }))) return;
    navigate(`/orders/${id}/edit`);
  }
  async function cancel() {
    setMenu(false);
    const advance = me.shop.usesPayments ? (o!.advanceAmount ?? 0) : 0;
    const ok = await ask({
      title: t("orders.confirmCancelTitle", { no: o!.orderNo }),
      body: (
        <>
          <p>{t("orders.confirmCancel")}</p>
          {advance > 0 && (
            <p className="mt-2 rounded-xl bg-gold-soft px-3 py-2 font-medium text-amber-950">
              {t("orders.cancelAdvance", { amount: formatMoney(advance) })}
            </p>
          )}
        </>
      ),
      ok: t("orders.cancel"),
      danger: true,
      icon: "x",
    });
    if (ok) void move("cancelled");
  }

  return (
    <Page
      title={t("orders.orderNo", { no: o.orderNo })}
      back
      action={
        <div className="relative flex">
          {canEdit && (
            <button onClick={edit} className="flex h-12 items-center gap-1 rounded-xl px-2 text-lg text-brand">
              <Icon name="edit" />
              {t("common.edit")}
            </button>
          )}
          {canCancel && (
            <button onClick={() => setMenu((m) => !m)} className="flex h-12 w-12 items-center justify-center rounded-xl" aria-label="⋮">
              <Icon name="more" />
            </button>
          )}
          {menu && (
            <div className="absolute right-0 top-12 z-20 w-64 rounded-xl bg-white p-2 shadow-lg">
              <button
                onClick={cancel}
                className="flex h-12 w-full items-center gap-2 rounded-lg px-3 text-lg text-red-700 active:bg-red-50"
              >
                <Icon name="x" />
                {t("orders.cancel")}
              </button>
            </div>
          )}
        </div>
      }
    >
      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[22rem_minmax(0,1fr)] lg:items-start lg:gap-6 xl:grid-cols-[24rem_minmax(0,1fr)]">
      <div className="flex flex-col gap-4 lg:sticky lg:top-20">
      {isNew && (
        <p className="flex items-center gap-2 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-lg text-green-900">
          <Icon name="check" />
          {t("orders.created", { no: o.orderNo })}
        </p>
      )}
      {failedPhotos > 0 && <FormError text={t("orders.photoUploadFailed", { n: failedPhotos })} />}

      {/* Who, what, when */}
      <section className="flex overflow-hidden rounded-card border border-gray-200/70 bg-white shadow-card">
        <span className={`w-1.5 shrink-0 ${BAR[p]}`} aria-hidden="true" />
        <div className="flex flex-1 flex-col gap-3 p-4">
          <button
            onClick={() => navigate(`/customers/${o.customer.id}`)}
            className="-m-1 flex items-center gap-3 rounded-xl p-1 text-left hover:bg-gray-50"
          >
            <Avatar name={o.customer.name} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-xl font-semibold text-brand">{o.customer.name}</span>
              <span className="text-base text-muted">{formatPhone(o.customer.phone)}</span>
            </span>
            <Icon name="forward" size={20} className="text-gray-400" />
          </button>
          <p className="text-xl">{itemsText(t, o.items)}</p>
          <p className="flex flex-wrap items-center gap-2 text-[22px] font-semibold">
            <Icon name="calendar" className="text-muted" />
            {t("orders.due", { date: formatDate(o.dueDate) })}
            <PriorityWord p={p} />
          </p>
          <span className={`inline-flex items-center gap-1.5 self-start rounded-full px-3 py-1 text-lg font-medium ${STATUS_CHIP[o.status]}`}>
            <span className={`h-2 w-2 rounded-full ${STATUS_DOT[o.status]}`} aria-hidden="true" />
            {t(`status.${o.status}`)}
          </span>
        </div>
      </section>

      {/* Main action */}
      {next && (
        <PrimaryButton busy={busy} onClick={() => move(next)}>
          <span className="inline-flex items-center gap-2">
            <Icon name="forward" />
            {t("orders.moveTo", { status: t(`status.${next}`) })}
          </span>
        </PrimaryButton>
      )}
      {prev && o.status !== "cancelled" && (
        <button onClick={() => move(prev)} disabled={busy} className="flex h-12 items-center justify-center gap-2 text-lg text-muted">
          <Icon name="undo" size={18} />
          {t("orders.stepBack", { status: t(`status.${prev}`) })}
        </button>
      )}
      <WhatsAppButton order={o} onSent={reload} />
      <FormError text={err} />

      {isNew && (
        <OutlineButton onClick={() => navigate(`/orders/new?customer=${o.customer.id}`, { replace: true })}>
          {t("orders.another")}
        </OutlineButton>
      )}

      {me.shop.usesPayments && (
        <>
          {o.totalAmount !== null && <MoneyCard total={o.totalAmount} advance={o.advanceAmount} balance={balance} />}
          <OutlineButton onClick={() => navigate(`/orders/${id}/invoice`)} className="min-h-14">
            <Icon name="receipt" />
            {t("invoice.open")}
          </OutlineButton>
        </>
      )}

      {o.notes && (
        <Card title={t("orders.notes")}>
          <p className="whitespace-pre-wrap text-lg">{o.notes}</p>
        </Card>
      )}
      </div>

      <div className="flex flex-col gap-4">
      {o.items.map((item) => (
        <ItemView
          key={item.id}
          item={item}
          title={`${itemNo(o.orderNo, item.letter)} · ${garmentName(t, item)}`}
          unit={me.shop.unit === "cm" ? t("orders.unitCm") : t("orders.unitIn")}
          photos={o.photos.filter((p) => p.itemId === item.id)}
          onPhoto={(kind, f) => addPhoto(item.id, kind, f)}
          onDraw={(option) => setDrawFor({ item, option })}
          onDelete={deletePhoto}
          canEdit={canEdit}
        />
      ))}

      {/* Photos not tied to one garment (from before orders had several garments). */}
      {o.photos.some((p) => !p.itemId) && (
        <Card title={t("orders.photos")}>
          <PhotoThumbs photos={o.photos.filter((p) => !p.itemId)} onDelete={deletePhoto} />
        </Card>
      )}
      <History path={`/orders/${id}/history`} entity="order" />
      </div>
      </div>

      {drawFor && (
        <DrawPad
          garment={drawFor.item.garment}
          onClose={() => setDrawFor(null)}
          onDone={(jpeg) => {
            setDrawFor(null);
            void addPhoto(drawFor.item.id, "sketch", jpeg, drawFor.option);
          }}
        />
      )}
    </Page>
  );
}

function PhotoThumbs({ photos, onDelete }: { photos: Photo[]; onDelete: (id: string) => void }) {
  const { t } = useTranslation();
  return (
    <Thumbs
      items={photos.map((p) => ({ key: p.id, src: `/api/photos/${p.id}`, alt: t(`photo.${p.kind}`) }))}
      onRemove={async (pid) => (await ask({ title: t("photo.confirmDelete"), ok: t("common.delete"), danger: true, icon: "trash" })) && onDelete(pid)}
    />
  );
}

function ItemView({
  item,
  title,
  unit,
  photos,
  onPhoto,
  onDraw,
  onDelete,
  canEdit,
}: {
  item: OrderItemView;
  title: string;
  unit: string;
  photos: Photo[];
  onPhoto: (kind: "fabric" | "sketch", f: File) => Promise<void>;
  /** Opens the drawing pad; with an option, the drawing replaces that own design's picture. */
  onDraw: (option?: string) => void;
  onDelete: (id: string) => void;
  canEdit: boolean;
}) {
  const { t } = useTranslation();
  const g = garmentByKey(item.garment);
  const fields = (g?.fields ?? []).filter((f) => item.measurements[f] !== undefined) as MeasureField[];
  const canAdd = photos.length < MAX_PHOTOS;
  // A drawing of an own design shows in its design tile (tap to see it big), not among the sketches.
  const tilePhoto = (k: string) => (isOwnDesign(item.garment, k, item.design[k]) ? photos.find((p) => p.designKey === k) : undefined);
  const sketches = photos.filter((p) => p.kind !== "fabric" && !(p.designKey && tilePhoto(p.designKey)?.id === p.id));
  const [viewing, setViewing] = useState<string | null>(null);
  const viewPhoto = viewing ? tilePhoto(viewing) : undefined;
  const fabrics = photos.filter((p) => p.kind === "fabric");

  return (
    <section className="seam flex flex-col gap-4 rounded-card border border-gray-200/70 bg-white p-4 shadow-card md:p-5">
      <h2 className="flex items-center gap-3 text-xl font-semibold tracking-tight">
        <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-page" aria-hidden="true">
          <GarmentArt garment={item.garment} size={48} />
        </span>
        {title}
        {item.quantity > 1 ? ` ×${item.quantity}` : ""}
      </h2>

      {item.staffName && (
        <p className="flex items-center gap-2 self-start rounded-full bg-gold-soft px-3 py-1 text-lg text-amber-950">
          <Icon name="users" size={20} />
          {t("staff.stitchedBy")}: <span className="font-semibold">{item.staffName}</span>
        </p>
      )}

      {Object.keys(item.design).length > 0 && (
        <div>
          <h3 className="mb-2 text-lg font-semibold">{t("orders.design")}</h3>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 xl:grid-cols-5">
            {Object.entries(item.design).map(([k, v]) => {
              const art = g?.design.find((o) => o.key === k)?.art;
              const own = tilePhoto(k);
              if (own) {
                return (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setViewing(k)}
                    className="flex flex-col items-center gap-1 rounded-xl border-2 border-brand/40 bg-brand-soft p-1.5 text-center active:bg-brand-soft/60"
                  >
                    <span className="text-sm text-muted">{t(`design.${k}`)}</span>
                    <span className="relative">
                      <img src={`/api/photos/${own.id}`} alt={v} loading="lazy" className="h-16 w-16 rounded-lg border border-brand/30 bg-white object-cover" />
                      <span className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full bg-brand text-white shadow">
                        <Icon name="search" size={14} />
                      </span>
                    </span>
                    <span className="text-base font-semibold leading-tight">{v}</span>
                  </button>
                );
              }
              return (
                <div key={k} className="flex flex-col items-center rounded-xl border border-gray-200 bg-gray-50 p-1.5 text-center">
                  <span className="text-sm text-muted">{t(`design.${k}`)}</span>
                  {art && <DesignArt art={art} value={v} />}
                  <span className="text-base font-semibold leading-tight">{designValueText(t, item.garment, k, v)}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {viewing && viewPhoto && (
        <PhotoViewer
          src={`/api/photos/${viewPhoto.id}`}
          title={`${t(`design.${viewing}`)} · ${item.design[viewing]}`}
          onClose={() => setViewing(null)}
          actions={
            canEdit && (
              <>
                <OutlineButton
                  className="min-h-14 flex-1 border-red-300 bg-white text-red-700"
                  onClick={async () => {
                    if (!(await ask({ title: t("photo.confirmDelete"), ok: t("common.delete"), danger: true, icon: "trash" }))) return;
                    setViewing(null);
                    onDelete(viewPhoto.id);
                  }}
                >
                  <Icon name="trash" />
                  {t("common.delete")}
                </OutlineButton>
                <div className="flex-[2]">
                  <PrimaryButton
                    onClick={() => {
                      setViewing(null);
                      onDraw(viewing);
                    }}
                  >
                    <Icon name="pen" />
                    {t("photo.drawAgain")}
                  </PrimaryButton>
                </div>
              </>
            )
          }
        />
      )}

      {fields.length > 0 && (
        <div>
          <h3 className="mb-1 text-lg font-semibold">
            {t("orders.measurements")} ({unit})
          </h3>
          <dl className="grid grid-cols-2 gap-x-3 gap-y-1">
            {fields.map((f) => (
              <div key={f} className="flex items-baseline justify-between gap-2 border-b border-gray-100 py-1">
                <dt className="truncate text-base text-muted">{t(fieldLabel(f, g?.fields))}</dt>
                <dd className="text-[22px] font-semibold">{item.measurements[f]}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}

      <div className="flex flex-col gap-2">
        <h3 className="text-lg font-semibold">{t("orders.sketch")}</h3>
        <PhotoThumbs photos={sketches} onDelete={onDelete} />
        {canAdd && (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => onDraw()}
              className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl border-2 border-brand bg-white text-lg font-medium text-brand"
            >
              <Icon name="pen" />
              {t("orders.draw")}
            </button>
            <AddPhotoButton label={t("orders.addPhoto")} onFile={(f) => onPhoto("sketch", f)} />
          </div>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <h3 className="text-lg font-semibold">{t("orders.fabric")}</h3>
        <PhotoThumbs photos={fabrics} onDelete={onDelete} />
        {canAdd && <AddPhotoButton label={t("orders.addPhoto")} onFile={(f) => onPhoto("fabric", f)} />}
      </div>
    </section>
  );
}

/** "WhatsApp: Order received" on Received orders, "WhatsApp: Ready" on Ready ones. Shows when it was sent. */
function WhatsAppButton({ order: o, onSent }: { order: OrderDetail; onSent: () => void }) {
  const { t } = useTranslation();
  const { me } = useMe();
  const stage = waStageFor(o.status);
  if (!stage) return null;
  const sent = stage === "received" ? o.waReceivedAt : o.waReadyAt;
  async function send() {
    await sendWhatsApp(
      t,
      { ...o, customerName: o.customer.name, customerPhone: o.customer.phone },
      stage!,
      { name: me.shop.name, usesPayments: me.shop.usesPayments },
    );
    onSent();
  }
  return (
    <div className="flex flex-col gap-1">
      <button
        type="button"
        onClick={send}
        className={`flex h-14 w-full items-center justify-center gap-2 rounded-xl text-xl font-semibold ${
          sent ? "border-2 border-green-600 bg-white text-green-800" : "bg-green-600 text-white active:bg-green-700"
        }`}
      >
        <Icon name="whatsapp" />
        {t(stage === "received" ? "wa.sendReceived" : "wa.sendReady")}
      </button>
      {sent && <p className="text-center text-base text-green-800">✓ {t("wa.sent", { date: formatDate(sent) })}</p>}
    </div>
  );
}

function MoneyCard({ total, advance, balance }: { total: number; advance: number | null; balance: number | null }) {
  const { t } = useTranslation();
  return (
    <section className="rounded-card border border-gray-200/70 bg-white p-4 shadow-card">
      <dl className="grid grid-cols-3 gap-2 text-center">
        <div>
          <dt className="text-base text-muted">{t("orders.total")}</dt>
          <dd className="text-[22px] font-semibold">{formatMoney(total)}</dd>
        </div>
        <div>
          <dt className="text-base text-muted">{t("orders.advance")}</dt>
          <dd className="text-[22px] font-semibold">{formatMoney(advance ?? 0)}</dd>
        </div>
        <div className={`rounded-xl ${balance ? "bg-gold-soft" : "bg-green-50"}`}>
          <dt className="text-base text-muted">{t("orders.balance")}</dt>
          <dd className="text-[22px] font-bold">{formatMoney(balance ?? 0)}</dd>
        </div>
      </dl>
    </section>
  );
}
