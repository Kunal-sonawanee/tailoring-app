// A few line icons drawn inline (no icon library). 24×24, stroke = currentColor.
const PATHS = {
  home: "M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10",
  users: "M9 11a4 4 0 100-8 4 4 0 000 8zM2 21c0-4 3-6 7-6s7 2 7 6M17 3.5a4 4 0 010 7M19 15c2 .6 3 2.6 3 6",
  list: "M9 6h12M9 12h12M9 18h12M4 6h.01M4 12h.01M4 18h.01",
  settings: "M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1M15 4v4M9 10v4M17 16v4",
  plus: "M12 5v14M5 12h14",
  phone: "M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2z",
  whatsapp: "M20 12a8 8 0 01-11.8 7L4 20l1.1-4A8 8 0 1120 12zM9 9c0 3 2 6 6 6",
  camera: "M3 8h4l2-3h6l2 3h4v12H3zM12 17a4 4 0 100-8 4 4 0 000 8z",
  image: "M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15.5 9h.01",
  search: "M11 18a7 7 0 100-14 7 7 0 000 14zM20 20l-4-4",
  back: "M15 18l-6-6 6-6",
  forward: "M9 18l6-6-6-6",
  check: "M5 12l5 5 9-10",
  x: "M6 6l12 12M18 6L6 18",
  edit: "M4 20h4L19 9l-4-4L4 16zM13 7l4 4",
  trash: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13",
  logout: "M14 4h5v16h-5M10 8l-4 4 4 4M6 12h11",
  ruler: "M3 17L17 3l4 4L7 21zM7 13l2 2M10 10l2 2M13 7l2 2",
  calendar: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4",
  more: "M12 5h.01M12 12h.01M12 19h.01",
  undo: "M9 14L4 9l5-5M4 9h11a5 5 0 010 10h-3",
  bell: "M6 16v-5a6 6 0 0112 0v5l2 2H4zM10 21a2 2 0 004 0",
  cube: "M12 3l8 4.5v9L12 21l-8-4.5v-9zM12 12l8-4.5M12 12v9M12 12L4 7.5",
  pen: "M4 20l4-1L19 8l-3-3L5 16zM14 7l3 3",
  clock: "M12 21a9 9 0 100-18 9 9 0 000 18zM12 7v5l3 2",
  alert: "M12 3l10 18H2zM12 10v4M12 17h.01",
  scissors: "M6 9a3 3 0 100-6 3 3 0 000 6zM6 21a3 3 0 100-6 3 3 0 000 6zM8.1 7.9L20 20M8.1 16.1L20 4",
  bag: "M5 8h14l-1 13H6zM9 8V6a3 3 0 016 0v2",
  rupee: "M7 4h10M7 9h10M7 4h3a5 5 0 010 10H7l8 7",
  printer: "M6 9V3h12v6M6 18H4v-7h16v7h-2M8 14h8v7H8z",
  receipt: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6M9 16h3",
  download: "M12 4v11M7 10l5 5 5-5M5 20h14",
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 22, className = "" }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
