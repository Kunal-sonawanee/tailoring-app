// Photo bits shared by the order form and the order page: an "add photo" button, thumbnails, and a full-screen
// viewer (opens inside the app, so Back/Close returns to the order instead of leaving a stray browser tab).
import { useEffect, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Icon } from "./icons";

export type PendingPhoto = { blob: Blob; url: string; kind: "fabric" | "sketch"; /** set for a drawing of one design option ("own" design) */ designKey?: string };

/** One "pick a photo" button. `camera` opens the phone's back camera directly; without it the phone shows its gallery. */
function PhotoInput({ label, icon, camera, disabled, onPick }: { label: string; icon: "camera" | "image"; camera?: boolean; disabled: boolean; onPick: (f: File) => void }) {
  return (
    <label
      className={`flex min-h-12 flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-gray-400 bg-white px-3 text-lg font-medium ${
        disabled ? "opacity-50" : ""
      }`}
    >
      <Icon name={icon} />
      {label}
      <input
        type="file"
        accept="image/*"
        capture={camera ? "environment" : undefined}
        className="sr-only"
        disabled={disabled}
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) onPick(f);
        }}
      />
    </label>
  );
}

/** Runs onFile and says when it's busy (the photo is being shrunk or sent). */
function useBusyFile(onFile: (f: File) => Promise<void>) {
  const [busy, setBusy] = useState(false);
  const pick = async (f: File) => {
    setBusy(true);
    try {
      await onFile(f);
    } finally {
      setBusy(false);
    }
  };
  return { busy, pick };
}

/** A single button for a picture that's already on the phone (the shop's logo). */
export function AddPhotoButton({ label, onFile }: { label: string; onFile: (f: File) => Promise<void> }) {
  const { t } = useTranslation();
  const { busy, pick } = useBusyFile(onFile);
  return <PhotoInput label={busy ? t("common.loading") : label} icon="image" disabled={busy} onPick={pick} />;
}

/**
 * Camera + Gallery side by side. Two buttons because newer Android phones open only the gallery for a plain
 * image input; the camera needs its own input with `capture`.
 */
export function AddPhotoButtons({ onFile }: { onFile: (f: File) => Promise<void> }) {
  const { t } = useTranslation();
  const { busy, pick } = useBusyFile(onFile);
  return (
    <div className="flex gap-2">
      <PhotoInput label={busy ? t("common.loading") : t("photo.camera")} icon="camera" camera disabled={busy} onPick={pick} />
      <PhotoInput label={t("photo.gallery")} icon="image" disabled={busy} onPick={pick} />
    </div>
  );
}

/** Square thumbnails with a remove (×) button each. A tap opens the photo full screen. */
export function Thumbs({ items, onRemove }: { items: { key: string; src: string; alt: string }[]; onRemove: (key: string) => void }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState<{ src: string; alt: string } | null>(null);
  if (!items.length) return null;
  return (
    <div className="grid grid-cols-3 gap-3">
      {open && <PhotoViewer src={open.src} title={open.alt} onClose={() => setOpen(null)} />}
      {items.map((p) => (
        <div key={p.key} className="relative">
          <button type="button" onClick={() => setOpen(p)} className="block w-full" aria-label={p.alt}>
            <img src={p.src} alt={p.alt} loading="lazy" className="aspect-square w-full rounded-lg border border-gray-200 bg-gray-100 object-cover" />
          </button>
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

/** A photo full screen on a dark background, with a Close button and optional actions (e.g. Draw again, Delete). */
export function PhotoViewer({ src, title, onClose, actions }: { src: string; title: string; onClose: () => void; actions?: ReactNode }) {
  const { t } = useTranslation();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div role="dialog" aria-modal="true" aria-label={title} className="fixed inset-0 z-50 flex flex-col bg-black/95">
      <div className="flex items-center gap-2 px-3 py-2 text-white">
        <p className="min-w-0 flex-1 truncate text-lg font-semibold">{title}</p>
        <button type="button" onClick={onClose} className="flex h-12 items-center gap-1 rounded-xl px-3 text-lg hover:bg-white/10" aria-label={t("photo.close")}>
          <Icon name="x" />
          {t("photo.close")}
        </button>
      </div>
      <button type="button" onClick={onClose} className="flex min-h-0 flex-1 items-center justify-center p-3" aria-label={t("photo.close")}>
        <img src={src} alt={title} className="max-h-full max-w-full rounded-lg bg-white object-contain" onClick={(e) => e.stopPropagation()} />
      </button>
      {actions && <div className="flex gap-3 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">{actions}</div>}
    </div>
  );
}
