// Onboarding screen 1 of 3 (required): mobile, PIN twice, shop name, owner name.
import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { api, errorText } from "../api";
import { signupSchema, type SignupInput } from "../../shared/schemas";
import { Field, FormError, LinkButton, PrimaryButton, Screen } from "../components/ui";

const EMPTY: SignupInput = { phone: "", pin: "", pin2: "", shopName: "", ownerName: "" };

export function Signup({ onDone, onLogin }: { onDone: () => void; onLogin: () => void }) {
  const { t } = useTranslation();
  const [form, setForm] = useState(EMPTY);
  const [fieldErr, setFieldErr] = useState<Record<string, string>>({});
  const [formErr, setFormErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const set = (k: keyof SignupInput) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setFormErr(null);
    const parsed = signupSchema.safeParse(form);
    if (!parsed.success) {
      setFieldErr(Object.fromEntries(parsed.error.issues.map((i) => [i.path[0], t(`error.${i.message}`)])));
      return;
    }
    setFieldErr({});
    setBusy(true);
    try {
      await api("POST", "/auth/signup", form);
      onDone();
    } catch (err) {
      setFormErr(t(...errorText(err)));
    } finally {
      setBusy(false);
    }
  }

  const pinProps = { type: "password", inputMode: "numeric", autoComplete: "new-password", maxLength: 4 } as const;

  return (
    <Screen title={t("signup.title")}>
      <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
        <Field
          label={t("login.phone")}
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          maxLength={14}
          value={form.phone}
          onChange={set("phone")}
          error={fieldErr.phone}
        />
        <Field label={t("login.pin")} {...pinProps} value={form.pin} onChange={set("pin")} error={fieldErr.pin} />
        <Field label={t("signup.pinAgain")} {...pinProps} value={form.pin2} onChange={set("pin2")} error={fieldErr.pin2} />
        <Field label={t("signup.shopName")} value={form.shopName} onChange={set("shopName")} error={fieldErr.shopName} />
        <Field
          label={t("signup.ownerName")}
          autoComplete="name"
          value={form.ownerName}
          onChange={set("ownerName")}
          error={fieldErr.ownerName}
        />
        <FormError text={formErr} />
        <PrimaryButton busy={busy}>{t("signup.submit")}</PrimaryButton>
      </form>
      <LinkButton onClick={onLogin}>{t("signup.haveAccount")}</LinkButton>
    </Screen>
  );
}
