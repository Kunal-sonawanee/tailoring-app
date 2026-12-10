// Screen frame: top bar (Back + title + optional action) and content.
// Phones: bottom nav. Tablets (md, 768 px+): an icon rail on the left. Laptops (lg, 1024 px+): a full side menu.
// `narrow` keeps forms and settings to a readable width on big screens.
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { goBack, navigate, useRoute } from "../router";
import { useMe } from "../me";
import { Icon, type IconName } from "./icons";
import { ShopLogo } from "./LogoPicker";

const TABS: { path: string; icon: IconName; label: string }[] = [
  { path: "/", icon: "home", label: "nav.home" },
  { path: "/orders", icon: "list", label: "nav.orders" },
  { path: "/customers", icon: "users", label: "nav.customers" },
  { path: "/settings", icon: "settings", label: "nav.settings" },
];

function useActive() {
  const route = useRoute().split("?")[0];
  return (p: string) => (p === "/" ? route === "/" : route.startsWith(p));
}

export function Page({
  title,
  icon,
  back = false,
  onBack,
  action,
  children,
  nav = true,
  narrow = false,
  hero,
}: {
  title: string;
  /** Shown before the title, e.g. the shop's logo on Home. */
  icon?: ReactNode;
  back?: boolean;
  /** Replaces the plain Back (e.g. a form that asks before leaving unsaved changes). */
  onBack?: () => void;
  action?: ReactNode;
  children: ReactNode;
  nav?: boolean;
  /** Forms and settings: one readable column on big screens. */
  narrow?: boolean;
  /** Replaces the plain top bar (Home's coloured header). */
  hero?: ReactNode;
}) {
  const { t } = useTranslation();
  const width = narrow ? "max-w-2xl" : "max-w-6xl";
  return (
    <div className={`min-h-dvh ${nav ? "pb-28 md:pb-10 md:pl-24 lg:pl-64" : "pb-10"}`}>
      {nav && <SideNav />}
      {hero ?? (
        <header className="sticky top-0 z-10 bg-page/90 backdrop-blur-md print:hidden">
          <div className={`mx-auto flex min-h-16 items-center gap-1 px-2 md:px-6 ${width}`}>
            {back && (
              <button
                onClick={onBack ?? goBack}
                className="flex h-12 w-12 items-center justify-center rounded-full text-lg hover:bg-gray-100 active:bg-gray-200"
                aria-label={t("common.back")}
              >
                <Icon name="back" />
              </button>
            )}
            {icon && <span className={back ? "" : "pl-2"}>{icon}</span>}
            <h1 className={`flex-1 truncate text-2xl font-bold tracking-tight ${back ? "" : "pl-2"}`}>{title}</h1>
            {action}
          </div>
          <div className="tape opacity-80" aria-hidden="true" />
        </header>
      )}
      <main className={`mx-auto flex flex-col gap-4 px-4 pt-4 md:gap-5 md:px-6 md:pt-6 ${width}`}>{children}</main>
      {nav && <BottomNav />}
    </div>
  );
}

function BottomNav() {
  const { t } = useTranslation();
  const active = useActive();
  return (
    <nav className="fixed inset-x-0 bottom-0 z-20 print:hidden border-t border-gray-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden">
      <div className="mx-auto grid max-w-md grid-cols-4">
        {TABS.map((tab) => {
          const on = active(tab.path);
          return (
            <button
              key={tab.path}
              onClick={() => navigate(tab.path)}
              aria-current={on ? "page" : undefined}
              className={`flex h-[4.25rem] flex-col items-center justify-center gap-1 text-sm ${
                on ? "font-semibold text-brand" : "text-muted"
              }`}
            >
              <span className={`flex h-8 w-14 items-center justify-center rounded-full transition-colors ${on ? "bg-brand-soft" : ""}`}>
                <Icon name={tab.icon} size={22} />
              </span>
              {t(tab.label)}
            </button>
          );
        })}
      </div>
    </nav>
  );
}

/** Tablet: icon rail with small labels. Laptop: wider menu with the shop's name and logo. */
function SideNav() {
  const { t } = useTranslation();
  const { me } = useMe();
  const active = useActive();
  return (
    <nav className="fixed inset-y-0 left-0 z-20 hidden print:hidden w-24 flex-col border-r border-gray-200 bg-white md:flex lg:w-64">
      <div className="flex flex-col items-center gap-2 px-3 py-5 lg:flex-row lg:items-center lg:gap-3 lg:px-5">
        <ShopLogo shop={me.shop} size={44} />
        <div className="hidden min-w-0 lg:block">
          <p className="truncate text-lg font-bold leading-tight">{me.shop.name}</p>
          <p className="truncate text-sm text-muted">{t("app.name")}</p>
        </div>
      </div>
      <div className="flex flex-col gap-1 px-2 lg:px-3">
        {TABS.map((tab) => {
          const on = active(tab.path);
          return (
            <button
              key={tab.path}
              onClick={() => navigate(tab.path)}
              aria-current={on ? "page" : undefined}
              className={`flex min-h-16 flex-col items-center justify-center gap-1 rounded-2xl px-2 text-sm transition-colors lg:min-h-12 lg:flex-row lg:justify-start lg:gap-3 lg:px-4 lg:text-lg ${
                on ? "bg-brand-soft font-semibold text-brand" : "text-muted hover:bg-gray-100"
              }`}
            >
              <Icon name={tab.icon} size={24} />
              {t(tab.label)}
            </button>
          );
        })}
      </div>
      <div className="mt-auto hidden px-5 py-5 lg:block">
        <button
          onClick={() => navigate("/orders/new")}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand text-lg font-semibold text-white shadow-lift hover:bg-brand-dark"
        >
          {t("home.newOrder")}
        </button>
      </div>
    </nav>
  );
}

/** Loading / error placeholder for a screen whose data hasn't arrived. */
export function Pending({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const { t } = useTranslation();
  if (!error) {
    return (
      <div className="flex flex-col gap-3 py-2" aria-busy="true" aria-label={t("common.loading")}>
        <StitchLoader />
        {[0, 1].map((i) => (
          <div key={i} className="h-20 animate-pulse rounded-card bg-gray-200/60" />
        ))}
      </div>
    );
  }
  return (
    <div className="flex flex-col items-center gap-3 rounded-card bg-white py-8 shadow-card">
      <p className="text-lg">{t("error.server")}</p>
      <button onClick={onRetry} className="h-12 rounded-xl border-2 border-gray-300 bg-white px-5 text-lg hover:bg-gray-50">
        {t("common.retry")}
      </button>
    </div>
  );
}

/** Friendly empty state for lists. */
export function Empty({ text, icon = "list" }: { text: string; icon?: IconName }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-card border-2 border-dashed border-gray-200 px-4 py-10 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-soft text-brand">
        <Icon name={icon} size={28} />
      </span>
      <p className="text-lg text-muted">{text}</p>
    </div>
  );
}

/** Needle and thread: the stitch line runs while something loads. Light SVG, no images. */
export function StitchLoader() {
  return (
    <svg viewBox="0 0 160 40" className="mx-auto h-10 w-40" aria-hidden="true">
      <path d="M4 26 Q 40 6, 80 22 T 132 20" fill="none" stroke="var(--color-brand)" strokeWidth="3" strokeLinecap="round" strokeDasharray="8 6" className="stitch-run" />
      <g className="needle-bob">
        <path d="M130 22 L156 6" stroke="var(--color-muted)" strokeWidth="3" strokeLinecap="round" />
        <ellipse cx="152" cy="8.5" rx="2.6" ry="1.2" transform="rotate(-32 152 8.5)" fill="none" stroke="white" strokeWidth="1.2" />
      </g>
    </svg>
  );
}
