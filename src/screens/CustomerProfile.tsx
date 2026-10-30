import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { Phone, MessageCircle, Pencil, Ruler, History, Send, MapPin, StickyNote } from "lucide-react";
import { useCustomer, useGarments, useMe } from "../api/hooks";
import { useI18n } from "../i18n";
import { Button, ErrorBox, LinkButton, Loading, TopBar } from "../components/ui";
import { Toast } from "../components/Toast";
import { MeasurementGrid } from "../components/MeasurementGrid";
import { formatPhone } from "../../shared/phone";
import { garmentLabel, measurementShareText, waLink } from "../../shared/whatsapp";

export function CustomerProfile() {
  const { id = "" } = useParams();
  const { t, lang, formatDate } = useI18n();
  const navigate = useNavigate();
  const profile = useCustomer(id);
  const garments = useGarments();
  const me = useMe();
  const [picked, setPicked] = useState<string | null>(null);

  if (profile.isPending || garments.isPending) return <Loading />;
  if (profile.isError) return <ErrorBox error={profile.error} onRetry={() => profile.refetch()} />;
  if (garments.isError) return <ErrorBox error={garments.error} onRetry={() => garments.refetch()} />;

  const { customer: c, latest, counts } = profile.data;
  const byGarment = new Map(latest.map((m) => [m.garmentTypeId, m]));
  // Default tab: the most recently measured garment, else the first one.
  const newest = [...latest].sort((a, b) => b.takenAt - a.takenAt)[0];
  const activeId = picked ?? newest?.garmentTypeId ?? garments.data[0]?.id;
  const garment = garments.data.find((g) => g.id === activeId);
  const m = garment ? byGarment.get(garment.id) : undefined;

  const shareHref =
    garment && m && me.data
      ? waLink(
          measurementShareText({
            shopName: me.data.shop.name,
            customerName: c.name,
            customerNo: c.customerNo,
            garment,
            measurement: m,
            dateText: formatDate(m.takenAt),
            lang,
          }),
        )
      : null;

  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col">
      <Toast />
      <TopBar
        back="/"
        title={c.name}
        right={
          <Link
            to={`/customers/${c.id}/edit`}
            className="inline-flex min-h-12 items-center gap-1 rounded-xl px-2 font-semibold text-accent active:bg-accent-soft"
          >
            <Pencil className="size-5" aria-hidden />
            <span className="text-base">{t("editDetails")}</span>
          </Link>
        }
      />

      <main className="flex flex-1 flex-col gap-4 px-4 pt-4 pb-8">
        <section className="rounded-2xl border border-line bg-card p-4">
          <div className="flex items-start gap-3">
            <span className="num flex h-12 min-w-14 items-center justify-center rounded-lg bg-accent-soft px-2 text-xl font-bold text-accent">
              {c.customerNo}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-2xl leading-tight font-bold break-words">{c.name}</p>
              {c.area && (
                <p className="mt-1 flex items-center gap-1 text-muted">
                  <MapPin className="size-4 shrink-0" aria-hidden />
                  {c.area}
                </p>
              )}
              <p className="num mt-1 text-lg">{c.phone ? formatPhone(c.phone) : <span className="text-muted">{t("noMobile")}</span>}</p>
            </div>
          </div>
          {c.notes && (
            <p className="mt-3 flex gap-2 rounded-lg bg-paper p-3">
              <StickyNote className="mt-0.5 size-5 shrink-0 text-muted" aria-hidden />
              <span className="whitespace-pre-wrap">{c.notes}</span>
            </p>
          )}
          {c.phone && (
            <div className="mt-3 grid grid-cols-2 gap-2">
              <LinkButton icon={Phone} href={`tel:+${c.phone}`}>
                {t("call")}
              </LinkButton>
              <LinkButton icon={MessageCircle} href={`https://wa.me/${c.phone}`} variant="whatsapp">
                {t("whatsapp")}
              </LinkButton>
            </div>
          )}
        </section>

        <section>
          <h2 className="mb-2 text-lg font-bold">{t("measurements")}</h2>
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]" role="tablist">
            {garments.data.map((g) => {
              const active = g.id === activeId;
              const has = byGarment.has(g.id);
              return (
                <button
                  key={g.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setPicked(g.id)}
                  className={`inline-flex min-h-12 shrink-0 items-center gap-2 rounded-full border-2 px-4 font-semibold ${
                    active ? "border-accent bg-accent text-white" : "border-line bg-card text-ink"
                  }`}
                >
                  <Ruler className="size-5" aria-hidden />
                  <span>{garmentLabel(g, lang)}</span>
                  {has && <span className={`size-2.5 rounded-full ${active ? "bg-white" : "bg-ok"}`} aria-hidden />}
                </button>
              );
            })}
          </div>

          {garment && (
            <div className="mt-3 rounded-2xl border border-line bg-card p-4">
              {m ? (
                <>
                  <p className="text-muted">{t("takenOn", { date: formatDate(m.takenAt) })}</p>
                  <MeasurementGrid garment={garment} measurement={m} />
                  <div className="mt-4 flex flex-col gap-2">
                    <Button icon={Ruler} onClick={() => navigate(`/customers/${c.id}/measure/${garment.id}`)}>
                      {t("newMeasurement")}
                    </Button>
                    <div className="grid grid-cols-2 gap-2">
                      {(counts[garment.id] ?? 0) > 1 ? (
                        <Button
                          icon={History}
                          variant="secondary"
                          onClick={() => navigate(`/customers/${c.id}/history/${garment.id}`)}
                        >
                          {t("history", { n: counts[garment.id] - 1 })}
                        </Button>
                      ) : (
                        <span />
                      )}
                      {shareHref && (
                        <LinkButton icon={Send} href={shareHref} variant="whatsapp">
                          {t("sendToKarigar")}
                        </LinkButton>
                      )}
                    </div>
                  </div>
                </>
              ) : (
                <div className="flex flex-col items-center gap-3 py-4 text-center">
                  <p className="text-muted">{t("noMeasurementsFor", { garment: garmentLabel(garment, lang) })}</p>
                  <Button icon={Ruler} big onClick={() => navigate(`/customers/${c.id}/measure/${garment.id}`)}>
                    {t("takeMeasurement")}
                  </Button>
                </div>
              )}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
