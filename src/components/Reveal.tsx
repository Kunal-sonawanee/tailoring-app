// Fades a section in when it scrolls into view, so a long form unfolds as the tailor scrolls
// instead of hiding parts behind "More". A section that is in view OR already scrolled past is shown,
// so a fast fling or a jump never leaves a section invisible.
import { useEffect, useRef, useState, type ReactNode } from "react";

export function Reveal({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (shown) return;
    const check = () => {
      const el = ref.current;
      if (el && el.getBoundingClientRect().top < window.innerHeight * 0.95) setShown(true);
    };
    check();
    window.addEventListener("scroll", check, { passive: true });
    window.addEventListener("resize", check);
    return () => {
      window.removeEventListener("scroll", check);
      window.removeEventListener("resize", check);
    };
  }, [shown]);
  return (
    <div ref={ref} className={`reveal ${shown ? "is-in" : ""}`}>
      {children}
    </div>
  );
}
