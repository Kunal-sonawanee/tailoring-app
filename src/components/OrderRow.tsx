// One order in a list: colour bar, #no, customer, garment, due date, who stitches, WhatsApp, status chip.
// Tap the row → order page. Tap the status chip → one step forward. Tap WhatsApp → the message
// that fits the status (order received / ready); a tick shows it was already sent.
import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { OrderListItem } from "../../shared/schemas";
import { nextStatus, priority, waStageFor, type Priority, type Status } from "../../shared/orders";
import { formatDate } from "../../shared/dates";
import { api } from "../api";
import { navigate } from "../router";
import { itemsText } from "../garmentText";
import { sendWhatsApp } from "../whatsapp";
import { useMe } from "../me";
import { Icon } from "./icons";

export const BAR: Record<Priority, string> = {
  red: "bg-red-600",
  orange: "bg-orange-500",
  yellow: "bg-yellow-400",
  green: "bg-green-600",
  grey: "bg-gray-300",
};

export const STATUS_CHIP: Record<Status, string> = {
  received: "bg-blue-50 text-blue-900 ring-1 ring-blue-200",
  stitching: "bg-brand-soft text-brand-dark ring-1 ring-brand/20",
  ready: "bg-green-50 text-green-900 ring-1 ring-green-200",
  delivered: "bg-gray-100 text-gray-700 ring-1 ring-gray-200",
  cancelled: "bg-gray-100 text-gray-500 line-through ring-1 ring-gray-200",
};

/** Small dot inside the status chip, so each step is easy to spot. */
export const STATUS_DOT: Record<Status, string> = {
  received: "bg-blue-500",
  stitching: "bg-brand",
  ready: "bg-green-600",
  delivered: "bg-gray-400",
  cancelled: "bg-gray-300",
};

/** The word that goes with a colour: उशीर (late) for red, लवकर (soon) for orange. */
export function PriorityWord({ p }: { p: Priority }) {
  const { t } = useTranslation();
  if (p === "red") return <span className="rounded-full bg-red-50 px-2 font-semibold text-red-700 ring-1 ring-red-200">{t("priority.late")}</span>;
  if (p === "orange") return <span className="rounded-full bg-orange-50 px-2 font-semibold text-orange-700 ring-1 ring-orange-200">{t("priority.soon")}</span>;
  return null;
}

export function OrderRow({ order, onChanged }: { order: OrderListItem; onChanged?: () => void }) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const p = priority(order.status, order.dueDate);
  const next = nextStatus(order.status);
  const { me } = useMe();
  const stage = waStageFor(order.status);
  const sent = stage === "received" ? order.waReceivedAt : stage === "ready" ? order.waReadyAt : null;
  const stitchers = [...new Set(order.items.map((i) => i.staffName).filter(Boolean))].join(", ");

  async function whatsapp(e: React.MouseEvent) {
    e.stopPropagation();
    if (!stage) return;
    await sendWhatsApp(t, order, stage, { name: me.shop.name, usesPayments: me.shop.usesPayments });
    onChanged?.();
  }

  async function advance(e: React.MouseEvent) {
    e.stopPropagation();
    if (!next || busy) return;
    setBusy(true);
    try {
      await api("POST", `/orders/${order.id}/status`, { status: next });
      onChanged?.();
    } finally {
      setBusy(false);
    }
  }

  return (
    <li
      onClick={() => navigate(`/orders/${order.id}`)}
      className="flex cursor-pointer overflow-hidden rounded-card border border-gray-200/70 bg-white shadow-card transition-shadow hover:shadow-md active:bg-gray-50"
    >
      <span className={`w-1.5 shrink-0 ${BAR[p]}`} aria-hidden="true" />
      {/* The name gets the full width; WhatsApp and the status chip sit beside the details below it. */}
      <div className="flex min-w-0 flex-1 flex-col gap-1 px-3 py-3 md:px-4">
        <div className="flex items-center gap-2">
          <span className="shrink-0 rounded-md bg-gray-100 px-1.5 text-base font-bold text-gray-700">#{order.orderNo}</span>
          <span className="truncate text-lg font-semibold">{order.customerName}</span>
        </div>
        <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <p className="truncate text-base">{itemsText(t, order.items)}</p>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-base text-muted">
            <span className="inline-flex items-center gap-1">
              <Icon name="calendar" size={15} />
              {formatDate(order.dueDate)}
            </span>
            <PriorityWord p={p} />
          </div>
          {stitchers && (
            <p className="flex items-center gap-1 truncate text-base text-muted">
              <Icon name="users" size={16} />
              {stitchers}
            </p>
          )}
        </div>
        {stage && (
          <button
            onClick={whatsapp}
            aria-label={t(stage === "received" ? "wa.sendReceived" : "wa.sendReady")}
            className={`relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full ${
              sent ? "bg-green-100 text-green-800" : "border-2 border-green-600 text-green-700"
            }`}
          >
            <Icon name="whatsapp" />
            {sent && (
              <span className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-green-700 text-xs text-white">
                ✓
              </span>
            )}
          </button>
        )}
        <button
          onClick={advance}
          disabled={!next || busy}
          className={`inline-flex min-h-12 shrink-0 items-center gap-1.5 rounded-full px-3 text-base font-medium ${STATUS_CHIP[order.status]} ${
            next ? "hover:brightness-95" : "cursor-default"
          }`}
        >
          <span className={`h-2 w-2 rounded-full ${STATUS_DOT[order.status]}`} aria-hidden="true" />
          {t(`status.${order.status}`)}
          {next ? " ›" : ""}
        </button>
        </div>
      </div>
    </li>
  );
}
