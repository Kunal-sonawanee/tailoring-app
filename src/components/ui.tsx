import type { ButtonHTMLAttributes, ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { ArrowLeft, Loader2, AlertTriangle, RotateCw } from "lucide-react";
import { useNavigate } from "react-router";
import { useI18n } from "../i18n";
import { ApiError } from "../api/client";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "whatsapp";

const VARIANTS: Record<Variant, string> = {
  primary: "bg-accent text-white active:bg-accent-dark",
  secondary: "bg-card text-ink border-2 border-line active:bg-line",
  ghost: "bg-transparent text-accent active:bg-accent-soft",
  danger: "bg-card text-late border-2 border-late/40 active:bg-late-soft",
  whatsapp: "bg-[#1f8f4e] text-white active:bg-[#17703c]",
};

/** Every button has an icon AND text. Minimum 48px tall. */
export function Button({
  icon: Icon,
  children,
  variant = "primary",
  big,
  busy,
  className = "",
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  icon: LucideIcon;
  variant?: Variant;
  big?: boolean;
  busy?: boolean;
}) {
  return (
    <button
      type="button"
      {...rest}
      disabled={rest.disabled || busy}
      className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-4 font-semibold disabled:opacity-50 ${
        big ? "min-h-14 text-lg" : "text-base"
      } ${VARIANTS[variant]} ${className}`}
    >
      {busy ? <Loader2 className="size-6 shrink-0 animate-spin" aria-hidden /> : <Icon className="size-6 shrink-0" aria-hidden />}
      <span>{children}</span>
    </button>
  );
}

/** Same look as Button, for <a href> (tel:, wa.me). */
export function LinkButton({
  icon: Icon,
  children,
  href,
  variant = "secondary",
  className = "",
}: {
  icon: LucideIcon;
  children: ReactNode;
  href: string;
  variant?: Variant;
  className?: string;
}) {
  const external = href.startsWith("http");
  return (
    <a
      href={href}
      target={external ? "_blank" : undefined}
      rel={external ? "noopener noreferrer" : undefined}
      className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-4 text-base font-semibold ${VARIANTS[variant]} ${className}`}
    >
      <Icon className="size-6 shrink-0" aria-hidden />
      <span>{children}</span>
    </a>
  );
}

export function TopBar({ title, back, right }: { title: ReactNode; back?: string | true; right?: ReactNode }) {
  const navigate = useNavigate();
  const { t } = useI18n();
  return (
    <header className="sticky top-0 z-10 flex min-h-14 items-center gap-1 border-b border-line bg-paper/95 px-2 backdrop-blur">
      {back && (
        <button
          type="button"
          onClick={() => (back === true ? navigate(-1) : navigate(back))}
          className="inline-flex min-h-12 items-center gap-1 rounded-xl px-2 font-semibold text-accent active:bg-accent-soft"
        >
          <ArrowLeft className="size-6" aria-hidden />
          <span className="text-base">{t("back")}</span>
        </button>
      )}
      <h1 className="min-w-0 flex-1 truncate px-1 text-xl font-bold">{title}</h1>
      {right}
    </header>
  );
}

export function Loading() {
  const { t } = useI18n();
  return (
    <div className="flex items-center justify-center gap-3 p-10 text-muted" role="status">
      <Loader2 className="size-7 animate-spin" aria-hidden />
      <span>{t("loading")}</span>
    </div>
  );
}

export function errorText(err: unknown, t: ReturnType<typeof useI18n>["t"]): string {
  if (err instanceof ApiError) {
    if (err.code === "offline") return t("errOffline");
    if (err.status === 404) return t("errNotFound");
  }
  return t("errServer");
}

export function ErrorBox({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const { t } = useI18n();
  return (
    <div className="m-4 flex flex-col items-start gap-3 rounded-xl border-2 border-late/30 bg-late-soft p-4 text-late" role="alert">
      <div className="flex items-center gap-2 font-semibold">
        <AlertTriangle className="size-6 shrink-0" aria-hidden />
        <span>{errorText(error, t)}</span>
      </div>
      {onRetry && (
        <Button icon={RotateCw} variant="secondary" onClick={onRetry}>
          {t("retry")}
        </Button>
      )}
    </div>
  );
}

export function Empty({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-10 text-center text-muted">
      <Icon className="size-10" aria-hidden />
      <p>{children}</p>
    </div>
  );
}

/** Bottom bar that stays visible above the content. */
export function BottomBar({ children }: { children: ReactNode }) {
  return (
    <div className="sticky bottom-0 z-10 border-t border-line bg-paper/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur">
      {children}
    </div>
  );
}
