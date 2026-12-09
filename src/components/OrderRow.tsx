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
  received: "bg-blue-100 text-blue-900",
  stitching: "bg-purple-100 text-purple-900",
  ready: "bg-green-100 text-green-900",
  delivered: "bg-gray-200 text-gray-800",
  cancelled: "bg-gray-100 text-gray-500 line-through",
};

/** The word that goes with a colour: उशीर (late) for red, लवकर (soon) for orange. */
export function PriorityWord({ p }: { p: Priority }) {
  const { t } = useTranslation();
  if (p === "red") return <span className="font-semibold text-red-700">{t("priority.late")}</span>;
  if (p === "orange") return <span className="font-semibold text-orange-700">{t("priority.soon")}</span>;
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
      className="flex cursor-pointer overflow-hidden rounded-xl bg-white shadow-sm active:bg-gray-50"
    >
      <span className={`w-2 shrink-0 ${BAR[p]}`} aria-hidden="true" />
      <div className="flex min-w-0 flex-1 items-center gap-2 px-3 py-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-2">
            <span className="text-lg font-bold">#{order.orderNo}</span>
            <span className="truncate text-lg">{order.customerName}</span>
          </div>
          <div className="flex flex-wrap gap-x-2 text-base text-muted">
            <span>{itemsText(t, order.items)}</span>
            <span>· {formatDate(order.dueDate)}</span>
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
          className={`min-h-12 shrink-0 rounded-full px-3 text-base font-medium ${STATUS_CHIP[order.status]} ${
            next ? "" : "cursor-default"
          }`}
        >
          {t(`status.${order.status}`)}
          {next ? " ›" : ""}
        </button>
      </div>
    </li>
  );
}
