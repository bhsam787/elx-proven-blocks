import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import type { DailyPoint, StoreTotals, TestResult, WidgetMarker, WidgetStats } from "../services/analytics.server";
import { MIN_ORDERS_TOTAL, MIN_VISITORS_PER_GROUP } from "../services/analytics-stats";
import { createPortal } from "react-dom";
import { Icon } from "./Icon";
import { CountUp } from "./HeroMotion";

/** Shared pieces of the Analytics and A/B tests pages. */

export const RANGES = [
  { id: "7d", label: "7 days", days: 7 },
  { id: "30d", label: "30 days", days: 30 },
  { id: "90d", label: "90 days", days: 90 },
] as const;

/** The holdout test's minimum sample (see the honesty rules). */
export const MIN_VISITORS = MIN_VISITORS_PER_GROUP;
export const MIN_ORDERS = MIN_ORDERS_TOTAL;

/* ---------- Formatting ---------- */

export function money(value: number, currency: string, exact = false) {
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      maximumFractionDigits: exact ? 2 : 0,
      minimumFractionDigits: exact ? 2 : 0,
    }).format(value);
  } catch {
    return `${Math.round(value).toLocaleString("en-US")} ${currency}`;
  }
}
export const num = (value: number) => Math.round(value).toLocaleString("en-US");
export const percent = (value: number, digits = 0) => `${(value * 100).toFixed(digits)}%`;
export const dayLabel = (day: string, long = false) =>
  new Date(`${day.slice(0, 10)}T12:00:00Z`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    ...(long ? { weekday: "short" } : {}),
    timeZone: "UTC",
  });

/** Change vs the previous period, or null when there's nothing to compare. */
export function change(now: number, before: number) {
  if (!before) return null;
  return now / before - 1;
}

/* ---------- Pieces ---------- */

function Delta({ now, before, days }: { now: number; before: number; days: number }) {
  const delta = change(now, before);
  if (delta === null)
    return now > 0 ? <span className="pv-an-delta is-new">New this period</span> : null;
  const flat = Math.abs(delta) < 0.005;
  const up = delta > 0;
  return (
    <span className={`pv-an-delta ${flat ? "is-flat" : up ? "is-up" : "is-down"}`}>
      <span aria-hidden="true">{flat ? "●" : up ? "▲" : "▼"}</span>
      <span className="pv-an-sr">{flat ? "No change" : up ? "Up" : "Down"}</span>
      {!flat && ` ${percent(Math.abs(delta))}`}
      <span className="pv-an-delta__vs"> vs previous {days} days</span>
    </span>
  );
}

export function Kpi({
  label,
  hint,
  value,
  previous,
  format,
  days,
  accent,
  icon,
  tip,
}: {
  label: string;
  hint: ReactNode;
  tip?: string;
  value: number;
  /** The previous period, for ▲▼; leave out when there is none (A/B tests). */
  previous?: number;
  format: (n: number) => string;
  days: number;
  accent?: boolean;
  icon: string;
}) {
  return (
    <div className={`pv-an-kpi${accent ? " is-accent" : ""}`}>
      <span className="pv-an-kpi__icon">
        <Icon name={icon} size={16} />
      </span>
      <dt>
        <span className="pv-an-kpi__label">
          {label}
          {tip && <Tip text={tip} label={label} />}
        </span>
        <small>{hint}</small>
      </dt>
      <dd>
        <span className="pv-an-kpi__value">
          <CountUp value={value} format={format} />
        </span>
        {previous !== undefined && <Delta now={value} before={previous} days={days} />}
      </dd>
    </div>
  );
}

export function Sparkline({ series, label }: { series: DailyPoint[]; label: string }) {
  const w = 96;
  const h = 28;
  const max = Math.max(1, ...series.map((point) => point.revenue));
  const step = series.length > 1 ? w / (series.length - 1) : w;
  const points = series.map((point, index) => `${(index * step).toFixed(1)},${(h - 2 - (point.revenue / max) * (h - 4)).toFixed(1)}`);
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  return (
    <svg className="pv-an-spark" viewBox={`0 0 ${w} ${h}`} width={w} height={h} role="img" aria-label={label}>
      <defs>
        <linearGradient id={`spark-${id}`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#fc4c02" stopOpacity="0.22" />
          <stop offset="1" stopColor="#fc4c02" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`M0,${h} L${points.join(" L")} L${w},${h} Z`} fill={`url(#spark-${id})`} />
      <polyline points={points.join(" ")} fill="none" stroke="#fc4c02" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

/* ---------- The chart ---------- */

/** Nice round top for an axis. */
function niceMax(value: number) {
  if (value <= 0) return 1;
  const power = Math.pow(10, Math.floor(Math.log10(value)));
  const unit = [1, 2, 2.5, 5, 10].find((n) => n * power >= value) ?? 10;
  return unit * power;
}

export function TrendChart({
  series,
  markers,
  currency,
  rangeDays,
  subject = "orders where the shopper saw an ELX section",
}: {
  series: DailyPoint[];
  markers: WidgetMarker[];
  currency: string;
  rangeDays: number;
  subject?: string;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(720);
  const [active, setActive] = useState<number | null>(null);
  useEffect(() => {
    const element = wrap.current;
    if (!element || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(280, entry.contentRect.width)));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const left = 52;
  const right = 20;
  const revTop = 22;
  const revH = 168;
  const gap = 30;
  const ordTop = revTop + revH + gap;
  const ordH = 58;
  const height = ordTop + ordH + 24;
  const inner = width - left - right;
  const n = series.length;
  const x = (index: number) => left + (n > 1 ? (index / (n - 1)) * inner : inner / 2);
  // Floors keep the axes readable on quiet days (no "$1, $1, $0").
  const revMax = niceMax(Math.max(10, ...series.map((point) => point.revenue)));
  const ordMax = niceMax(Math.max(2, ...series.map((point) => point.orders)));
  const yRev = (value: number) => revTop + revH - (value / revMax) * revH;
  const yOrd = (value: number) => ordTop + ordH - (value / ordMax) * ordH;
  const line = series.map((point, index) => `${x(index).toFixed(1)},${yRev(point.revenue).toFixed(1)}`);
  const barW = Math.max(2, Math.min(14, (inner / Math.max(1, n)) * 0.6));
  // About one day label per 70 px, on round steps.
  const fit = Math.max(2, Math.floor(inner / 70));
  const tickEvery = [1, 2, 5, 7, 10, 15, 30].find((step) => Math.ceil(n / step) <= fit) ?? 30;
  const markerAt = new Map(markers.map((marker) => [marker.day, marker]));
  const byDay = new Map<string, typeof markers>();
  markers.forEach((marker) => byDay.set(marker.day, [...(byDay.get(marker.day) ?? []), marker]));

  const totalRevenue = series.reduce((sum, point) => sum + point.revenue, 0);
  const totalOrders = series.reduce((sum, point) => sum + point.orders, 0);
  const best = series.reduce((top, point) => (point.revenue > top.revenue ? point : top), series[0]);
  const aria = `Daily revenue and orders from ${subject}, last ${rangeDays} days: ${money(
    totalRevenue,
    currency,
  )} from ${num(totalOrders)} orders.${best && best.revenue > 0 ? ` Best day ${dayLabel(best.day)} with ${money(best.revenue, currency)}.` : ""}${
    markers.length ? ` ${markers.length} section${markers.length === 1 ? "" : "s"} went live in this period.` : ""
  }`;

  const pick = (event: PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const px = ((event.clientX - box.left) / box.width) * width;
    const index = Math.round(((px - left) / inner) * (n - 1));
    setActive(Math.min(n - 1, Math.max(0, index)));
  };
  const keys = (event: KeyboardEvent<SVGSVGElement>) => {
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
      event.preventDefault();
      const delta = event.key === "ArrowRight" ? 1 : -1;
      setActive((current) => Math.min(n - 1, Math.max(0, (current ?? (delta > 0 ? -1 : n)) + delta)));
    } else if (event.key === "Escape") setActive(null);
  };

  const point = active !== null ? series[active] : null;
  const tipLeft = active !== null ? (x(active) / width) * 100 : 0;
  const empty = totalRevenue === 0 && totalOrders === 0;

  return (
    <div className="pv-an-chart" ref={wrap}>
      <div className="pv-an-chart__legend" aria-hidden="true">
        <span>
          <i className="is-rev" /> Revenue
        </span>
        <span>
          <i className="is-ord" /> Orders
        </span>
        {markers.length > 0 && (
          <span>
            <i className="is-mark" /> Section went live
          </span>
        )}
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        width="100%"
        height={height}
        role="img"
        aria-label={aria}
        tabIndex={0}
        className="pv-an-chart__svg"
        onPointerMove={pick}
        onPointerLeave={() => setActive(null)}
        onFocus={() => setActive((current) => current ?? n - 1)}
        onBlur={() => setActive(null)}
        onKeyDown={keys}
      >
        <defs>
          <linearGradient id="pv-an-area" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#fc4c02" stopOpacity="0.26" />
            <stop offset="1" stopColor="#fc4c02" stopOpacity="0.02" />
          </linearGradient>
        </defs>
        {/* Revenue panel */}
        <text x={left} y={12} className="pv-an-chart__panel">Revenue</text>
        {[0, 0.5, 1].map((t) => (
          <g key={t}>
            <line x1={left} x2={width - right} y1={yRev(revMax * t)} y2={yRev(revMax * t)} className="pv-an-chart__grid" />
            <text x={left - 8} y={yRev(revMax * t) + 4} textAnchor="end" className="pv-an-chart__tick">
              {money(revMax * t, currency)}
            </text>
          </g>
        ))}
        {!empty && (
          <>
            <path
              d={`M${x(0)},${revTop + revH} L${line.join(" L")} L${x(n - 1)},${revTop + revH} Z`}
              fill="url(#pv-an-area)"
            />
            <polyline points={line.join(" ")} fill="none" stroke="#fc4c02" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
          </>
        )}
        {/* Orders panel */}
        <text x={left} y={ordTop - 10} className="pv-an-chart__panel">Orders</text>
        {[0, 1].map((t) => (
          <g key={t}>
            <line x1={left} x2={width - right} y1={yOrd(ordMax * t)} y2={yOrd(ordMax * t)} className="pv-an-chart__grid" />
            <text x={left - 8} y={yOrd(ordMax * t) + 4} textAnchor="end" className="pv-an-chart__tick">
              {num(ordMax * t)}
            </text>
          </g>
        ))}
        {series.map((p, index) =>
          p.orders > 0 ? (
            <rect
              key={p.day}
              x={x(index) - barW / 2}
              y={yOrd(p.orders)}
              width={barW}
              height={Math.max(1, ordTop + ordH - yOrd(p.orders))}
              rx={Math.min(3, barW / 2)}
              className={`pv-an-chart__bar${active === index ? " is-on" : ""}`}
            />
          ) : null,
        )}
        {/* Days a section went live */}
        {[...byDay.entries()].map(([day, list]) => {
          const index = series.findIndex((p) => p.day === day);
          if (index < 0) return null;
          return (
            <g key={day} className="pv-an-chart__marker">
              <line x1={x(index)} x2={x(index)} y1={revTop} y2={ordTop + ordH} />
              <circle cx={x(index)} cy={revTop - 2} r={5} />
              <text x={x(index)} y={revTop + 1.5} textAnchor="middle">
                {list.length > 1 ? list.length : "★"}
              </text>
            </g>
          );
        })}
        {/* Day labels */}
        {series.map((p, index) => {
          const lastTick = Math.floor((n - 1) / tickEvery) * tickEvery;
          const show =
            index % tickEvery === 0 || (index === n - 1 && x(index) - x(lastTick) >= 64);
          return show ? (
            <text key={p.day} x={x(index)} y={height - 6} textAnchor="middle" className="pv-an-chart__tick">
              {dayLabel(p.day)}
            </text>
          ) : null;
        })}
        {/* Hover */}
        {point && active !== null && (
          <g className="pv-an-chart__focus" aria-hidden="true">
            <line x1={x(active)} x2={x(active)} y1={revTop} y2={ordTop + ordH} />
            <circle cx={x(active)} cy={yRev(point.revenue)} r={5} />
          </g>
        )}
        {/* Bigger hit area */}
        <rect x={left} y={0} width={inner} height={height} fill="transparent" />
      </svg>
      {point && active !== null && (
        <div
          className={`pv-an-tip${tipLeft > 65 ? " is-left" : ""}`}
          style={{ left: `${tipLeft}%` }}
          aria-hidden="true"
        >
          <b>{dayLabel(point.day, true)}</b>
          <span>
            <i className="is-rev" /> {money(point.revenue, currency)} revenue
          </span>
          <span>
            <i className="is-ord" /> {num(point.orders)} {point.orders === 1 ? "order" : "orders"}
          </span>
          <span className="pv-an-tip__muted">{num(point.views)} section views</span>
          {markerAt.has(point.day) &&
            (byDay.get(point.day) ?? []).map((marker) => (
              <span key={marker.code} className="pv-an-tip__live">
                ★ {marker.name} went live
              </span>
            ))}
        </div>
      )}
      {empty && (
        <p className="pv-an-chart__empty">
          No orders yet in this period. The line fills in as shoppers who saw your sections buy.
        </p>
      )}
      <table className="pv-an-sr">
        <caption>Daily revenue, orders and section views</caption>
        <thead>
          <tr>
            <th scope="col">Day</th>
            <th scope="col">Revenue</th>
            <th scope="col">Orders</th>
            <th scope="col">Section views</th>
            <th scope="col">Went live</th>
          </tr>
        </thead>
        <tbody>
          {series.map((p) => (
            <tr key={p.day}>
              <th scope="row">{dayLabel(p.day)}</th>
              <td>{money(p.revenue, currency, true)}</td>
              <td>{p.orders}</td>
              <td>{p.views}</td>
              <td>{(byDay.get(p.day) ?? []).map((marker) => marker.name).join(", ")}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ---------- Test trend: shown vs hidden, day by day ---------- */

export interface TestLine {
  code: string;
  name: string;
  test: TestResult;
}

/**
 * Running "bought %" of the shown and hidden groups since each test started
 * (days before the range are carried in, so the last point equals the table),
 * plus each day's orders per group. Running totals settle as data comes in;
 * daily rates would jump around and invite early calls.
 */
export function TestTrendChart({ days, tests, who = ["Shown", "Hidden"] }: {
  days: string[];
  tests: TestLine[];
  /** Names of the two groups (a bundle test compares two offers). */
  who?: [string, string];
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(720);
  const [active, setActive] = useState<number | null>(null);
  useEffect(() => {
    const element = wrap.current;
    if (!element || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(280, entry.contentRect.width)));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // Carried in from before the range, then day by day.
  const carry = { showV: 0, showO: 0, holdV: 0, holdO: 0 };
  const perDay = new Map<string, { showV: number; showO: number; holdV: number; holdO: number }>();
  for (const { test } of tests) {
    const inRange = { showV: 0, showO: 0, holdV: 0, holdO: 0 };
    for (const d of test.daily) {
      const p = perDay.get(d.day) ?? { showV: 0, showO: 0, holdV: 0, holdO: 0 };
      p.showV += d.showV;
      p.showO += d.showO;
      p.holdV += d.holdV;
      p.holdO += d.holdO;
      perDay.set(d.day, p);
      inRange.showV += d.showV;
      inRange.showO += d.showO;
      inRange.holdV += d.holdV;
      inRange.holdO += d.holdO;
    }
    carry.showV += Math.max(0, test.showVisitors - inRange.showV);
    carry.showO += Math.max(0, Math.round(test.showVisitors * test.showConversion) - inRange.showO);
    carry.holdV += Math.max(0, test.holdVisitors - inRange.holdV);
    carry.holdO += Math.max(0, Math.round(test.holdVisitors * test.holdConversion) - inRange.holdO);
  }
  const run = { ...carry };
  const series = days.map((day) => {
    const p = perDay.get(day) ?? { showV: 0, showO: 0, holdV: 0, holdO: 0 };
    run.showV += p.showV;
    run.showO += p.showO;
    run.holdV += p.holdV;
    run.holdO += p.holdO;
    return {
      day,
      ...p,
      show: run.showV > 0 ? run.showO / run.showV : null,
      hold: run.holdV > 0 ? run.holdO / run.holdV : null,
    };
  });
  const starts = new Map<string, string[]>();
  for (const { name, test } of tests) {
    const day = test.startedAt?.slice(0, 10);
    if (day && days.includes(day)) starts.set(day, [...(starts.get(day) ?? []), name]);
  }

  const left = 52;
  const right = 20;
  const top = 22;
  const rateH = 168;
  const gap = 30;
  const ordTop = top + rateH + gap;
  const ordH = 58;
  const height = ordTop + ordH + 24;
  const inner = width - left - right;
  const n = series.length;
  const x = (index: number) => left + (n > 1 ? (index / (n - 1)) * inner : inner / 2);
  const rates = series.flatMap((p) => [p.show ?? 0, p.hold ?? 0]);
  // A whole number of 2% steps (or 0.5% steps under 2%), so the ticks read cleanly.
  const step = Math.max(...rates) * 1.2 > 0.02 ? 0.02 : 0.005;
  const rateMax = Math.max(step, Math.ceil((Math.max(...rates) * 1.2) / step) * step);
  const yRate = (v: number) => top + rateH - (v / rateMax) * rateH;
  const ordMax = niceMax(Math.max(2, ...series.map((p) => p.showO + p.holdO)));
  const yOrd = (v: number) => ordTop + ordH - (v / ordMax) * ordH;
  const pathOf = (key: "show" | "hold") => {
    const pts = series.map((p, i) => (p[key] === null ? null : `${x(i).toFixed(1)},${yRate(p[key] as number).toFixed(1)}`));
    return pts.filter(Boolean).join(" ");
  };
  const showLine = pathOf("show");
  const holdLine = pathOf("hold");
  const firstShown = series.findIndex((p) => p.show !== null);
  const barW = Math.max(2, Math.min(14, (inner / Math.max(1, n)) * 0.6));
  const fit = Math.max(2, Math.floor(inner / 70));
  const tickEvery = [1, 2, 5, 7, 10, 15, 30].find((step) => Math.ceil(n / step) <= fit) ?? 30;
  const empty = firstShown < 0;
  const last = series[n - 1];
  const aria = empty
    ? "No test data in this period yet."
    : `Running bought rate, last ${n} days: ${who[0]} ${percent(last.show ?? 0, 1)}, ${who[1]} ${percent(last.hold ?? 0, 1)}.`;

  const pick = (event: PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const px = ((event.clientX - box.left) / box.width) * width;
    setActive(Math.min(n - 1, Math.max(0, Math.round(((px - left) / inner) * (n - 1)))));
  };
  const keys = (event: KeyboardEvent<SVGSVGElement>) => {
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
      event.preventDefault();
      const delta = event.key === "ArrowRight" ? 1 : -1;
      setActive((current) => Math.min(n - 1, Math.max(0, (current ?? (delta > 0 ? -1 : n)) + delta)));
    } else if (event.key === "Escape") setActive(null);
  };
  const point = active !== null ? series[active] : null;
  const tipLeft = active !== null ? (x(active) / width) * 100 : 0;

  return (
    <div className="pv-an-chart" ref={wrap}>
      <div className="pv-an-chart__legend" aria-hidden="true">
        <span>
          <i className="is-rev" /> {who[0]}: bought
        </span>
        <span>
          <i className="is-hold" /> {who[1]}: bought
        </span>
        <span>
          <i className="is-ord" /> Orders ({who.join(" + ")})
        </span>
        {starts.size > 0 && (
          <span>
            <i className="is-mark" /> Test started
          </span>
        )}
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        width="100%"
        height={height}
        role="img"
        aria-label={aria}
        tabIndex={0}
        className="pv-an-chart__svg"
        onPointerMove={pick}
        onPointerLeave={() => setActive(null)}
        onFocus={() => setActive((current) => current ?? n - 1)}
        onBlur={() => setActive(null)}
        onKeyDown={keys}
      >
        <defs>
          <linearGradient id="pv-an-tarea" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#fc4c02" stopOpacity="0.22" />
            <stop offset="1" stopColor="#fc4c02" stopOpacity="0.02" />
          </linearGradient>
        </defs>
        <text x={left} y={12} className="pv-an-chart__panel">Bought, running total</text>
        {[0, 0.5, 1].map((t) => (
          <g key={t}>
            <line x1={left} x2={width - right} y1={yRate(rateMax * t)} y2={yRate(rateMax * t)} className="pv-an-chart__grid" />
            <text x={left - 8} y={yRate(rateMax * t) + 4} textAnchor="end" className="pv-an-chart__tick">
              {percent(rateMax * t, 1)}
            </text>
          </g>
        ))}
        {!empty && (
          <>
            <path
              d={`M${x(firstShown)},${top + rateH} L${showLine.split(" ").join(" L")} L${x(n - 1)},${top + rateH} Z`}
              fill="url(#pv-an-tarea)"
            />
            <polyline points={holdLine} fill="none" stroke="#64748b" strokeWidth="2" strokeDasharray="5 4" strokeLinejoin="round" strokeLinecap="round" />
            <polyline points={showLine} fill="none" stroke="#fc4c02" strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" />
          </>
        )}
        <text x={left} y={ordTop - 10} className="pv-an-chart__panel">Orders</text>
        {[0, 1].map((t) => (
          <g key={t}>
            <line x1={left} x2={width - right} y1={yOrd(ordMax * t)} y2={yOrd(ordMax * t)} className="pv-an-chart__grid" />
            <text x={left - 8} y={yOrd(ordMax * t) + 4} textAnchor="end" className="pv-an-chart__tick">
              {num(ordMax * t)}
            </text>
          </g>
        ))}
        {series.map((p, index) =>
          p.showO + p.holdO > 0 ? (
            <g key={p.day} className={active === index ? "is-on" : undefined}>
              <rect
                x={x(index) - barW / 2}
                y={yOrd(p.showO + p.holdO)}
                width={barW}
                height={Math.max(1, ordTop + ordH - yOrd(p.showO + p.holdO))}
                rx={Math.min(3, barW / 2)}
                className="pv-an-chart__bar pv-an-chart__bar--hold"
              />
              {p.showO > 0 && (
                <rect
                  x={x(index) - barW / 2}
                  y={yOrd(p.showO)}
                  width={barW}
                  height={Math.max(1, ordTop + ordH - yOrd(p.showO))}
                  rx={Math.min(3, barW / 2)}
                  className={`pv-an-chart__bar${active === index ? " is-on" : ""}`}
                />
              )}
            </g>
          ) : null,
        )}
        {[...starts.entries()].map(([day, names]) => {
          const index = days.indexOf(day);
          return (
            <g key={day} className="pv-an-chart__marker">
              <line x1={x(index)} x2={x(index)} y1={top} y2={ordTop + ordH} />
              <circle cx={x(index)} cy={top - 2} r={5} />
              <text x={x(index)} y={top + 1.5} textAnchor="middle">
                {names.length > 1 ? names.length : "★"}
              </text>
            </g>
          );
        })}
        {series.map((p, index) => {
          const lastTick = Math.floor((n - 1) / tickEvery) * tickEvery;
          const show = index % tickEvery === 0 || (index === n - 1 && x(index) - x(lastTick) >= 64);
          return show ? (
            <text key={p.day} x={x(index)} y={height - 6} textAnchor="middle" className="pv-an-chart__tick">
              {dayLabel(p.day)}
            </text>
          ) : null;
        })}
        {point && active !== null && (
          <g className="pv-an-chart__focus" aria-hidden="true">
            <line x1={x(active)} x2={x(active)} y1={top} y2={ordTop + ordH} />
            {point.hold !== null && <circle cx={x(active)} cy={yRate(point.hold)} r={4} className="is-hold" />}
            {point.show !== null && <circle cx={x(active)} cy={yRate(point.show)} r={5} />}
          </g>
        )}
        <rect x={left} y={0} width={inner} height={height} fill="transparent" />
      </svg>
      {point && active !== null && (
        <div className={`pv-an-tip${tipLeft > 65 ? " is-left" : ""}`} style={{ left: `${tipLeft}%` }} aria-hidden="true">
          <b>{dayLabel(point.day, true)}</b>
          {point.show === null ? (
            <span className="pv-an-tip__muted">No test running yet</span>
          ) : (
            <>
              <span>
                <i className="is-rev" /> {who[0]}: {percent(point.show, 1)} bought so far
              </span>
              <span>
                <i className="is-hold" /> {who[1]}: {percent(point.hold ?? 0, 1)} bought so far
              </span>
              <span className="pv-an-tip__muted">
                That day: {num(point.showO)} + {num(point.holdO)} orders from {num(point.showV)} + {num(point.holdV)} visitors
              </span>
            </>
          )}
          {(starts.get(point.day) ?? []).map((name) => (
            <span key={name} className="pv-an-tip__live">
              ★ {name} test started
            </span>
          ))}
        </div>
      )}
      {empty && (
        <p className="pv-an-chart__empty">No test data in this period. The lines start once a test gets visitors.</p>
      )}
      <table className="pv-an-sr">
        <caption>Running bought rate per group, and orders per day</caption>
        <thead>
          <tr>
            <th scope="col">Day</th>
            <th scope="col">{who[0]} bought</th>
            <th scope="col">{who[1]} bought</th>
            <th scope="col">Orders, {who[0]}</th>
            <th scope="col">Orders, {who[1]}</th>
          </tr>
        </thead>
        <tbody>
          {series.map((p) => (
            <tr key={p.day}>
              <th scope="row">{dayLabel(p.day)}</th>
              <td>{p.show === null ? "" : percent(p.show, 1)}</td>
              <td>{p.hold === null ? "" : percent(p.hold, 1)}</td>
              <td>{p.showO}</td>
              <td>{p.holdO}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ---------- The holdout test ---------- */

export type Verdict = { tone: "win" | "wait" | "even" | "lose" | "off"; label: string; text: string };

const ordersIn = (test: TestResult) =>
  Math.round(test.showVisitors * test.showConversion + test.holdVisitors * test.holdConversion);

/** Never claims a result before the minimum sample, whatever the service says. */
export function statusOf(test: TestResult): TestResult["status"] {
  if (test.status === "off" || test.status === "too_early") return test.status;
  const enough =
    test.showVisitors >= MIN_VISITORS && test.holdVisitors >= MIN_VISITORS && ordersIn(test) >= MIN_ORDERS;
  return enough ? test.status : "too_early";
}

export function verdictOf(test: TestResult): Verdict {
  const lift = test.lift ?? 0;
  const sure = test.confidence ?? 0;
  switch (statusOf(test)) {
    case "winning":
      return {
        tone: "win",
        label: "Winning",
        text: `Shoppers who saw it bought ${percent(Math.abs(lift))} more often — ${percent(sure)} sure.`,
      };
    case "losing":
      return {
        tone: "lose",
        label: "Not helping",
        text: `Shoppers who saw it bought ${percent(Math.abs(lift))} less often — ${percent(1 - sure)} sure. Consider turning it off or trying another style.`,
      };
    case "no_difference":
      return {
        tone: "even",
        label: "No clear difference",
        text: "So far shoppers buy about as often with it as without it. Let it run longer or try another style.",
      };
    case "too_early": {
      const visitorsShort =
        Math.max(0, MIN_VISITORS - test.showVisitors) + Math.max(0, MIN_VISITORS - test.holdVisitors);
      const orders = ordersIn(test);
      const ordersShort = Math.max(0, MIN_ORDERS - orders);
      return {
        tone: "wait",
        label: "Too early",
        text:
          visitorsShort > 0
            ? `Needs about ${num(visitorsShort)} more visitors before we can tell.`
            : ordersShort > 0
              ? `Needs about ${ordersShort} more ${ordersShort === 1 ? "order" : "orders"} before we can tell.`
              : "Collecting a little more data before we can tell.",
      };
    }
    default:
      return {
        tone: "off",
        label: "Test off",
        text: "Turn the test on to find out whether this section really brings you more orders.",
      };
  }
}

/* ---------- Glossary tooltip ---------- */

/**
 * A small "i" that explains a metric in plain words (hover, focus or tap).
 * The bubble is portalled to <body> with fixed coordinates, so no card can clip
 * or cover it: above the "i" when there's room, else below, kept on screen.
 */
export function Tip({ text, label }: { text: string; label: string }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  const [place, setPlace] = useState<{ top: number; left: number; below: boolean; arrow: number } | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const bubble = useRef<HTMLSpanElement>(null);
  const shown = open || hover || focus;
  // useLayoutEffect only runs in the browser; the bubble is never server-rendered.
  const useBrowserLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;
  useBrowserLayoutEffect(() => {
    if (!shown) {
      setPlace(null);
      return;
    }
    const measure = () => {
      const anchor = button.current?.getBoundingClientRect();
      const box = bubble.current;
      if (!anchor || !box) return;
      const gap = 8;
      const edge = 8;
      const width = box.offsetWidth;
      const height = box.offsetHeight;
      const viewport = document.documentElement.clientWidth;
      const centre = anchor.left + anchor.width / 2;
      const below = anchor.top - gap - height < edge;
      const left = Math.min(Math.max(edge, centre - width / 2), Math.max(edge, viewport - width - edge));
      setPlace({ top: below ? anchor.bottom + gap : anchor.top - gap - height, left, below, arrow: centre - left });
    };
    measure();
    window.addEventListener("scroll", measure, true);
    window.addEventListener("resize", measure);
    return () => {
      window.removeEventListener("scroll", measure, true);
      window.removeEventListener("resize", measure);
    };
  }, [shown, text]);
  const close = () => {
    setOpen(false);
    setHover(false);
    setFocus(false);
  };
  return (
    <span className="pv-an-tipq" onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
      <button
        ref={button}
        type="button"
        aria-label={`What is “${label}”?`}
        aria-describedby={id}
        aria-expanded={shown}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          setOpen(!open);
        }}
        onFocus={(event) => setFocus(event.currentTarget.matches(":focus-visible"))}
        onBlur={close}
        onKeyDown={(event) => {
          if (event.key === "Escape") close();
        }}
      >
        i
      </button>
      <span id={id} className="pv-an-sr">
        {text}
      </span>
      {shown &&
        typeof document !== "undefined" &&
        createPortal(
          <span
            ref={bubble}
            role="tooltip"
            aria-hidden="true"
            className={`pv-an-tipbox${place?.below ? " is-below" : ""}${place ? " is-placed" : ""}`}
            style={{ top: place?.top ?? 0, left: place?.left ?? 0, "--pv-tip-arrow": `${place?.arrow ?? 0}px` } as CSSProperties}
          >
            {text}
          </span>,
          document.body,
        )}
    </span>
  );
}

/** Plain-words meaning of every metric (glossary + tooltips). */
export const GLOSSARY = {
  revenue: "Money from orders placed by shoppers who saw at least one of your ELX sections in the 7 days before buying.",
  orders: "Orders placed by shoppers who saw at least one ELX section in the 7 days before buying.",
  saw: "Shoppers who had the section on their screen. One shopper counts once per day.",
  used: "Share of those shoppers who clicked, tapped or opened something inside the section.",
  addToCarts: "Times a shopper added a product to the cart straight from the section.",
  conversion: "Out of 100 shoppers, how many placed an order. Higher is better.",
  aov: "Average order value: the average amount of one order.",
  rpv: "Revenue per visitor: money earned for every shopper, buyers and non-buyers together. It combines how many buy and how much they spend.",
  vsNot: "How often shoppers who saw it ordered compared with shoppers who saw no ELX section. 1.5× means 50% more often. Not proof of cause; an A/B test is.",
  share: "Part of all your store's revenue that came from orders where the shopper saw an ELX section.",
} as const;

/* ---------- Saw it vs didn't ---------- */

const ratio = (a: number, b: number) => (b > 0 ? a / b : null);

export interface StoreCompare {
  ready: boolean;
  seenConv: number | null;
  unseenConv: number | null;
  seenAov: number | null;
  unseenAov: number | null;
  seenRpv: number | null;
  unseenRpv: number | null;
  /** How many times as often shoppers who saw a section ordered. */
  times: number | null;
  revenueShare: number | null;
}

/** Needs visitor counts on both sides (the pixel counts them since Dec 2026). */
export function compareStore(store: StoreTotals): StoreCompare {
  const unseenVisitors = store.visitors - store.seenVisitors;
  const unseenOrders = Math.max(0, store.orders - store.seenOrders);
  const unseenRevenue = Math.max(0, store.revenue - store.seenRevenue);
  const ready = store.seenVisitors >= 20 && unseenVisitors >= 20;
  const seenConv = ready ? ratio(store.seenOrders, store.seenVisitors) : null;
  const unseenConv = ready ? ratio(unseenOrders, unseenVisitors) : null;
  return {
    ready,
    seenConv,
    unseenConv,
    seenAov: ratio(store.seenRevenue, store.seenOrders),
    unseenAov: ratio(unseenRevenue, unseenOrders),
    seenRpv: ready ? ratio(store.seenRevenue, store.seenVisitors) : null,
    unseenRpv: ready ? ratio(unseenRevenue, unseenVisitors) : null,
    times: seenConv !== null && unseenConv ? seenConv / unseenConv : null,
    revenueShare: ratio(store.seenRevenue, store.revenue),
  };
}

export const timesLabel = (value: number) => `${value >= 10 ? Math.round(value) : value.toFixed(1)}×`;

/* ---------- Per-section numbers and health ---------- */

export interface SectionMetrics {
  viewers: number;
  used: number | null;
  conversion: number | null;
  rpv: number | null;
  aov: number | null;
  /** vs shoppers who saw no ELX section. */
  times: number | null;
}

export function metricsOf(widget: WidgetStats, unseenConv: number | null): SectionMetrics {
  const t = widget.totals;
  const conversion = t.views ? t.orders / t.views : null;
  return {
    viewers: t.views,
    used: t.views && t.interactions ? Math.min(1, t.interactions / t.views) : null,
    conversion,
    rpv: t.views ? t.revenue / t.views : null,
    aov: t.orders ? t.revenue / t.orders : null,
    times: conversion !== null && unseenConv && t.views >= MIN_JUDGE ? conversion / unseenConv : null,
  };
}

/** Fewer shoppers than this: too new to judge. */
const MIN_JUDGE = 100;

export type Health = { tone: "win" | "good" | "wait" | "warn" | "off"; label: string; tip: string; icon: string };

export function healthOf(widget: WidgetStats, m: SectionMetrics, isTop: boolean): Health {
  if (m.viewers === 0)
    return {
      tone: "off",
      label: "Not seen yet",
      tip: "No shopper has seen it in this period. Check that it's on your theme with the right section ID.",
      icon: "eye",
    };
  if (m.viewers < MIN_JUDGE)
    return {
      tone: "wait",
      label: "Too new to judge",
      tip: `Needs about ${num(MIN_JUDGE - m.viewers)} more shoppers to see it before the numbers mean much.`,
      icon: "clock",
    };
  if (isTop && widget.totals.revenue > 0)
    return { tone: "win", label: "Top earner", tip: "More revenue than any other section in this period.", icon: "trophy" };
  if (m.used !== null && m.used < 0.02 && m.viewers >= 300)
    return {
      tone: "warn",
      label: "Seen a lot, rarely used",
      tip: "Many shoppers see it but few click. Try a bolder style, clearer text or a higher spot on the page.",
      icon: "eye",
    };
  if (m.times !== null && m.times >= 1.3)
    return {
      tone: "good",
      label: "Strong buyers",
      tip: `Shoppers who see it order ${timesLabel(m.times)} as often as shoppers who see no ELX section.`,
      icon: "trend",
    };
  if (m.times !== null && m.times < 0.9)
    return {
      tone: "warn",
      label: "Below store average",
      tip: "Shoppers who see it order less often than others. Try another page or style, or run an A/B test to be sure.",
      icon: "flask",
    };
  return { tone: "off", label: "Steady", tip: "Doing its job. Nothing stands out yet, good or bad.", icon: "check-circle" };
}

/* ---------- Insights ---------- */

export interface Insight {
  tone: "win" | "good" | "warn" | "info";
  icon: string;
  title: string;
  text: string;
  href?: string;
  cta?: string;
}

export function insightsOf(
  widgets: WidgetStats[],
  compare: StoreCompare,
  totals: { revenue: number },
  previousRevenue: number,
  currency: string,
  days: number,
): Insight[] {
  const out: Insight[] = [];
  if (compare.times !== null && compare.times >= 1.05)
    out.push({
      tone: "win",
      icon: "trend",
      title: `${timesLabel(compare.times)} as likely to buy`,
      text: `Shoppers who saw an ELX section ordered ${timesLabel(compare.times)} as often as shoppers who didn't.`,
    });
  if (compare.seenAov && compare.unseenAov && compare.seenAov > compare.unseenAov * 1.03)
    out.push({
      tone: "good",
      icon: "cart",
      title: `Bigger orders: +${money(compare.seenAov - compare.unseenAov, currency)}`,
      text: `Orders with ELX sections average ${money(compare.seenAov, currency)}, vs ${money(compare.unseenAov, currency)} without.`,
    });
  const ranked = [...widgets].sort((a, b) => b.totals.revenue - a.totals.revenue);
  const top = ranked[0];
  if (top && top.totals.revenue > 0)
    out.push({
      tone: "good",
      icon: "trophy",
      title: `${top.name} earns the most`,
      text: `${money(top.totals.revenue, currency)} from ${num(top.totals.orders)} ${top.totals.orders === 1 ? "order" : "orders"} in the last ${days} days.`,
      href: `/app/analytics/${top.id}`,
      cta: "See details",
    });
  const quiet = widgets.find((w) => {
    const m = metricsOf(w, compare.unseenConv);
    return m.used !== null && m.used < 0.02 && m.viewers >= 300;
  });
  if (quiet)
    out.push({
      tone: "warn",
      icon: "eye",
      title: `${quiet.name} is seen but rarely used`,
      text: "A bolder style or a higher spot on the page usually helps.",
      href: `/app/widgets/${quiet.id}`,
      cta: "Edit section",
    });
  const delta = change(totals.revenue, previousRevenue);
  if (out.length < 4 && delta !== null && Math.abs(delta) >= 0.05)
    out.push({
      tone: delta > 0 ? "good" : "info",
      icon: delta > 0 ? "trend" : "clock",
      title: delta > 0 ? `Revenue up ${percent(delta)}` : `Revenue down ${percent(-delta)}`,
      text:
        delta > 0
          ? `Orders with ELX sections brought more than in the ${days} days before.`
          : `Lower than the ${days} days before. Sales move with seasons and promotions; keep an eye on it.`,
    });
  const untested = widgets.find((w) => w.test.status === "off" && w.totals.views >= 500);
  if (out.length < 4 && untested)
    out.push({
      tone: "info",
      icon: "flask",
      title: `Prove ${untested.name} works`,
      text: "It has enough shoppers for an A/B test, the only way to know the section itself made the difference.",
      href: `/app/ab-tests?focus=${untested.id}`,
      cta: "Start a test",
    });
  return out.slice(0, 4);
}
