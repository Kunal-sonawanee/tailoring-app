// The bill for one order, made to print on A4 or save as PDF (the phone's own Print → Save as PDF),
// or to send on WhatsApp as text. Buttons don't print; only the white bill does.
import { useTranslation } from "react-i18next";
import type { OrderDetail } from "../../shared/schemas";
import { formatDate, todayIST } from "../../shared/dates";
import { formatMoney } from "../../shared/money";
import { formatPhone } from "../../shared/phone";
import { itemNo } from "../../shared/orders";
import { Page, Pending } from "../components/Page";
import { OutlineButton, PrimaryButton } from "../components/ui";
import { Icon } from "../components/icons";
import { ShopLogo } from "../components/LogoPicker";
import { billAmounts, invoiceText } from "../invoice";
import { garmentName } from "../garmentText";
import { waUrl } from "../whatsapp";
import { useApi } from "../useApi";
import { useMe } from "../me";

export function Invoice({ id }: { id: string }) {
  const { t } = useTranslation();
  const { me } = useMe();
  const { data: o, error, reload } = useApi<OrderDetail>(`/orders/${id}`);
  const today = todayIST();

  if (!o) {
    return (
      <Page title={t("invoice.title")} back nav={false} narrow>
        <Pending error={error} onRetry={reload} />
      </Page>
    );
  }

  const { total, advance, balance, paid } = billAmounts(o);
  const sendWa = () => window.open(waUrl(o.customer.phone, invoiceText(t, o, me.shop, today)), "_blank", "noopener");

  return (
    <Page title={`${t("invoice.title")} #${o.orderNo}`} back nav={false} narrow>
      <div className="grid grid-cols-2 gap-3 print:hidden">
        <PrimaryButton onClick={() => window.print()}>
          <Icon name="printer" />
          {t("invoice.print")}
        </PrimaryButton>
        <OutlineButton onClick={sendWa} className="h-14 !border-green-600 bg-green-50 text-green-800 hover:!bg-green-100">
          <Icon name="whatsapp" />
          {t("invoice.whatsapp")}
        </OutlineButton>
      </div>
      <p className="text-base text-muted print:hidden">{t("invoice.printHint")}</p>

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
            <dd>{formatPhone(o.customer.phone)}</dd>
          </div>
          <div className="text-right">
            <dt className="text-[#625a73]">{t("invoice.date")}</dt>
            <dd className="text-lg font-semibold">{formatDate(today)}</dd>
            <dt className="mt-1 text-[#625a73]">{t("invoice.orderDate")}</dt>
            <dd>{formatDate(o.createdAt.slice(0, 10))}</dd>
          </div>
        </dl>

        <table className="w-full border-collapse text-left text-lg">
          <thead>
            <tr className="bg-[#f1eafd] text-base">
              <th className="rounded-l-lg px-3 py-2 font-semibold">{t("invoice.no")}</th>
              <th className="px-3 py-2 font-semibold">{t("invoice.item")}</th>
              <th className="rounded-r-lg px-3 py-2 text-right font-semibold">{t("invoice.qty")}</th>
            </tr>
          </thead>
          <tbody>
            {o.items.map((i) => (
              <tr key={i.id} className="border-b border-[#e5e1ee]">
                <td className="px-3 py-2 font-semibold text-[#625a73]">{itemNo(o.orderNo, i.letter)}</td>
                <td className="px-3 py-2">{garmentName(t, i)}</td>
                <td className="px-3 py-2 text-right">{i.quantity}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="mt-4 flex justify-end">
          <dl className="w-full max-w-xs text-lg">
            <div className="flex justify-between py-1">
              <dt>{t("invoice.total")}</dt>
              <dd className="font-semibold">{formatMoney(total)}</dd>
            </div>
            <div className="flex justify-between py-1">
              <dt>{t("invoice.advance")}</dt>
              <dd className="font-semibold">− {formatMoney(advance)}</dd>
            </div>
            <div className="mt-1 flex justify-between rounded-lg bg-[#fdf3dc] px-3 py-2 text-xl font-bold">
              <dt>{t("orders.balance")}</dt>
              <dd>{formatMoney(balance)}</dd>
            </div>
          </dl>
        </div>

        {paid && (
          <p className="mt-4 inline-flex items-center gap-2 rounded-lg border-2 border-green-700 px-3 py-1 text-lg font-bold text-green-800">
            <Icon name="check" />
            {t("invoice.paid")}
          </p>
        )}

        <footer className="mt-6 border-t border-[#e5e1ee] pt-3 text-center text-base text-[#625a73]">
          <p className="text-lg font-semibold text-[#1d1730]">{t("invoice.thanks")}</p>
          <p className="mt-1 text-sm">{t("app.name")}</p>
        </footer>
      </article>
    </Page>
  );
}
