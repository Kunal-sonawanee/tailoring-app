import { useParams } from "react-router";
import { useCustomer, useGarments, useHistory } from "../api/hooks";
import { useI18n } from "../i18n";
import { ErrorBox, Loading, TopBar } from "../components/ui";
import { MeasurementGrid } from "../components/MeasurementGrid";
import { garmentLabel } from "../../shared/whatsapp";

export function MeasureHistory() {
  const { id = "", garmentId = "" } = useParams();
  const { t, lang, formatDate } = useI18n();
  const profile = useCustomer(id);
  const garments = useGarments();
  const history = useHistory(id, garmentId);

  const garment = garments.data?.find((g) => g.id === garmentId);
  const title = garment ? `${garmentLabel(garment, lang)} · ${t("historyTitle")}` : t("historyTitle");

  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col">
      <TopBar back={`/customers/${id}`} title={title} />
      {profile.data && <p className="px-4 pt-3 text-lg font-semibold">{profile.data.customer.name}</p>}
      {history.isPending || garments.isPending ? (
        <Loading />
      ) : history.isError ? (
        <ErrorBox error={history.error} onRetry={() => history.refetch()} />
      ) : !garment ? (
        <ErrorBox error={new Error("garment")} />
      ) : (
        <ol className="flex flex-col gap-3 px-4 pt-3 pb-8">
          {history.data.map((m, i) => (
            <li key={m.id} className={`rounded-2xl border bg-card p-4 ${i === 0 ? "border-accent" : "border-line"}`}>
              <p className="flex items-center gap-2 font-semibold">
                <span>{t("takenOn", { date: formatDate(m.takenAt) })}</span>
                {i === 0 && <span className="rounded-full bg-accent px-2 py-0.5 text-sm text-white">{t("latest")}</span>}
              </p>
              <MeasurementGrid garment={garment} measurement={m} />
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
