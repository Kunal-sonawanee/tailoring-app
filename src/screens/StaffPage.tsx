// Staff: who works here and how much each one has: in work (and how many late), stitched and waiting,
// delivered, stitched this month, and everything ever given. Counted in pieces (a blouse ×2 = 2).
// Add a name here; remove one (kept on old orders). "See orders" opens Orders filtered to that person.
import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { Staff, StaffWork } from "../../shared/schemas";
import { api, errorText } from "../api";
import { Empty, Page, Pending } from "../components/Page";
import { Card, Field, FormError, OutlineButton } from "../components/ui";
import { Icon, type IconName } from "../components/icons";
import { ask } from "../components/Confirm";
import { Avatar } from "./Customers";
import { useApi, clearApiCache } from "../useApi";
import { navigate } from "../router";
import { useMe } from "../me";

const NONE: StaffWork = { staffId: null, working: 0, late: 0, ready: 0, delivered: 0, doneThisMonth: 0, total: 0 };

/** Small tiles; colour always comes with the word. */
const TILES: { key: keyof Omit<StaffWork, "staffId" | "working">; icon: IconName; tone: string }[] = [
  { key: "late", icon: "alert", tone: "bg-red-50 text-red-900" },
  { key: "ready", icon: "check", tone: "bg-green-50 text-green-900" },
  { key: "delivered", icon: "bag", tone: "bg-gray-50 text-ink" },
  { key: "doneThisMonth", icon: "calendar", tone: "bg-brand-soft/60 text-brand-dark" },
  { key: "total", icon: "list", tone: "bg-gray-50 text-ink" },
];

export function StaffPage() {
  const { t } = useTranslation();
  const { me } = useMe();
  const staff = useApi<Staff[]>("/staff");
  const work = useApi<StaffWork[]>("/staff/work");
  const [name, setName] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const owner = me.user.role === "owner";

  const workOf = (id: string | null) => work.data?.find((w) => w.staffId === id) ?? { ...NONE, staffId: id };
  const active = (staff.data ?? []).filter((s) => s.active);
  const left = (staff.data ?? []).filter((s) => !s.active && workOf(s.id).total > 0);
  const unassigned = workOf(null);
  const inWork = (work.data ?? []).reduce((n, w) => n + w.working, 0);

  async function run(fn: () => Promise<unknown>) {
    setErr(null);
    setBusy(true);
    try {
      await fn();
      clearApiCache();
      await Promise.all([staff.reload(), work.reload()]);
    } catch (e) {
      setErr(t(...errorText(e)));
    } finally {
      setBusy(false);
    }
  }

  const add = () =>
    name.trim() &&
    run(async () => {
      await api("POST", "/staff", { name: name.trim() });
      setName("");
    });

  // Rule: say how much unfinished work the person still has before removing them.
  async function remove(s: Staff) {
    const w = workOf(s.id);
    const ok = await ask({
      title: t("staff.confirmRemoveTitle", { name: s.name }),
      body: (
        <>
          <p>{t("staff.confirmRemove")}</p>
          {w.working > 0 && (
            <p className="mt-2 rounded-xl bg-gold-soft px-3 py-2 font-medium text-amber-950">{t("staff.removeHasWork", { count: w.working, name: s.name })}</p>
          )}
        </>
      ),
      ok: t("staff.remove"),
      danger: true,
      icon: "trash",
    });
    if (ok) void run(() => api("PATCH", `/staff/${s.id}`, { active: false }));
  }

  return (
    <Page title={t("staff.title")} back>
      {!staff.data || !work.data ? (
        <Pending error={staff.error ?? work.error} onRetry={() => void Promise.all([staff.reload(), work.reload()])} />
      ) : (
        <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start lg:gap-6">
          <div className="flex flex-col gap-4">
            {/* The shop's whole load in one line. */}
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-card border border-gray-200/70 bg-white p-4 shadow-card">
                <p className="text-base text-muted">{t("staff.work.working")}</p>
                <p className="text-3xl font-bold">{inWork}</p>
              </div>
              <div className={`rounded-card border p-4 shadow-card ${unassigned.working ? "border-amber-200 bg-amber-50" : "border-gray-200/70 bg-white"}`}>
                <p className="text-base text-muted">{t("staff.unassigned")}</p>
                <p className="text-3xl font-bold">{unassigned.working}</p>
              </div>
            </div>
            {unassigned.working > 0 && <p className="-mt-2 text-base text-muted">{t("staff.unassignedHint")}</p>}

            {active.length ? (
              <ul className="grid gap-3 xl:grid-cols-2">
                {active.map((s) => (
                  <StaffCard key={s.id} s={s} w={workOf(s.id)} busy={busy} canRemove={owner} onRemove={() => remove(s)} />
                ))}
              </ul>
            ) : (
              <Empty text={t("staff.empty")} icon="users" />
            )}

            {left.length > 0 && (
              <Card title={t("staff.left")}>
                <ul className="flex flex-col divide-y divide-gray-100">
                  {left.map((s) => (
                    <li key={s.id} className="flex min-h-12 items-center justify-between gap-2 text-lg text-muted">
                      <span>{s.name}</span>
                      <span>{t("staff.piecesTotal", { count: workOf(s.id).total })}</span>
                    </li>
                  ))}
                </ul>
              </Card>
            )}
          </div>

          {owner && (
            <aside className="lg:sticky lg:top-20">
              <Card title={t("staff.add")}>
                <p className="mb-3 text-base text-muted">{t("staff.hint")}</p>
                <form
                  className="flex flex-col gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void add();
                  }}
                >
                  <Field label={t("staff.name")} placeholder={t("staff.namePlaceholder")} maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
                  <OutlineButton type="submit" disabled={busy || !name.trim()} className="border-brand text-brand">
                    <Icon name="plus" />
                    {t("staff.add")}
                  </OutlineButton>
                </form>
                <FormError text={err} />
              </Card>
            </aside>
          )}
        </div>
      )}
    </Page>
  );
}

function StaffCard({ s, w, busy, canRemove, onRemove }: { s: Staff; w: StaffWork; busy: boolean; canRemove: boolean; onRemove: () => void }) {
  const { t } = useTranslation();
  return (
    <li className="flex flex-col gap-3 rounded-card border border-gray-200/70 bg-white p-4 shadow-card">
      <div className="flex items-center gap-3">
        <Avatar name={s.name} />
        <span className="min-w-0 flex-1 truncate text-xl font-semibold">{s.name}</span>
        {/* Main number: what's on their table now. */}
        <span className="text-right">
          <span className="block text-3xl font-bold leading-none">{w.working}</span>
          <span className="text-sm text-muted">{t("staff.work.working")}</span>
        </span>
      </div>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
        {TILES.map(({ key, icon, tone }) => (
          <div key={key} className={`flex flex-col gap-0.5 rounded-xl p-2 ${tone} ${key === "late" && !w.late ? "!bg-gray-50 !text-ink" : ""}`}>
            <span className="text-[22px] font-bold leading-tight">{w[key]}</span>
            <span className="text-sm leading-tight">
              <Icon name={icon} size={14} className="mr-1 inline-block align-[-2px]" />
              {t(`staff.work.${key}`)}
            </span>
          </div>
        ))}
      </div>
      <div className="flex gap-2">
        <OutlineButton onClick={() => navigate(`/orders?staff=${s.id}`)} className="flex-1">
          <Icon name="list" size={18} />
          {t("staff.seeOrders")}
        </OutlineButton>
        {canRemove && (
          <OutlineButton onClick={onRemove} disabled={busy} className="text-red-700">
            <Icon name="trash" size={18} />
            {t("staff.remove")}
          </OutlineButton>
        )}
      </div>
    </li>
  );
}
