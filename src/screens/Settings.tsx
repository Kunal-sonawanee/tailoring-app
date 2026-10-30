import { useNavigate } from "react-router";
import { LogOut, UserRound } from "lucide-react";
import { useLogout, useMe } from "../api/hooks";
import { useI18n } from "../i18n";
import { Button, TopBar } from "../components/ui";
import { LanguagePicker } from "../components/LanguagePicker";

export function Settings() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const me = useMe();
  const logout = useLogout();

  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col">
      <TopBar back="/" title={t("settings")} />
      <main className="flex flex-col gap-6 px-4 pt-4 pb-8">
        <section>
          <h2 className="mb-2 text-lg font-bold">{t("language")}</h2>
          <LanguagePicker />
        </section>

        {me.data && (
          <section className="rounded-2xl border border-line bg-card p-4">
            <p className="flex items-center gap-2 text-lg">
              <UserRound className="size-6 text-accent" aria-hidden />
              {t("loggedInAs", { name: me.data.user.name })}
            </p>
            <Button
              icon={LogOut}
              variant="secondary"
              className="mt-3 w-full"
              busy={logout.isPending}
              onClick={() => logout.mutate(undefined, { onSettled: () => navigate("/login", { replace: true }) })}
            >
              {t("logout")}
            </Button>
          </section>
        )}

        <p className="text-center text-sm text-muted">{t("version", { v: __APP_VERSION__ })}</p>
      </main>
    </div>
  );
}
