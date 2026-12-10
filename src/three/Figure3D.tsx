// Full-screen 3D figure for one garment. Drag to turn, pinch to zoom. Tap a body part: the camera moves
// there and the pictures for that part (neck, back, sleeve, fit, legs) slide up.
// Choices go straight into the order form. Loaded only when opened (three.js is a separate download).
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GARMENTS, garmentByKey } from "../../shared/garments";
import { DesignPicker } from "../components/DesignPicker";
import { GarmentArt } from "../components/DesignArt";
import { Icon } from "../components/icons";
import { garmentName } from "../garmentText";
import { buildFigure, dress, viewFor, zoneOf, type Figure, type Zone } from "./mannequin";

const ZONE_OPTIONS: Record<Zone, string[]> = {
  neck: ["front_neck", "neck", "collar"],
  back: ["back_neck"],
  arm: ["sleeve"],
  body: ["fit", "pocket", "lining", "padding", "side_slit"],
  legs: ["style", "fit", "waistband", "pleats"],
};

export type Figure3DProps = {
  garment: string | null;
  design: Record<string, string>;
  /** The clothes this shop shows (Settings → Clothes). */
  garments?: readonly string[];
  onGarment: (key: string) => void;
  onDesign: (option: string, value: string | undefined) => void;
  /** A picture of the figure, to keep as a sketch. */
  onSnapshot: (jpeg: Blob) => void;
  onClose: () => void;
};

type Scene = {
  renderer: THREE.WebGLRenderer;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  fig: Figure;
  render: () => void;
  flyTo: (zone: Zone | null, side?: number) => void;
};

export default function Figure3D(props: Figure3DProps) {
  const { t } = useTranslation();
  const box = useRef<HTMLDivElement>(null);
  const scene = useRef<Scene | null>(null);
  const [failed, setFailed] = useState(false);
  const [zone, setZone] = useState<Zone | null>(null);
  const [saved, setSaved] = useState(false);
  const pickZone = useRef<(z: Zone | null, side: number) => void>(() => {});
  pickZone.current = (z, side) => {
    setZone(z);
    scene.current?.flyTo(z, side);
  };

  // Set up three.js once.
  useEffect(() => {
    const el = box.current!;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    } catch {
      setFailed(true);
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    el.appendChild(renderer.domElement);
    renderer.domElement.style.touchAction = "none";

    const world = new THREE.Scene();
    world.background = new THREE.Color(0xf3f4f6);
    world.add(new THREE.HemisphereLight(0xffffff, 0xb9b9c4, 2.2));
    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.position.set(1.5, 3, 2.5);
    world.add(sun);
    const back = new THREE.DirectionalLight(0xffffff, 0.6);
    back.position.set(-1.5, 2, -2.5);
    world.add(back);

    const fig = buildFigure();
    world.add(fig.root);

    const camera = new THREE.PerspectiveCamera(35, 1, 0.05, 20);
    const start = viewFor(null);
    camera.position.copy(start.pos);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(start.target);
    controls.enablePan = false;
    controls.minDistance = 0.45;
    controls.maxDistance = 3.6;
    controls.minPolarAngle = 0.35;
    controls.maxPolarAngle = 2.3;
    controls.update();

    const render = () => renderer.render(world, camera);
    controls.addEventListener("change", render);

    // Smooth camera moves, rendering only while moving.
    let anim = 0;
    const flyTo = (z: Zone | null, side = 1) => {
      cancelAnimationFrame(anim);
      const to = viewFor(z, side);
      const fromPos = camera.position.clone();
      const fromTarget = controls.target.clone();
      const t0 = performance.now();
      const step = (now: number) => {
        const k = Math.min(1, (now - t0) / 500);
        const e = 1 - Math.pow(1 - k, 3);
        camera.position.lerpVectors(fromPos, to.pos, e);
        controls.target.lerpVectors(fromTarget, to.target, e);
        controls.update();
        render();
        if (k < 1) anim = requestAnimationFrame(step);
      };
      anim = requestAnimationFrame(step);
    };

    const resize = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      render();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    resize();

    // A tap (not a drag) picks the body part under the finger.
    const ray = new THREE.Raycaster();
    let downAt: [number, number] | null = null;
    const onDown = (e: PointerEvent) => (downAt = [e.clientX, e.clientY]);
    const onUp = (e: PointerEvent) => {
      if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 8) return;
      downAt = null;
      const r = renderer.domElement.getBoundingClientRect();
      ray.setFromCamera(
        new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1),
        camera,
      );
      const hit = ray.intersectObjects(fig.pickables, false)[0];
      if (!hit) return;
      const z = zoneOf(hit.object.userData.part as string, hit.point);
      if (z) pickZone.current(z, hit.point.x < 0 ? -1 : 1);
    };
    renderer.domElement.addEventListener("pointerdown", onDown);
    renderer.domElement.addEventListener("pointerup", onUp);

    scene.current = { renderer, camera, controls, fig, render, flyTo };
    return () => {
      cancelAnimationFrame(anim);
      ro.disconnect();
      controls.dispose();
      world.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose());
        }
      });
      renderer.dispose();
      renderer.domElement.remove();
      scene.current = null;
    };
  }, []);

  // Re-dress whenever the garment or design changes.
  const designKey = JSON.stringify(props.design);
  useEffect(() => {
    const s = scene.current;
    if (!s) return;
    dress(s.fig, { garment: props.garment, design: props.design });
    s.render();
  }, [props.garment, designKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const g = props.garment ? garmentByKey(props.garment) : undefined;
  const wantsBottom = zone === "legs";
  const garmentFits = g && (wantsBottom ? g.area === "bottom" : g.area !== "bottom");
  const options = useMemo(
    () => (zone && g && garmentFits ? g.design.filter((o) => ZONE_OPTIONS[zone].includes(o.key)) : []),
    [zone, g, garmentFits],
  );
  const garmentChoices = GARMENTS.filter(
    (x) => (!props.garments || props.garments.includes(x.key)) && (wantsBottom ? x.area === "bottom" : x.area !== "bottom"),
  );

  function snapshot() {
    const s = scene.current;
    if (!s) return;
    s.render();
    s.renderer.domElement.toBlob(
      (b) => {
        if (!b) return;
        props.onSnapshot(b);
        setSaved(true);
        setTimeout(() => setSaved(false), 2500);
      },
      "image/jpeg",
      0.85,
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-page" role="dialog" aria-modal="true">
      <header className="flex items-center justify-between gap-2 bg-white px-2 py-1 shadow-sm">
        <button
          type="button"
          onClick={() => pickZone.current(null, 1)}
          disabled={!zone}
          className="flex h-12 items-center gap-1 rounded-xl px-2 text-lg text-brand disabled:text-muted"
        >
          <Icon name="back" />
          {t("three.zoomOut")}
        </button>
        <p className="truncate text-lg font-semibold">{g ? garmentName(t, { garment: g.key, name: null }) : t("orders.view3d")}</p>
        <button
          type="button"
          onClick={props.onClose}
          className="flex h-12 items-center gap-1 rounded-xl bg-brand px-4 text-lg font-semibold text-white"
        >
          <Icon name="check" />
          {t("draw.done")}
        </button>
      </header>

      <div className="relative min-h-0 flex-1">
        <div ref={box} className="absolute inset-0" aria-label={t("three.tapHint")} />
        {failed ? (
          <p className="absolute inset-x-4 top-6 rounded-xl bg-white p-4 text-lg">{t("three.failed")}</p>
        ) : (
          !zone && (
            <p className="pointer-events-none absolute inset-x-4 top-3 rounded-xl bg-white/90 px-3 py-2 text-center text-base">
              {t("three.tapHint")}
            </p>
          )
        )}
        {saved && (
          <p className="absolute inset-x-4 bottom-3 rounded-xl bg-green-50 px-3 py-2 text-center text-lg text-green-900">
            ✓ {t("three.saved")}
          </p>
        )}
      </div>

      {zone && (
        <section className="max-h-[48%] overflow-y-auto rounded-t-2xl bg-white p-4 shadow-[0_-4px_12px_rgba(0,0,0,0.08)]">
          <h2 className="mb-3 text-xl font-semibold">{t(`three.zones.${zone}`)}</h2>
          <div className="flex flex-col gap-4">
            {!garmentFits && (
              <fieldset>
                <legend className="mb-1 text-lg font-medium">{t("three.pickGarment")}</legend>
                <div className="grid grid-cols-4 gap-2">
                  {garmentChoices.map((x) => (
                    <button
                      key={x.key}
                      type="button"
                      onClick={() => props.onGarment(x.key)}
                      className="flex min-h-24 flex-col items-center gap-0.5 rounded-xl border-2 border-gray-200 bg-white p-1"
                    >
                      <GarmentArt garment={x.key} />
                      <span className="text-sm leading-tight">{t(`garments.${x.key}`)}</span>
                    </button>
                  ))}
                </div>
              </fieldset>
            )}
            {options.map((o) => (
              <DesignPicker key={o.key} option={o} value={props.design[o.key]} onChange={(v) => props.onDesign(o.key, v)} />
            ))}
            {g && (
              <button
                type="button"
                onClick={snapshot}
                className="flex min-h-12 items-center justify-center gap-2 rounded-xl border-2 border-brand text-lg font-medium text-brand"
              >
                <Icon name="camera" />
                {t("three.savePicture")}
              </button>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
