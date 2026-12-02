import { useEffect, useRef, useState } from "react";

const reducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * A number that counts up from 0 the first time it scrolls into view. The
 * server (and reduced motion) shows the final value straight away.
 */
export function CountUp({ value, format = (n) => n.toLocaleString("en-US"), duration = 1400 }: {
  value: number;
  format?: (n: number) => string;
  duration?: number;
}) {
  const [shown, setShown] = useState(value);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (reducedMotion() || !ref.current) return;
    let frame = 0;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      const start = performance.now();
      const tick = (now: number) => {
        const t = Math.min(1, (now - start) / duration);
        // Ease out: fast at first, settling on the value.
        setShown(value * (1 - Math.pow(1 - t, 3)));
        if (t < 1) frame = requestAnimationFrame(tick);
      };
      setShown(0);
      frame = requestAnimationFrame(tick);
    });
    observer.observe(ref.current);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [value, duration]);
  return <span ref={ref}>{format(shown)}</span>;
}

export interface TickerItem {
  industry: string;
  section: string;
  lift: number;
}

/**
 * Winning tests sliding by: "Activewear · Stock Urgency · +21.7%". The list
 * is drawn twice so the loop is seamless; hover pauses it.
 */
export function WinTicker({ items, format }: { items: TickerItem[]; format: (n: number) => string }) {
  const row = items.map((item, index) => (
    <li key={index}>
      <span className="pv-ticker__industry">{item.industry}</span>
      <span className="pv-ticker__section">{item.section}</span>
      <b>{format(item.lift)}</b>
    </li>
  ));
  return (
    <div className="pv-ticker" aria-label="Recent winning tests">
      <span className="pv-ticker__label">
        <i aria-hidden="true" /> Live from our test log
      </span>
      <div className="pv-ticker__viewport">
        <ul className="pv-ticker__track">
          {row}
          {/* The copy that makes the loop seamless; screen readers skip it. */}
          {items.map((item, index) => (
            <li key={`copy-${index}`} aria-hidden="true">
              <span className="pv-ticker__industry">{item.industry}</span>
              <span className="pv-ticker__section">{item.section}</span>
              <b>{format(item.lift)}</b>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
