import { useState } from "react";
import { useNavigate } from "react-router";
import { UserRound, LogIn } from "lucide-react";
import { useLoginShop, useLogin } from "../api/hooks";
import { ApiError } from "../api/client";
import { useI18n } from "../i18n";
import { NumPad } from "../components/NumPad";
import { Loading, ErrorBox, errorText } from "../components/ui";
import { LanguagePicker } from "../components/LanguagePicker";

export function Login() {
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const shop = useLoginShop();
  const login = useLogin();
  const [userId, setUserId] = useState<string | null>(null);
  const [pin, setPin] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  if (shop.isPending) return <Loading />;
  if (shop.isError) return <ErrorBox error={shop.error} onRetry={() => shop.refetch()} />;

  const users = shop.data.users;
  const selected = users.find((u) => u.id === userId) ?? (users.length === 1 ? users[0] : null);
  const shopName = lang === "en" ? shop.data.name : shop.data.nameMr || shop.data.name;

  const submit = () => {
    if (!selected || pin.length < 4) return;
    setMsg(null);
    login.mutate(
      { userId: selected.id, pin },
      {
        onSuccess: () => navigate("/", { replace: true }),
        onError: (err) => {
          setPin("");
          if (err instanceof ApiError && err.code === "wrong_pin") setMsg(t("wrongPin", { n: Number(err.data.remaining ?? 0) }));
          else if (err instanceof ApiError && err.code === "locked")
            setMsg(t("locked", { min: Math.max(1, Math.ceil(Number(err.data.retryAfterMs) / 60000)) }));
          else setMsg(errorText(err, t));
        },
      },
    );
  };

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col px-4 pt-6 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <div className="flex justify-center">
        <LanguagePicker compact />
      </div>
      <div className="mt-6 flex flex-col items-center gap-2">
        <img src="/icon.svg" alt="" className="size-16" />
        <h1 className="text-center text-2xl font-bold">{shopName}</h1>
      </div>

      {!selected ? (
        <section className="mt-8">
          <h2 className="mb-3 text-center text-lg text-muted">{t("whoAreYou")}</h2>
          <div className="flex flex-col gap-3">
            {users.map((u) => (
              <button
                key={u.id}
                type="button"
                onClick={() => setUserId(u.id)}
                className="flex min-h-16 items-center gap-3 rounded-2xl border-2 border-line bg-card px-4 text-left text-xl font-semibold active:bg-line"
              >
                <UserRound className="size-8 text-accent" aria-hidden />
                <span>{u.name}</span>
              </button>
            ))}
          </div>
        </section>
      ) : (
        <section className="mt-6 flex flex-1 flex-col">
          <div className="flex items-center justify-center gap-2">
            <UserRound className="size-6 text-accent" aria-hidden />
            <span className="text-lg font-semibold">{selected.name}</span>
            {users.length > 1 && (
              <button
                type="button"
                className="min-h-12 rounded-xl px-3 font-semibold text-accent active:bg-accent-soft"
                onClick={() => {
                  setUserId(null);
                  setPin("");
                  setMsg(null);
                }}
              >
                ({t("changeUser")})
              </button>
            )}
          </div>
          <p className="mt-4 text-center text-muted">{t("enterPin")}</p>
          <div className="my-4 flex justify-center gap-3" aria-live="polite" aria-label={`${pin.length}`}>
            {Array.from({ length: 6 }, (_, i) => (
              <span
                key={i}
                className={`size-4 rounded-full border-2 ${
                  i < pin.length ? "border-accent bg-accent" : i < 4 ? "border-muted" : "border-line"
                }`}
              />
            ))}
          </div>
          <p className="min-h-12 text-center font-semibold text-late" role="alert">
            {msg}
          </p>
          <div className="mt-auto">
            <NumPad
              digitsOnly
              onKey={(k) => {
                setMsg(null);
                setPin((p) => (p.length < 6 ? p + k : p));
              }}
              onBackspace={() => setPin((p) => p.slice(0, -1))}
              action={{ label: t("unlock"), icon: LogIn, onPress: submit, disabled: pin.length < 4 || login.isPending }}
            />
          </div>
        </section>
      )}
    </div>
  );
}
