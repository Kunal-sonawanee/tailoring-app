// Screen frame: top bar (Back + title + optional action), content column, bottom nav.
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { goBack, navigate, useRoute } from "../router";
import { Icon, type IconName } from "./icons";

const TABS: { path: string; icon: IconName; label: string }[] = [
  { path: "/", icon: "home", label: "nav.home" },
  { path: "/orders", icon: "list", label: "nav.orders" },
  { path: "/customers", icon: "users", label: "nav.customers" },
  { path: "/settings", icon: "settings", label: "nav.settings" },
];

export function Page({
  title,
  icon,
  back = false,
  action,
  children,
  nav = true,
}: {
  title: string;
  /** Shown before the title, e.g. the shop's logo on Home. */
  icon?: ReactNode;
  back?: boolean;
  action?: ReactNode;
  children: ReactNode;
  nav?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <div className={`mx-auto min-h-dvh max-w-md ${nav ? "pb-24" : "pb-8"}`}>
      <header className="sticky top-0 z-10 flex min-h-14 items-center gap-1 bg-page/95 px-2 backdrop-blur">
        {back && (
          <button onClick={goBack} className="flex h-12 items-center gap-1 rounded-xl px-2 text-lg" aria-label={t("common.back")}>
            <Icon name="back" />
            <span className="sr-only">{t("common.back")}</span>
          </button>
        )}
        {icon && <span className={back ? "" : "pl-2"}>{icon}</span>}
        <h1 className={`flex-1 truncate text-2xl font-bold ${back ? "" : "pl-2"}`}>{title}</h1>
        {action}
      </header>
      <main className="flex flex-col gap-4 px-4 pt-2">{children}</main>
      {nav && <BottomNav />}
    </div>
  );
}

function BottomNav() {
  const { t } = useTranslation();
  const route = useRoute().split("?")[0];
  const active = (p: string) => (p === "/" ? route === "/" : route.startsWith(p));
  return (
    <nav className="fixed inset-x-0 bottom-0 z-10 border-t border-gray-200 bg-white pb-[env(safe-area-inset-bottom)]">
      <div className="mx-auto grid max-w-md grid-cols-4">
        {TABS.map((tab) => (
          <button
            key={tab.path}
            onClick={() => navigate(tab.path)}
            aria-current={active(tab.path) ? "page" : undefined}
            className={`flex h-16 flex-col items-center justify-center gap-0.5 text-sm ${
              active(tab.path) ? "font-semibold text-brand" : "text-muted"
            }`}
          >
            <Icon name={tab.icon} size={24} />
            {t(tab.label)}
          </button>
        ))}
      </div>
    </nav>
  );
}

/** Loading / error placeholder for a screen whose data hasn't arrived. */
export function Pending({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const { t } = useTranslation();
  if (!error) return <p className="py-8 text-center text-lg text-muted">{t("common.loading")}</p>;
  return (
    <div className="flex flex-col items-center gap-3 py-8">
      <p className="text-lg">{t("error.server")}</p>
      <button onClick={onRetry} className="h-12 rounded-xl border-2 border-gray-300 bg-white px-5 text-lg">
        {t("common.retry")}
      </button>
    </div>
  );
}
