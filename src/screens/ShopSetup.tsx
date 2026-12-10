// Onboarding screen 2 of 3 (skippable): clothes you stitch, logo, address, language, unit, "Use payments?".
// Screen 3 (first customer) arrives with the customer form on Day 2.
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { api, errorText } from "../api";
import type { Me, ShopPatch } from "../../shared/schemas";
import { Choice, Field, FormError, LinkButton, PrimaryButton, Screen } from "../components/ui";
import { LogoPicker } from "../components/LogoPicker";
import { GarmentChooser } from "../components/GarmentChooser";
import i18n from "../i18n";

export function ShopSetup({ shop: initial, onDone }: { shop: Me["shop"]; onDone: () => void }) {
  const { t } = useTranslation();
  const [shop, setShop] = useState(initial); // the logo uploads at once; this shows it
  const [address, setAddress] = useState(shop.address ?? "");
  const [language, setLanguage] = useState<"mr" | "en">(shop.language === "en" ? "en" : "mr");
  const [unit, setUnit] = useState(shop.unit);
  const [payments, setPayments] = useState(shop.usesPayments ? "yes" : "no");
  const [garments, setGarments] = useState<string[]>(shop.garments);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function pickLanguage(l: "mr" | "en") {
    setLanguage(l);
    void i18n.changeLanguage(l); // show the choice right away
  }

  async function save() {
    setBusy(true);
    setErr(null);
    try {
      const body: ShopPatch = { address, language, unit, usesPayments: payments === "yes", garments };
      await api("PATCH", "/shop", body);
      onDone();
    } catch (e) {
      setErr(t(...errorText(e)));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen title={t("setup.title")}>
      {/* First, because it decides what the order form shows. */}
      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1.5 text-lg font-medium">{t("clothes.question")}</legend>
        <GarmentChooser value={garments} onChange={setGarments} />
      </fieldset>
      <LogoPicker shop={shop} onChanged={setShop} />
      <Field label={t("setup.address")} value={address} onChange={(e) => setAddress(e.target.value)} />
      <Choice
        label={t("setup.language")}
        value={language}
        onChange={pickLanguage}
        options={[
          { value: "mr", label: t("lang.mr") },
          { value: "en", label: t("lang.en") },
        ]}
      />
      <Choice
        label={t("setup.unit")}
        value={unit}
        onChange={setUnit}
        options={[
          { value: "in", label: t("setup.inches") },
          { value: "cm", label: t("setup.cm") },
        ]}
      />
      <Choice
        label={t("setup.payments")}
        value={payments}
        onChange={setPayments}
        options={[
          { value: "yes", label: t("common.yes") },
          { value: "no", label: t("common.no") },
        ]}
      />
      <FormError text={err} />
      <PrimaryButton busy={busy} onClick={save}>
        {t("common.next")}
      </PrimaryButton>
      <LinkButton onClick={onDone}>{t("common.later")}</LinkButton>
    </Screen>
  );
}
