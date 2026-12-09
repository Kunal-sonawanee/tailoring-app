// Shop settings: logo, language, unit, payments on/off, staff names, log out. Each tap saves at once.
import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { ShopPatch, Staff } from "../../shared/schemas";
import { api, errorText } from "../api";
import { Page } from "../components/Page";
import { Card, Choice, Field, FormError, OutlineButton } from "../components/ui";
import { Icon } from "../components/icons";
import { useMe } from "../me";
import { LogoPicker } from "../components/LogoPicker";
import { useApi, clearApiCache } from "../useApi";
import i18n from "../i18n";

export function Settings() {
  const { t } = useTranslation();
  const { me, reloadMe, logout } = useMe();
  const [err, setErr] = useState<string | null>(null);

  async function patch(body: ShopPatch) {
    setErr(null);
    try {
      await api("PATCH", "/shop", body);
      if (body.language) await i18n.changeLanguage(body.language);
      await reloadMe();
    } catch (e) {
      setErr(t(...errorText(e)));
    }
  }

  return (
    <Page title={t("settings.title")} narrow>
      <Card title={me.shop.name}>
        <p className="text-lg text-muted">{me.user.name}</p>
        {me.shop.address && <p className="text-lg text-muted">{me.shop.address}</p>}
        {me.user.role === "owner" && (
          <div className="mt-4">
            <LogoPicker shop={me.shop} onChanged={() => void reloadMe()} />
          </div>
        )}
      </Card>
      <Card>
        <div className="flex flex-col gap-5">
          <Choice
            label={t("setup.language")}
            value={me.shop.language === "en" ? "en" : "mr"}
            onChange={(language) => patch({ language })}
            options={[
              { value: "mr", label: t("lang.mr") },
              { value: "en", label: t("lang.en") },
            ]}
          />
          <Choice
            label={t("setup.unit")}
            value={me.shop.unit}
            onChange={(unit) => patch({ unit })}
            options={[
              { value: "in", label: t("setup.inches") },
              { value: "cm", label: t("setup.cm") },
            ]}
          />
          <Choice
            label={t("setup.payments")}
            value={me.shop.usesPayments ? "yes" : "no"}
            onChange={(v) => patch({ usesPayments: v === "yes" })}
            options={[
              { value: "yes", label: t("common.yes") },
              { value: "no", label: t("common.no") },
            ]}
          />
        </div>
      </Card>
      {me.user.role === "owner" && <StaffCard />}
      <FormError text={err} />
      <OutlineButton onClick={logout}>
        <Icon name="logout" />
        {t("home.logout")}
      </OutlineButton>
    </Page>
  );
}

/** Names of the people who stitch, so each garment can be tagged with who is doing it. */
function StaffCard() {
  const { t } = useTranslation();
  const { data, reload } = useApi<Staff[]>("/staff");
  const [name, setName] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const active = (data ?? []).filter((s) => s.active);

  async function run(fn: () => Promise<unknown>) {
    setErr(null);
    setBusy(true);
    try {
      await fn();
      clearApiCache();
      await reload();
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
  const remove = (s: Staff) =>
    window.confirm(t("staff.confirmRemove", { name: s.name })) && run(() => api("PATCH", `/staff/${s.id}`, { active: false }));

  return (
    <Card title={t("staff.title")}>
      <p className="mb-3 text-base text-muted">{t("staff.hint")}</p>
      {active.length > 0 && (
        <ul className="mb-3 flex flex-col divide-y divide-gray-100">
          {active.map((s) => (
            <li key={s.id} className="flex min-h-12 items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-lg">
                <Icon name="users" size={20} />
                {s.name}
              </span>
              <button
                type="button"
                disabled={busy}
                onClick={() => remove(s)}
                className="flex h-12 items-center gap-1 px-2 text-lg text-red-700"
              >
                <Icon name="trash" size={18} />
                {t("staff.remove")}
              </button>
            </li>
          ))}
        </ul>
      )}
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
  );
}
