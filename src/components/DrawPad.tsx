// Full-screen drawing pad for a design sketch. Finger or stylus; 3 pen colours, thin/thick, Undo, Clear.
// A faint outline of the garment sits underneath as a guide. "Done" returns a white-background JPEG
// (720 × 720), which is saved like any sketch photo.
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { GarmentArt } from "./DesignArt";
import { Icon } from "./icons";
import { ask } from "./Confirm";

type Stroke = { color: string; width: number; points: [number, number][] }; // points in 0..1

const PENS = [
  { color: "#111827", key: "black" },
  { color: "#d32f2f", key: "red" },
  { color: "#1f5fbf", key: "blue" },
] as const;
const OUT = 720;

function drawAll(ctx: CanvasRenderingContext2D, strokes: Stroke[], size: number, clear = true) {
  if (clear) ctx.clearRect(0, 0, size, size);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const s of strokes) {
    ctx.strokeStyle = s.color;
    ctx.lineWidth = s.width * (size / 360);
    ctx.beginPath();
    s.points.forEach(([x, y], i) => (i ? ctx.lineTo(x * size, y * size) : ctx.moveTo(x * size, y * size)));
    if (s.points.length === 1) ctx.lineTo(s.points[0][0] * size + 0.1, s.points[0][1] * size);
    ctx.stroke();
  }
}

export function DrawPad({ garment, onDone, onClose }: { garment: string | null; onDone: (jpeg: Blob) => void; onClose: () => void }) {
  const { t } = useTranslation();
  const canvas = useRef<HTMLCanvasElement>(null);
  const guide = useRef<HTMLDivElement>(null);
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [pen, setPen] = useState<string>(PENS[0].color);
  const [width, setWidth] = useState(3);
  const [size, setSize] = useState(() => Math.min(window.innerWidth - 24, window.innerHeight - 220, 520));
  const current = useRef<Stroke | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const onResize = () => setSize(Math.min(window.innerWidth - 24, window.innerHeight - 220, 520));
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  // Redraw at the screen's pixel density whenever strokes or size change.
  useEffect(() => {
    const c = canvas.current!;
    const dpr = window.devicePixelRatio || 1;
    c.width = Math.round(size * dpr);
    c.height = Math.round(size * dpr);
    const ctx = c.getContext("2d")!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawAll(ctx, current.current ? [...strokes, current.current] : strokes, size);
  }, [strokes, size]);

  function point(e: React.PointerEvent): [number, number] {
    const r = canvas.current!.getBoundingClientRect();
    return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height];
  }

  function down(e: React.PointerEvent) {
    canvas.current!.setPointerCapture(e.pointerId);
    current.current = { color: pen, width, points: [point(e)] };
    drawLive();
  }
  function move(e: React.PointerEvent) {
    if (!current.current) return;
    current.current.points.push(point(e));
    drawLive();
  }
  function up() {
    if (!current.current) return;
    const s = current.current;
    current.current = null;
    setStrokes((all) => [...all, s]);
  }
  function drawLive() {
    const ctx = canvas.current!.getContext("2d")!;
    drawAll(ctx, [...strokes, current.current!], size);
  }

  async function done() {
    setBusy(true);
    try {
      const out = document.createElement("canvas");
      out.width = OUT;
      out.height = OUT;
      const ctx = out.getContext("2d")!;
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, OUT, OUT);
      // The faint garment outline goes into the picture too, so the sketch makes sense later.
      const svg = guide.current?.querySelector("svg");
      if (svg) {
        const img = new Image();
        img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(new XMLSerializer().serializeToString(svg));
        await img.decode().catch(() => {});
        ctx.globalAlpha = 0.25;
        if (img.complete && img.naturalWidth) ctx.drawImage(img, 0, 0, OUT, OUT);
        ctx.globalAlpha = 1;
      }
      drawAll(ctx, strokes, OUT, false);
      const blob = await new Promise<Blob | null>((r) => out.toBlob(r, "image/jpeg", 0.8));
      if (blob) onDone(blob);
    } finally {
      setBusy(false);
    }
  }

  const btn = "flex h-12 items-center justify-center gap-1 rounded-xl border-2 px-3 text-lg font-medium";
  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center gap-3 overflow-y-auto bg-page p-3" role="dialog" aria-modal="true">
      <div className="flex w-full max-w-[520px] items-center justify-between">
        <button
          type="button"
          onClick={async () => (!strokes.length || (await ask({ title: t("draw.confirmLeave"), ok: t("draw.leave"), danger: true }))) && onClose()}
          className="flex h-12 w-12 items-center justify-center rounded-xl"
          aria-label={t("common.close")}
        >
          <Icon name="x" />
        </button>
        <h2 className="text-xl font-semibold">{t("draw.title")}</h2>
        <button type="button" disabled={busy || !strokes.length} onClick={done} className={`${btn} border-brand bg-brand text-white disabled:opacity-50`}>
          <Icon name="check" />
          {t("draw.done")}
        </button>
      </div>

      <div className="relative rounded-xl bg-white shadow" style={{ width: size, height: size }}>
        <div ref={guide} className="pointer-events-none absolute inset-0 text-gray-900 opacity-25 [&>svg]:h-full [&>svg]:w-full">
          <GarmentArt garment={garment ?? "custom"} size={size} outline />
        </div>
        <canvas
          ref={canvas}
          style={{ width: size, height: size, touchAction: "none" }}
          className="absolute inset-0"
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
        />
      </div>

      <div className="flex w-full max-w-[520px] flex-wrap items-center justify-center gap-2">
        {PENS.map((p) => (
          <button
            key={p.key}
            type="button"
            aria-pressed={pen === p.color}
            onClick={() => setPen(p.color)}
            className={`${btn} ${pen === p.color ? "border-brand bg-brand/10" : "border-gray-300 bg-white"}`}
          >
            <span className="h-6 w-6 rounded-full" style={{ background: p.color }} />
            {t(`colors.${p.key}`)}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setWidth((w) => (w === 3 ? 7 : 3))}
          className={`${btn} border-gray-300 bg-white`}
        >
          <span className="rounded-full bg-gray-900" style={{ width: width * 2, height: width * 2 }} />
          {width === 3 ? t("draw.thin") : t("draw.thick")}
        </button>
        <button type="button" disabled={!strokes.length} onClick={() => setStrokes((s) => s.slice(0, -1))} className={`${btn} border-gray-300 bg-white disabled:opacity-40`}>
          <Icon name="undo" size={18} />
          {t("draw.undo")}
        </button>
        <button
          type="button"
          disabled={!strokes.length}
          onClick={async () => (await ask({ title: t("draw.confirmClear"), ok: t("draw.clear"), danger: true, icon: "trash" })) && setStrokes([])}
          className={`${btn} border-gray-300 bg-white disabled:opacity-40`}
        >
          <Icon name="trash" size={18} />
          {t("draw.clear")}
        </button>
      </div>
    </div>
  );
}
