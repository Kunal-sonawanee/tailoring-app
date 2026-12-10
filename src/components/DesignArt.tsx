// Small line drawings for garments and design choices, so the tailor picks by picture, not by word.
// All drawn in a 64×64 box: white = cloth, grey = skin/cut-out, currentColor = outline.
// Cloth tiles use small photo-style pictures from public/garments/ (WebP, ~6 KB each), with the drawing as fallback.
import { useState, type ReactNode } from "react";
import type { DesignOption } from "../../shared/garments";

const SKIN = "#e5e7eb";
const CLOTH = "#ffffff";

function Svg({ children, size = 64 }: { children: ReactNode; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinejoin="round"
      strokeLinecap="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

const Cloth = ({ d }: { d: string }) => <path d={d} fill={CLOTH} />;
const Cut = ({ d }: { d: string }) => <path d={d} fill={SKIN} />;

// ---- Necklines (front and back use the same shapes) ----

const BODICE = "M8 24 Q12 15 22 13 L42 13 Q52 15 56 24 L56 60 L8 60 Z";

const NECK: Record<string, ReactNode> = {
  round: <Cut d="M23 13 Q32 31 41 13 Z" />,
  v: <Cut d="M23 13 L32 36 L41 13 Z" />,
  u: <Cut d="M23 13 L23 27 Q32 40 41 27 L41 13 Z" />,
  square: <Cut d="M23 13 L23 31 L41 31 L41 13 Z" />,
  boat: <Cut d="M15 15 Q32 25 49 15 L42 13 L22 13 Z" />,
  sweetheart: <Cut d="M22 13 L22 25 Q26 33 32 27 Q38 33 42 25 L42 13 Z" />,
  keyhole: (
    <>
      <Cut d="M25 13 Q32 21 39 13 Z" />
      <ellipse cx="32" cy="28" rx="3.5" ry="6" fill={SKIN} />
    </>
  ),
  high: (
    <>
      <path d="M24 13 L24 4 L40 4 L40 13" fill={CLOTH} />
      <Cut d="M27 4 Q32 7 37 4 Z" />
    </>
  ),
  halter: (
    <>
      <Cut d="M8 24 Q12 15 22 13 L28 13 L17 38 L8 38 Z" />
      <Cut d="M56 24 Q52 15 42 13 L36 13 L47 38 L56 38 Z" />
      <Cut d="M28 13 Q32 18 36 13 Z" />
    </>
  ),
  deep_u: <Cut d="M22 13 L22 36 Q32 52 42 36 L42 13 Z" />,
  dori: (
    <>
      <Cut d="M21 13 L21 30 Q32 46 43 30 L43 13 Z" />
      <path d="M21 30 L43 30 M32 30 L27 42 M32 30 L37 42" />
      <circle cx="32" cy="30" r="2" fill="currentColor" />
    </>
  ),
  button: (
    <>
      <Cut d="M24 13 Q32 25 40 13 Z" />
      <path d="M32 24 L32 60" />
      {[32, 41, 50].map((y) => (
        <circle key={y} cx="35" cy={y} r="1.6" fill="currentColor" />
      ))}
    </>
  ),
  collar: (
    <>
      <Cut d="M26 13 L32 23 L38 13 Z" />
      <path d="M24 12 L32 23 L21 26 Z M40 12 L32 23 L43 26 Z" fill={CLOTH} />
    </>
  ),
  mandarin: (
    <>
      <Cut d="M27 13 L32 21 L37 13 Z" />
      <path d="M24 13 L24 7 Q32 5 40 7 L40 13" fill={CLOTH} />
    </>
  ),
};

function NeckArt({ value }: { value: string }) {
  return (
    <Svg>
      <Cloth d={BODICE} />
      {NECK[value]}
    </Svg>
  );
}

// ---- Sleeves ----

const SLEEVE_LEN: Record<string, number> = {
  sleeveless: 0,
  cap: 5,
  short: 11,
  half: 13,
  puff: 11,
  elbow: 21,
  bell: 24,
  three_quarter: 30,
  full: 40,
};

/** Left sleeve hanging from the shoulder; the right one is its mirror. */
function sleevePath(value: string): string | null {
  const len = SLEEVE_LEN[value] ?? 11;
  if (!len) return null;
  const dx = -0.33;
  const a = [22, 12]; // shoulder top
  const b = [22, 26]; // armpit
  const o = [14, 15]; // outer shoulder
  const end = (p: number[], extra = 0) => [p[0] + dx * len - extra, p[1] + len] as const;
  if (value === "bell") {
    const [x1, y1] = end(o, 5);
    const [x2, y2] = end(b, -3);
    return `M${a} L${o} L${x1} ${y1} L${x2} ${y2} L${b} Z`;
  }
  if (value === "puff") return `M${a} Q2 10 ${end(o)[0]} ${end(o)[1]} Q16 30 ${b} Z`;
  return `M${a} L${o} L${end(o).join(" ")} L${end(b).join(" ")} L${b} Z`;
}

function SleeveArt({ value }: { value: string }) {
  const sleeve = sleevePath(value);
  const arm = "M15 16 L3 54 L9 55 L22 24";
  return (
    <Svg>
      {[0, 1].map((side) => (
        <g key={side} transform={side ? "translate(64 0) scale(-1 1)" : undefined}>
          <path d={arm} fill={SKIN} stroke="none" />
          {sleeve && <Cloth d={sleeve} />}
        </g>
      ))}
      <Cloth d="M22 12 Q32 19 42 12 L44 60 L20 60 Z" />
    </Svg>
  );
}

// ---- Fit / silhouette of tops ----

const FIT: Record<string, string> = {
  straight: "M24 6 L40 6 L44 14 L43 58 L21 58 L20 14 Z",
  a_line: "M24 6 L40 6 L44 14 L53 58 L11 58 L20 14 Z",
  anarkali: "M24 6 L40 6 L43 14 L41 26 Q56 44 59 58 L5 58 Q8 44 23 26 L21 14 Z",
  regular: "M22 6 L42 6 L47 14 L46 58 L18 58 L17 14 Z",
  slim: "M24 6 L40 6 L45 14 L40 34 L42 58 L22 58 L24 34 L19 14 Z",
};

function FitArt({ value }: { value: string }) {
  return (
    <Svg>
      <Cloth d={FIT[value] ?? FIT.straight} />
      <Cut d="M28 6 Q32 11 36 6 Z" />
    </Svg>
  );
}

// ---- Bottoms ----

const SLIM = "M20 6 L44 6 L42 58 L35 58 L32 24 L29 58 L22 58 Z";
const BOTTOM: Record<string, ReactNode> = {
  regular: <Cloth d="M18 6 L46 6 L48 58 L35 58 L32 24 L29 58 L16 58 Z" />,
  pant: <Cloth d="M18 6 L46 6 L48 58 L35 58 L32 24 L29 58 L16 58 Z" />,
  slim: <Cloth d={SLIM} />,
  loose: <Cloth d="M18 6 L46 6 L58 58 L34 58 L32 26 L30 58 L6 58 Z" />,
  palazzo: <Cloth d="M18 6 L46 6 L60 58 L34 58 L32 26 L30 58 L4 58 Z" />,
  salwar: <Cloth d="M16 6 L48 6 Q60 34 46 52 L40 58 L33 58 L32 30 L31 58 L24 58 L18 52 Q4 34 16 6 Z" />,
  churidar: (
    <>
      <Cloth d={SLIM} />
      <path d="M23 46 L29 46 M23 50 L29 50 M23 54 L29 54 M35 46 L41 46 M35 50 L41 50 M35 54 L41 54" />
    </>
  ),
  patiala: (
    <>
      <Cloth d="M14 6 L50 6 Q64 30 48 54 L40 58 L33 58 L32 28 L31 58 L24 58 L16 54 Q0 30 14 6 Z" />
      <path d="M21 10 Q16 30 22 50 M43 10 Q48 30 42 50 M26 10 Q23 24 26 34 M38 10 Q41 24 38 34" />
    </>
  ),
  dhoti: (
    <>
      <Cloth d="M16 6 L48 6 L53 40 L44 58 L34 58 L32 30 L30 58 L20 58 L11 40 Z" />
      <path d="M18 10 Q32 34 46 10 M22 12 Q32 26 42 12" />
    </>
  ),
};

function BottomArt({ value }: { value: string }) {
  return <Svg>{BOTTOM[value] ?? BOTTOM.regular}</Svg>;
}

// ---- Shirt collar, pocket; waistband ----

const SHIRT_FRONT = "M10 22 Q14 14 24 12 L40 12 Q50 14 54 22 L54 62 L10 62 Z";

const COLLAR: Record<string, ReactNode> = {
  regular: <path d="M24 12 L32 24 L18 28 Z M40 12 L32 24 L46 28 Z" fill={CLOTH} />,
  button_down: (
    <>
      <path d="M24 12 L32 24 L18 28 Z M40 12 L32 24 L46 28 Z" fill={CLOTH} />
      <circle cx="21" cy="25" r="1.4" fill="currentColor" />
      <circle cx="43" cy="25" r="1.4" fill="currentColor" />
    </>
  ),
  mandarin: <path d="M23 13 L23 6 Q32 4 41 6 L41 13" fill={CLOTH} />,
};

function CollarArt({ value }: { value: string }) {
  return (
    <Svg>
      <Cloth d={SHIRT_FRONT} />
      <Cut d="M26 12 L32 22 L38 12 Z" />
      <path d="M32 24 L32 62" />
      {COLLAR[value]}
    </Svg>
  );
}

function PocketArt({ value }: { value: string }) {
  const n = value === "two" ? 2 : value === "one" ? 1 : 0;
  return (
    <Svg>
      <Cloth d={SHIRT_FRONT} />
      <Cut d="M26 12 L32 22 L38 12 Z" />
      <path d="M32 22 L32 62" />
      {n >= 1 && <path d="M38 30 L48 30 L48 41 L43 43 L38 41 Z" />}
      {n >= 2 && <path d="M16 30 L26 30 L26 41 L21 43 L16 41 Z" />}
    </Svg>
  );
}

function WaistbandArt({ value }: { value: string }) {
  return (
    <Svg>
      <Cloth d="M14 14 L50 14 L54 60 L36 60 L32 34 L28 60 L10 60 Z" />
      <Cloth d="M12 6 L52 6 L52 16 L12 16 Z" />
      {value === "nada" ? (
        <path d="M32 11 Q30 22 26 30 M32 11 Q34 22 38 30" />
      ) : (
        <path d="M14 11 Q17 8 20 11 T26 11 T32 11 T38 11 T44 11 T50 11" />
      )}
    </Svg>
  );
}

/** Picture for one design value, or null when the option has no pictures (e.g. yes/no). */
export function DesignArt({ art, value }: { art: DesignOption["art"]; value: string }) {
  switch (art) {
    case "neck":
    case "back":
      return NECK[value] ? <NeckArt value={value} /> : null;
    case "sleeve":
      return value in SLEEVE_LEN ? <SleeveArt value={value} /> : null;
    case "fit":
      return FIT[value] ? <FitArt value={value} /> : null;
    case "bottom":
      return BOTTOM[value] ? <BottomArt value={value} /> : null;
    case "collar":
      return COLLAR[value] ? <CollarArt value={value} /> : null;
    case "pocket":
      return <PocketArt value={value} />;
    case "waistband":
      return <WaistbandArt value={value} />;
    default:
      return null;
  }
}

/** Cloths that have a picture in public/garments/<key>.webp. */
const GARMENT_PHOTOS = new Set(["blouse", "kurti", "salwar", "pant", "shirt", "custom"]);

/**
 * Picture for a garment tile. A photo-style picture when there is one; `outline` asks for the line
 * drawing instead (the drawing pad traces over it). Unknown cloths show the custom picture.
 */
export function GarmentArt({ garment, size = 64, outline = false }: { garment: string; size?: number; outline?: boolean }) {
  const [broken, setBroken] = useState(false);
  const key = GARMENT_PHOTOS.has(garment) ? garment : "custom";
  if (outline || broken) return <GarmentLines garment={garment} size={size} />;
  return (
    <img
      src={`/garments/${key}.webp`}
      alt=""
      width={size}
      height={size}
      loading="lazy"
      decoding="async"
      draggable={false}
      onError={() => setBroken(true)}
      style={{ width: size, height: size }}
      // multiply: the white around the cloth takes the tile's colour, so it sits on any background.
      className="shrink-0 select-none object-contain mix-blend-multiply"
    />
  );
}

function GarmentLines({ garment, size }: { garment: string; size: number }) {
  switch (garment) {
    case "blouse":
      return (
        <Svg size={size}>
          {[0, 1].map((s) => (
            <path key={s} transform={s ? "translate(64 0) scale(-1 1)" : undefined} d="M22 14 L13 18 L9 30 L21 30 Z" fill={CLOTH} />
          ))}
          <Cloth d="M20 14 Q32 22 44 14 L45 42 L19 42 Z" />
          <Cut d="M25 14 Q32 26 39 14 Z" />
        </Svg>
      );
    case "kurti":
      return (
        <Svg size={size}>
          {[0, 1].map((s) => (
            <path key={s} transform={s ? "translate(64 0) scale(-1 1)" : undefined} d="M22 6 L13 10 L5 40 L13 41 L21 20 Z" fill={CLOTH} />
          ))}
          <Cloth d={FIT.a_line} />
          <Cut d="M27 6 L32 16 L37 6 Z" />
        </Svg>
      );
    case "salwar":
      return <BottomArt value="salwar" />;
    case "pant":
      return <BottomArt value="regular" />;
    case "shirt":
      return (
        <Svg size={size}>
          {[0, 1].map((s) => (
            <path key={s} transform={s ? "translate(64 0) scale(-1 1)" : undefined} d="M18 8 L10 12 L3 54 L11 55 L19 24 Z" fill={CLOTH} />
          ))}
          <Cloth d="M18 8 L46 8 L47 60 L17 60 Z" />
          <path d="M24 8 L32 18 L18 21 Z M40 8 L32 18 L46 21 Z" fill={CLOTH} />
          <path d="M32 18 L32 60" />
          {[28, 38, 48].map((y) => (
            <circle key={y} cx="34.5" cy={y} r="1.4" fill="currentColor" />
          ))}
        </Svg>
      );
    default:
      // Custom: a pencil over a dotted outline.
      return (
        <Svg size={size}>
          <path d="M20 8 L44 8 L48 56 L16 56 Z" strokeDasharray="3 4" />
          <path d="M26 44 L42 20 L47 24 L31 48 L25 50 Z" fill={CLOTH} />
        </Svg>
      );
  }
}
