import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * A filter card that stays at the top while the list scrolls (My sections, Library, Popular).
 * While it is stuck, the parts marked `.pvp-findbar__more` (result line, Desktop / Mobile) are hidden so the
 * bar stays small (user, 2027-01-02). The height they free is given back as margin below the bar IN THE SAME
 * render (measured beforehand, while they show), so the page under it never moves. An in-between layout made
 * the browser's scroll anchoring shift the page, which unstuck the bar again: it flickered.
 */
export function StickyBar({ children }: { children: ReactNode }) {
  const bar = useRef<HTMLDivElement>(null);
  const freedRef = useRef(0);
  const [stuck, setStuck] = useState(false);

  useEffect(() => {
    let frame = 0;
    const measure = () => {
      const element = bar.current;
      const more = element?.querySelector<HTMLElement>(".pvp-findbar__more");
      if (!element || !more || element.classList.contains("is-stuck")) return;
      const previous = more.previousElementSibling as HTMLElement | null;
      const gap = previous ? more.getBoundingClientRect().top - previous.getBoundingClientRect().bottom : 0;
      freedRef.current = Math.max(0, Math.round(more.offsetHeight + gap));
    };
    const check = () => {
      frame = 0;
      const element = bar.current;
      if (!element) return;
      measure();
      setStuck(window.scrollY > 0 && element.getBoundingClientRect().top <= 0.5);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(check);
    };
    check();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  const freed = stuck ? freedRef.current : 0;
  return (
    <div
      ref={bar}
      className={`pvp-findbar${stuck ? " is-stuck" : ""}`}
      style={freed ? { marginBottom: `${freed - 12}px` } : undefined}
    >
      {children}
    </div>
  );
}
