import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { api } from "./api";
import type { Me } from "../shared/schemas";
import i18n from "./i18n";
import { MeContext, type MeCtx } from "./me";
import { match, navigate, queryParam, useRoute } from "./router";
import { clearApiCache } from "./useApi";
import { Login } from "./screens/Login";
import { Signup } from "./screens/Signup";
import { ShopSetup } from "./screens/ShopSetup";
import { Home } from "./screens/Home";
import { Customers } from "./screens/Customers";
import { CustomerPage } from "./screens/CustomerPage";
import { EditCustomer, NewCustomer } from "./screens/CustomerForm";
import { Orders } from "./screens/Orders";
import { OrderPage } from "./screens/OrderPage";
import { EditOrder, NewOrder } from "./screens/OrderForm";
import { Invoice } from "./screens/Invoice";
import { Settings } from "./screens/Settings";
import { StaffPage } from "./screens/StaffPage";
import { ConfirmHost } from "./components/Confirm";
import { clearDraft } from "./orderDraft";

type Gate = "loading" | "login" | "signup" | "setup" | "in";

// Kantex's own dashboard (/#/admin): loaded only when opened, so the tailor's app stays small.
const AdminApp = lazy(() => import("./admin/AdminApp"));

export function App() {
  const path = useRoute();
  if (path === "/admin" || path.startsWith("/admin?")) {
    return (
      <Suspense fallback={null}>
        <AdminApp />
      </Suspense>
    );
  }
  return (
    <>
      <Gates />
      <ConfirmHost />
    </>
  );
}

function Gates() {
  const { t } = useTranslation();
  const [gate, setGate] = useState<Gate>("loading");
  const [me, setMe] = useState<Me | null>(null);

  /** Loads the session; `next` is where to go if logged in. */
  const loadMe = useCallback(async (next: Gate = "in") => {
    try {
      const m = await api<Me>("GET", "/me");
      setMe(m);
      const lang = m.shop.language === "en" ? "en" : "mr";
      if (i18n.language !== lang) await i18n.changeLanguage(lang);
      setGate(next);
    } catch {
      setMe(null);
      setGate("login");
    }
  }, []);

  useEffect(() => {
    void loadMe();
  }, [loadMe]);

  const ctx = useMemo<MeCtx | null>(
    () =>
      me && {
        me,
        reloadMe: () => loadMe(),
        logout: async () => {
          await api("POST", "/auth/logout").catch(() => {});
          clearApiCache();
          clearDraft(); // a half-typed order (customer names) doesn't stay on a phone after logout
          setMe(null);
          setGate("login");
          navigate("/", { replace: true });
        },
      },
    [me, loadMe],
  );

  if (gate === "loading") return <p className="p-6 text-lg">{t("common.loading")}</p>;
  if (gate === "signup") return <Signup onDone={() => loadMe("setup")} onLogin={() => setGate("login")} />;
  if (gate === "login" || !ctx) return <Login onDone={() => loadMe()} onSignup={() => setGate("signup")} />;
  if (gate === "setup") {
    // Onboarding screen 2, then screen 3 (first customer, with "Later").
    return (
      <ShopSetup
        shop={ctx.me.shop}
        onDone={() => {
          navigate("/customers/new?onboarding=1", { replace: true });
          void loadMe();
        }}
      />
    );
  }
  return (
    <MeContext.Provider value={ctx}>
      <Routes />
    </MeContext.Provider>
  );
}

function Routes() {
  const path = useRoute();
  let m: Record<string, string> | null;

  if (match("/", path)) return <Home />;
  if (match("/customers", path)) return <Customers />;
  if (match("/customers/new", path)) return <NewCustomer onboarding={queryParam(path, "onboarding") === "1"} />;
  if ((m = match("/customers/:id/edit", path))) return <EditCustomer key={m.id} id={m.id} />;
  if ((m = match("/customers/:id", path))) return <CustomerPage key={m.id} id={m.id} />;
  if (match("/orders", path)) return <Orders />;
  if (match("/orders/new", path)) return <NewOrder key={path} customerId={queryParam(path, "customer")} />;
  if ((m = match("/orders/:id/edit", path))) return <EditOrder key={m.id} id={m.id} />;
  if ((m = match("/orders/:id/invoice", path))) return <Invoice key={m.id} id={m.id} />;
  if ((m = match("/orders/:id", path))) {
    return (
      <OrderPage
        key={path}
        id={m.id}
        isNew={queryParam(path, "new") === "1"}
        failedPhotos={Number(queryParam(path, "failed") ?? 0)}
      />
    );
  }
  if (match("/settings", path)) return <Settings />;
  if (match("/staff", path)) return <StaffPage />;
  return <Home />;
}
