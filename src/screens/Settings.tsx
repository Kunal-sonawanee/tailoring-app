// Shop settings: logo, clothes you stitch, language, unit, payments on/off, staff (own screen), log out.
// Each tap saves at once.
import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { ShopPatch, Staff } from "../../shared/schemas";
import { GarmentChooser } from "../components/GarmentChooser";
import { navigate } from "../router";
import { api, errorText } from "../api";
import { Page } from "../components/Page";
import { Card, Choice, FormError, OutlineButton } from "../components/ui";
import { Icon } from "../components/icons";
import { useMe } from "../me";
import { LogoPicker } from "../components/LogoPicker";
import { useApi } from "../useApi";
import i18n from "../i18n";
import { whenText } from "../auditText";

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
      {me.user.role === "owner" && (
        <Card title={t("clothes.title")}>
          <GarmentChooser
            value={me.shop.garments}
            onChange={(garments) => patch({ garments })}
            detailed
            customNames={me.shop.customGarments}
            onCustomNames={(customGarments) => patch({ customGarments })}
          />
        </Card>
      )}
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
      {me.user.role === "owner" && <StaffLink />}
      <FormError text={err} />
      {/* Peace of mind: the shop's data is copied safely every day. */}
      <p className="flex items-center gap-2 rounded-xl bg-green-50 px-4 py-3 text-base text-green-900">
        <Icon name="check" size={20} className="shrink-0" />
        {me.shop.lastBackupAt ? t("settings.backedUp", { when: whenText(t, me.shop.lastBackupAt) }) : t("settings.backupSoon")}
      </p>
      <OutlineButton onClick={logout}>
        <Icon name="logout" />
        {t("home.logout")}
      </OutlineButton>
    </Page>
  );
}

/** Staff and their work live on their own screen. */
function StaffLink() {
  const { t } = useTranslation();
  const { data } = useApi<Staff[]>("/staff");
  const n = (data ?? []).filter((s) => s.active).length;
  return (
    <button
      type="button"
      onClick={() => navigate("/staff")}
      className="flex min-h-16 items-center gap-3 rounded-card border border-gray-200/70 bg-white p-4 text-left shadow-card hover:bg-gray-50"
    >
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-gold-soft text-amber-900">
        <Icon name="users" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-xl font-semibold">{t("staff.title")}</span>
        <span className="block text-base text-muted">{data ? t("staff.countLine", { count: n }) : t("staff.hintShort")}</span>
      </span>
      <Icon name="forward" className="text-gray-400" />
    </button>
  );
}
