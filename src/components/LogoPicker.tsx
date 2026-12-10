// The shop's logo: a round preview with "Add logo" / "Change", and "Remove". Each change saves at once.
import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { Me } from "../../shared/schemas";
import { api, errorText, uploadLogo } from "../api";
import { compressLogo, PhotoTooBig } from "../compress";
import { AddPhotoButton } from "./Photos";
import { FormError } from "./ui";
import { ask } from "./Confirm";
import { Icon } from "./icons";

/** Round logo, or the shop name's first letter when there is none. */
export function ShopLogo({ shop, size = 40 }: { shop: Pick<Me["shop"], "name" | "logoUrl">; size?: number }) {
  const style = { width: size, height: size };
  if (shop.logoUrl) {
    return <img src={shop.logoUrl} alt="" style={style} className="shrink-0 rounded-full border border-gray-200 bg-white object-cover" />;
  }
  return (
    <span
      style={{ ...style, fontSize: size * 0.45 }}
      className="flex shrink-0 items-center justify-center rounded-full bg-white font-bold text-brand ring-1 ring-gray-200"
      aria-hidden="true"
    >
      {shop.name.trim().charAt(0).toUpperCase()}
    </span>
  );
}

export function LogoPicker({ shop, onChanged }: { shop: Me["shop"]; onChanged: (shop: Me["shop"]) => void }) {
  const { t } = useTranslation();
  const [err, setErr] = useState<string | null>(null);

  async function pick(f: File) {
    setErr(null);
    try {
      onChanged(await uploadLogo(await compressLogo(f)));
    } catch (e) {
      setErr(e instanceof PhotoTooBig ? t("error.original_too_big") : t(...errorText(e)));
    }
  }

  async function remove() {
    if (!(await ask({ title: t("logo.confirmRemove"), ok: t("common.delete"), danger: true, icon: "trash" }))) return;
    setErr(null);
    try {
      onChanged(await api<Me["shop"]>("DELETE", "/shop/logo"));
    } catch (e) {
      setErr(t(...errorText(e)));
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <span className="text-lg font-medium">{t("logo.title")}</span>
      <div className="flex items-center gap-3">
        <ShopLogo shop={shop} size={80} />
        <div className="flex flex-1 flex-col gap-1">
          <AddPhotoButton label={shop.logoUrl ? t("logo.change") : t("logo.add")} onFile={pick} />
          {shop.logoUrl && (
            <button type="button" onClick={remove} className="flex h-12 items-center justify-center gap-1 text-lg text-red-700">
              <Icon name="trash" size={18} />
              {t("logo.remove")}
            </button>
          )}
        </div>
      </div>
      <FormError text={err} />
    </div>
  );
}
