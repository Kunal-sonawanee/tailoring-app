// A plain dress-form figure built from simple shapes (no model file to download), and the clothes on it.
// Units are metres; the figure stands about 1.7 m tall with its feet at y = 0.
// Every mesh the tailor can tap carries userData.part: "torso" | "head" | "arm" | "legs".
import * as THREE from "three";
import { garmentByKey } from "../../shared/garments";

export type Zone = "neck" | "back" | "arm" | "body" | "legs";
export type Look = { garment: string | null; design: Record<string, string> };

const BODY_COLOR = 0xf4f4f5;
const CLOTH = "#d8cff7"; // one light lavender: the real fabric is a photo on the order
const SEG = 28;

// Torso outline: [radius, height], bottom to top. Squashed front-to-back by TORSO_DEPTH.
const TORSO: [number, number][] = [
  [0.0, 0.86],
  [0.12, 0.865],
  [0.15, 0.9],
  [0.158, 0.96],
  [0.152, 1.02],
  [0.145, 1.08],
  [0.15, 1.14],
  [0.165, 1.21],
  [0.175, 1.27],
  [0.178, 1.32],
  [0.165, 1.37],
  [0.12, 1.41],
  [0.06, 1.43],
  [0.045, 1.44],
];
const TORSO_DEPTH = 0.65;
const ARM_LEN = 0.6;
const SHOULDER_Y = 1.355;

function lathe(points: [number, number][], material: THREE.Material): THREE.Mesh {
  const geo = new THREE.LatheGeometry(
    points.map(([r, y]) => new THREE.Vector2(Math.max(r, 0.0001), y)),
    SEG,
  );
  const mesh = new THREE.Mesh(geo, material);
  mesh.scale.z = TORSO_DEPTH;
  return mesh;
}

function part<T extends THREE.Object3D>(obj: T, name: string): T {
  obj.userData.part = name;
  return obj;
}

export type Figure = {
  root: THREE.Group;
  /** Meshes the tap-test looks at (body and clothes). */
  pickables: THREE.Object3D[];
  arms: [THREE.Group, THREE.Group];
  clothes: THREE.Group;
};

export function buildFigure(): Figure {
  const skin = new THREE.MeshStandardMaterial({ color: BODY_COLOR, roughness: 0.85 });
  const root = new THREE.Group();
  const pickables: THREE.Object3D[] = [];
  const add = (o: THREE.Object3D, parent: THREE.Object3D = root) => {
    parent.add(o);
    pickables.push(o);
    return o;
  };

  // Head: a smooth egg, no face.
  const head = part(new THREE.Mesh(new THREE.SphereGeometry(0.095, SEG, 16), skin), "head");
  head.scale.set(0.85, 1.1, 0.9);
  head.position.y = 1.57;
  add(head);
  const neck = part(new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.048, 0.12, SEG), skin), "torso");
  neck.position.y = 1.46;
  add(neck);
  add(part(lathe(TORSO, skin), "torso"));

  // Arms hang from the shoulders, a little away from the body.
  const arms = [-1, 1].map((side) => {
    const g = new THREE.Group();
    g.position.set(side * 0.2, SHOULDER_Y, 0);
    g.rotation.z = side * 0.12;
    root.add(g);
    const upper = part(new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.22, 6, SEG), skin), "arm");
    upper.position.y = -0.15;
    const fore = part(new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.22, 6, SEG), skin), "arm");
    fore.position.y = -0.43;
    const hand = part(new THREE.Mesh(new THREE.SphereGeometry(0.04, 16, 12), skin), "arm");
    hand.position.y = -0.6;
    hand.scale.set(0.8, 1.2, 0.6);
    [upper, fore, hand].forEach((m) => add(m, g));
    return g;
  }) as [THREE.Group, THREE.Group];

  for (const side of [-1, 1]) {
    const thigh = part(new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.36, 6, SEG), skin), "legs");
    thigh.position.set(side * 0.085, 0.66, 0);
    const shin = part(new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.36, 6, SEG), skin), "legs");
    shin.position.set(side * 0.085, 0.27, 0);
    const foot = part(new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 0.2), skin), "legs");
    foot.position.set(side * 0.085, 0.045, 0.04);
    [thigh, shin, foot].forEach((m) => add(m));
  }

  // A round stand under the feet.
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.34, 0.02, 48),
    new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.9 }),
  );
  base.position.y = 0.01;
  root.add(base);

  const clothes = new THREE.Group();
  root.add(clothes);
  return { root, pickables, arms, clothes };
}

/** Sleeve length as a share of the arm, by design value. */
const SLEEVE_SHARE: Record<string, number> = {
  sleeveless: 0,
  cap: 0.12,
  short: 0.27,
  half: 0.32,
  puff: 0.25,
  elbow: 0.5,
  bell: 0.58,
  three_quarter: 0.74,
  full: 0.98,
};
const DEFAULT_SLEEVE: Record<string, string> = { blouse: "short", kurti: "three_quarter", shirt: "full", custom: "short" };

/** Leg shape by bottom style: [top radius, bottom radius, hem height]. */
const LEG_SHAPE: Record<string, [number, number, number]> = {
  regular: [0.09, 0.07, 0.06],
  pant: [0.09, 0.07, 0.06],
  slim: [0.085, 0.058, 0.06],
  churidar: [0.085, 0.056, 0.06],
  loose: [0.1, 0.12, 0.06],
  palazzo: [0.11, 0.17, 0.05],
  salwar: [0.13, 0.065, 0.09],
  patiala: [0.15, 0.065, 0.12],
  dhoti: [0.13, 0.1, 0.2],
};

/** Removes old clothes and dresses the figure for this garment, design and colour. */
export function dress(fig: Figure, look: Look) {
  for (const old of [...fig.clothes.children, ...fig.arms.flatMap((a) => a.children.filter((c) => c.userData.cloth))]) {
    old.parent?.remove(old);
    old.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
        (o.material as THREE.Material).dispose();
      }
    });
    const i = fig.pickables.indexOf(old);
    if (i >= 0) fig.pickables.splice(i, 1);
  }
  const g = look.garment ? garmentByKey(look.garment) : undefined;
  if (!g) return;

  const cloth = new THREE.MeshStandardMaterial({
    color: CLOTH,
    roughness: 0.7,
    side: THREE.DoubleSide,
  });
  const addCloth = (m: THREE.Object3D, name: string, parent: THREE.Object3D = fig.clothes) => {
    m.userData.cloth = true;
    m.userData.part = name;
    parent.add(m);
    fig.pickables.push(m);
  };
  const grow = (pts: [number, number][]) => pts.map(([r, y]) => [r * 1.07 + 0.006, y] as [number, number]);

  if (g.area === "bottom") {
    const style = look.design.style ?? look.design.fit ?? (g.key === "salwar" ? "salwar" : "regular");
    const [rTop, rBottom, hem] = LEG_SHAPE[style] ?? LEG_SHAPE.regular;
    addCloth(lathe(grow(TORSO.filter(([, y]) => y <= 1.04).map(([r, y]) => [r, Math.max(y, 0.8)])), cloth), "legs");
    for (const side of [-1, 1]) {
      const h = 0.92 - hem;
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBottom, h, SEG, 1, true), cloth);
      leg.position.set(side * 0.088, hem + h / 2, 0);
      addCloth(leg, "legs");
    }
    return;
  }

  // Tops: body piece from a starting height up to the neck.
  let body: [number, number][];
  if (g.area === "long_top") {
    const fit = look.design.fit ?? "straight";
    const hemR = fit === "anarkali" ? 0.42 : fit === "a_line" ? 0.3 : 0.21;
    const flareFrom = fit === "anarkali" ? 1.08 : 0.9;
    body = [[hemR, 0.42], ...TORSO.filter(([, y]) => y >= flareFrom)];
  } else {
    const from = g.key === "blouse" ? 1.1 : g.key === "shirt" ? 0.84 : 0.95;
    body = TORSO.filter(([, y]) => y >= from);
  }
  body = grow(body.filter(([, y]) => y <= 1.425));
  addCloth(lathe(body, cloth), "torso");

  const sleeve = look.design.sleeve ?? DEFAULT_SLEEVE[g.key] ?? "short";
  const share = SLEEVE_SHARE[sleeve] ?? 0.27;
  if (share > 0) {
    for (const arm of fig.arms) {
      const len = share * ARM_LEN;
      const mesh =
        sleeve === "puff"
          ? new THREE.Mesh(new THREE.SphereGeometry(0.075, SEG, 12), cloth)
          : new THREE.Mesh(new THREE.CylinderGeometry(0.054, sleeve === "bell" ? 0.09 : 0.05, len, SEG, 1, true), cloth);
      mesh.position.y = sleeve === "puff" ? -0.07 : -len / 2 + 0.01;
      addCloth(mesh, "arm", arm);
    }
  }
}

/** Which zone a tap on the figure means. Torso hits near the neck are "neck" (front) or "back". */
export function zoneOf(part: string, p: THREE.Vector3): Zone | null {
  if (part === "head") return p.z >= 0 ? "neck" : "back";
  if (part === "arm") return "arm";
  if (part === "legs") return "legs";
  if (part === "torso") {
    if (p.y > 1.36 && Math.abs(p.x) < 0.11) return p.z >= 0 ? "neck" : "back";
    return p.z < -0.02 ? "back" : "body";
  }
  return null;
}

/**
 * Camera target and position for each zone (and the whole figure). Targets sit a little below the part,
 * so the part shows in the top half of the screen, above the panel of pictures.
 */
export function viewFor(zone: Zone | null, side = 1): { target: THREE.Vector3; pos: THREE.Vector3 } {
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  switch (zone) {
    case "neck":
      return { target: v(0, 1.28, 0), pos: v(0, 1.4, 0.85) };
    case "back":
      return { target: v(0, 1.18, 0), pos: v(0, 1.35, -1.0) };
    case "arm":
      return { target: v(side * 0.24, 1.04, 0), pos: v(side * 0.55, 1.18, 1.2) };
    case "body":
      return { target: v(0, 0.98, 0), pos: v(0, 1.1, 1.6) };
    case "legs":
      return { target: v(0, 0.3, 0), pos: v(0, 0.55, 2.1) };
    default:
      return { target: v(0, 0.88, 0), pos: v(0, 1.05, 2.9) };
  }
}
