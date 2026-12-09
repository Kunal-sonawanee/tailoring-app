// All orders: filter by status and by who is stitching, search by name, phone or order number.
import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { OrderListItem, Staff } from "../../shared/schemas";
import { STATUSES } from "../../shared/orders";
import { Empty, Page, Pending } from "../components/Page";
import { ChipPicker } from "../components/ui";
import { OrderRow } from "../components/OrderRow";
import { SearchBox, useDebounced } from "./Customers";
import { useApi } from "../useApi";

export function Orders() {
  const { t } = useTranslation();
  const [status, setStatus] = useState<string | undefined>(undefined);
  const [staffId, setStaffId] = useState<string | undefined>(undefined);
  const [q, setQ] = useState("");
  const query = useDebounced(q.trim());
  const params = new URLSearchParams();
  if (status) params.set("status", status);
  if (query) params.set("q", query);
  if (staffId) params.set("staff", staffId);
  const { data, error, reload } = useApi<OrderListItem[]>(`/orders?${params}`);
  const { data: staff } = useApi<Staff[]>("/staff");
  const active = (staff ?? []).filter((s) => s.active);

  return (
    <Page title={t("orders.title")}>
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
      {!data ? (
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
