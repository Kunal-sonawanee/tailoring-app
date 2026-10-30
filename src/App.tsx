import { useEffect } from "react";
import { BrowserRouter, Navigate, Outlet, Route, Routes, useNavigate } from "react-router";
import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { ApiError, AUTH_EXPIRED_EVENT } from "./api/client";
import { keys, useMe } from "./api/hooks";
import { I18nProvider, hasStoredLang, useI18n } from "./i18n";
import { ErrorBox, Loading } from "./components/ui";
import { Login } from "./screens/Login";
import { Home } from "./screens/Home";
import { CustomerForm } from "./screens/CustomerForm";
import { CustomerProfile } from "./screens/CustomerProfile";
import { MeasureEntry } from "./screens/MeasureEntry";
import { MeasureHistory } from "./screens/MeasureHistory";
import { Settings } from "./screens/Settings";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      // Don't retry "not found"/"unauthorized"; do retry network blips.
      retry: (count, err) => count < 2 && !(err instanceof ApiError && err.status >= 400 && err.status < 500),
    },
  },
});

/** Logged-in area. Sends to /login when there's no session. */
function RequireSession() {
  const me = useMe();
  const { setLang } = useI18n();

  // First run on this device: use the shop's default language.
  useEffect(() => {
    if (me.data && !hasStoredLang()) setLang(me.data.shop.defaultLang);
  }, [me.data, setLang]);

  if (me.isPending) return <Loading />;
  if (me.isError) {
    if (me.error instanceof ApiError && me.error.status === 401) return <Navigate to="/login" replace />;
    return <ErrorBox error={me.error} onRetry={() => me.refetch()} />;
  }
  return <Outlet />;
}

function AuthExpiredListener() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  useEffect(() => {
    const onExpired = () => {
      qc.removeQueries({ queryKey: keys.me });
      navigate("/login", { replace: true });
    };
    window.addEventListener(AUTH_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(AUTH_EXPIRED_EVENT, onExpired);
  }, [navigate, qc]);
  return null;
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <I18nProvider>
        <BrowserRouter>
          <AuthExpiredListener />
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route element={<RequireSession />}>
              <Route path="/" element={<Home />} />
              <Route path="/customers/new" element={<CustomerForm />} />
              <Route path="/customers/:id" element={<CustomerProfile />} />
              <Route path="/customers/:id/edit" element={<CustomerForm />} />
              <Route path="/customers/:id/measure/:garmentId?" element={<MeasureEntry />} />
              <Route path="/customers/:id/history/:garmentId" element={<MeasureHistory />} />
              <Route path="/settings" element={<Settings />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </I18nProvider>
    </QueryClientProvider>
  );
}
