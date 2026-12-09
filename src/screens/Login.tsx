import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { api, errorText } from "../api";
import { loginSchema } from "../../shared/schemas";
import { Field, FormError, LinkButton, PrimaryButton, Screen } from "../components/ui";

export function Login({ onDone, onSignup }: { onDone: () => void; onSignup: () => void }) {
  const { t } = useTranslation();
  const [phone, setPhone] = useState("");
  const [pin, setPin] = useState("");
  const [fieldErr, setFieldErr] = useState<Record<string, string>>({});
  const [formErr, setFormErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setFormErr(null);
    const parsed = loginSchema.safeParse({ phone, pin });
    if (!parsed.success) {
      setFieldErr(Object.fromEntries(parsed.error.issues.map((i) => [i.path[0], t(`error.${i.message}`)])));
      return;
    }
    setFieldErr({});
    setBusy(true);
    try {
      await api("POST", "/auth/login", { phone, pin });
      onDone();
    } catch (err) {
      setFormErr(t(...errorText(err)));
      setPin("");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen title={t("login.title")}>
      <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
        <Field
          label={t("login.phone")}
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          maxLength={14}
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          error={fieldErr.phone}
        />
        <Field
          label={t("login.pin")}
          type="password"
          inputMode="numeric"
          autoComplete="current-password"
          maxLength={4}
          value={pin}
          onChange={(e) => setPin(e.target.value)}
          error={fieldErr.pin}
        />
        <FormError text={formErr} />
        <PrimaryButton busy={busy}>{t("login.submit")}</PrimaryButton>
      </form>
      <LinkButton onClick={onSignup}>{t("login.newShop")}</LinkButton>
    </Screen>
  );
}
