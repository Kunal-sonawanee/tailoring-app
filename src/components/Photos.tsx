// Photo bits shared by the order form and the order page: an "add photo" button and thumbnails.
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Icon } from "./icons";

export type PendingPhoto = { blob: Blob; url: string; kind: "fabric" | "sketch" };

/** Opens the camera or gallery. Shows "wait" while the photo is being shrunk. */
export function AddPhotoButton({ label, onFile }: { label: string; onFile: (f: File) => Promise<void> }) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  return (
    <label
      className={`flex min-h-12 flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-gray-400 bg-white px-3 text-lg font-medium ${
        busy ? "opacity-50" : ""
      }`}
    >
      <Icon name="camera" />
      {busy ? t("common.loading") : label}
      <input
        type="file"
        accept="image/*"
        className="sr-only"
        disabled={busy}
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (!f) return;
          setBusy(true);
          await onFile(f);
          setBusy(false);
        }}
      />
    </label>
  );
}

/** Square thumbnails with a remove (×) button each. */
export function Thumbs({ items, onRemove }: { items: { key: string; src: string; alt: string }[]; onRemove: (key: string) => void }) {
  const { t } = useTranslation();
  if (!items.length) return null;
  return (
    <div className="grid grid-cols-3 gap-3">
      {items.map((p) => (
        <div key={p.key} className="relative">
          <a href={p.src} target="_blank" rel="noopener">
            <img src={p.src} alt={p.alt} loading="lazy" className="aspect-square w-full rounded-lg border border-gray-200 bg-gray-100 object-cover" />
          </a>
          <button
            type="button"
            onClick={() => onRemove(p.key)}
            className="absolute -right-2 -top-2 flex h-10 w-10 items-center justify-center rounded-full bg-white shadow"
            aria-label={t("common.delete")}
          >
            <Icon name="x" size={18} />
          </button>
        </div>
      ))}
    </div>
  );
}
