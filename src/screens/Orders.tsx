// All orders: filter by status and by who is stitching, search by name, phone or order number.
// Two views: a list (newest first) or a month calendar by due date. The choice is remembered.
import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { OrderListItem, Staff } from "../../shared/schemas";
import { STATUSES } from "../../shared/orders";
import { Empty, Page, Pending } from "../components/Page";
import { ChipPicker } from "../components/ui";
import { OrderRow } from "../components/OrderRow";
import { OrderCalendar } from "../components/OrderCalendar";
import { Icon } from "../components/icons";
import { SearchBox, useDebounced } from "./Customers";
import { useApi } from "../useApi";
import { queryParam, useRoute } from "../router";

type View = "list" | "calendar";
const VIEW_KEY = "kt-orders-view";

function savedView(): View {
  try {
    return localStorage.getItem(VIEW_KEY) === "calendar" ? "calendar" : "list";
  } catch {
    return "list";
  }
}

export function Orders() {
  const { t } = useTranslation();
  const [view, setViewState] = useState<View>(savedView);
  const setView = (v: View) => {
    setViewState(v);
    try {
      localStorage.setItem(VIEW_KEY, v);
    } catch {
      /* private mode: just not remembered */
    }
  };
  const [status, setStatus] = useState<string | undefined>(undefined);
  const route = useRoute();
  // Opened from Staff → "See orders": starts filtered to that person.
  const [staffId, setStaffId] = useState<string | undefined>(() => queryParam(route, "staff") ?? undefined);
  const [q, setQ] = useState("");
  const query = useDebounced(q.trim());
  const params = new URLSearchParams();
  if (status) params.set("status", status);
  if (query) params.set("q", query);
  if (staffId) params.set("staff", staffId);
  // The list loads only in list view; the calendar loads its own month.
  const { data, error, reload } = useApi<OrderListItem[]>(view === "list" ? `/orders?${params}` : null);
  const { data: staff } = useApi<Staff[]>("/staff");
  const active = (staff ?? []).filter((s) => s.active);

  return (
    <Page title={t("orders.title")}>
      <div className="grid grid-cols-2 gap-1 rounded-2xl bg-gray-100 p-1 md:max-w-xs" role="tablist" aria-label={t("orders.viewAs")}>
        {(["list", "calendar"] as const).map((v) => (
          <button
            key={v}
            type="button"
            role="tab"
            aria-selected={view === v}
            onClick={() => setView(v)}
            className={`flex h-12 items-center justify-center gap-2 rounded-xl text-lg transition-colors ${
              view === v ? "bg-white font-semibold text-brand-dark shadow-card" : "text-muted"
            }`}
          >
            <Icon name={v} size={20} />
            {t(v === "list" ? "orders.viewList" : "orders.viewCalendar")}
          </button>
        ))}
      </div>
      <div className="md:max-w-xl">
        <SearchBox value={q} onChange={setQ} placeholder={`${t("customers.search")} / #`} />
      </div>
      <div className="no-scrollbar -mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
        <div className="flex w-max gap-2">
          <ChipPicker
            options={[{ value: "", label: t("orders.all") }, ...STATUSES.map((s) => ({ value: s, label: t(`status.${s}`) }))]}
            value={status ?? ""}
            onChange={(v) => setStatus(v || undefined)}
            allowClear={false}
          />
        </div>
      </div>
      {active.length > 0 && (
        <div className="no-scrollbar -mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
          <div className="flex w-max gap-2">
            <ChipPicker
              options={[{ value: "", label: t("staff.everyone") }, ...active.map((s) => ({ value: s.id, label: s.name }))]}
              value={staffId ?? ""}
              onChange={(v) => setStaffId(v || undefined)}
              allowClear={false}
            />
          </div>
        </div>
      )}
      {view === "calendar" ? (
        <OrderCalendar filters={params} />
      ) : !data ? (
        <Pending error={error} onRetry={reload} />
      ) : data.length ? (
        <ul className="grid gap-3 lg:grid-cols-2">
          {data.map((o) => (
            <OrderRow key={o.id} order={o} onChanged={reload} />
          ))}
        </ul>
      ) : (
        <Empty text={t("orders.empty")} />
      )}
    </Page>
  );
}
