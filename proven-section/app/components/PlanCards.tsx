import { useState, type ReactNode } from "react";
import { FREE_SECTIONS, LIMITS, PLAN_NAME, PLAN_ORDER, PRICE, TRIAL_DAYS, type PlanId } from "../plans";

/** Six short lines each, so the cards stay level; the bold part is what differs between plans. */
const features = (total: number): Record<PlanId, { intro: string; lines: [bold: string, rest: string][] }> => ({
  free: {
    intro: "Includes",
    lines: [
      [`${FREE_SECTIONS} live sections`, `, from all ${total}`],
      [`${LIMITS.free.analyticsDays} days`, " of analytics"],
      ["", "Every layout and design option"],
      ["", "Custom data and translations"],
      ["", "Swap 1 section every 30 days"],
      ["", "Email support"],
    ],
  },
  growth: {
    intro: "Everything in Free, plus",
    lines: [
      [`All ${total} sections`, " live"],
      [`${LIMITS.growth.analyticsDays} days`, " of analytics"],
      [`${LIMITS.growth.liveBundles} live bundle`, ""],
      ["", "Cart drawer"],
      ["", `${LIMITS.growth.sectionTests} section A/B test at a time`],
      ["", "Priority email support"],
    ],
  },
  pro: {
    intro: "Everything in Growth, plus",
    lines: [
      [`${LIMITS.pro.liveBundles} live bundles`, ""],
      [`${LIMITS.pro.analyticsDays} days`, " of analytics, by device"],
      ["Unlimited", " section A/B tests"],
      ["", "Bundle A/B tests"],
      ["", "Gift and second-item discounts"],
      ["", "Priority support, help with setup"],
    ],
  },
});

const Check = () => (
  <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
    <path d="M3.5 8.4l3 3 6-6.6" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/**
 * What each plan includes, side by side. The monthly / yearly switch only changes the prices shown
 * here: the plan and the period are chosen on Shopify's plan page.
 */
export function PlanCards({
  current,
  total,
  yearly: startYearly = false,
  currentNote,
  startsNext = null,
  action,
}: {
  current: PlanId | null;
  /** Sections in the whole library. */
  total: number;
  yearly?: boolean;
  /** Under the current plan's price, e.g. "Trial until January 9". */
  currentNote?: string;
  startsNext?: PlanId | null;
  action?: (id: PlanId) => ReactNode;
}) {
  const [yearly, setYearly] = useState(startYearly);
  const paid = current === "growth" || current === "pro";
  const list = features(total);
  return (
    <div className="pm-plans">
      <div className="pm-plans__head">
        <h2>What each plan includes</h2>
        <div className="pm-period" role="group" aria-label="Show prices per month or per year">
          <button type="button" aria-pressed={!yearly} onClick={() => setYearly(false)}>
            Monthly
          </button>
          <button type="button" aria-pressed={yearly} onClick={() => setYearly(true)}>
            Yearly <span>2 months free</span>
          </button>
        </div>
      </div>
      <div className="pm-plans__grid">
        {PLAN_ORDER.map((id) => {
          const mine = id === current;
          const pick = id === "growth" && !paid && !startsNext;
          const { month, year } = PRICE[id];
          const { intro, lines } = list[id];
          const flag = mine ? "Current plan" : id === startsNext ? "Starts next" : pick ? "Recommended" : null;
          return (
            <article key={id} className={`pm-plan${mine ? " is-mine" : ""}`} aria-label={`${PLAN_NAME[id]} plan`}>
              <div className="pm-plan__name">
                <h3>{PLAN_NAME[id]}</h3>
                {flag && <span>{flag}</span>}
              </div>
              <p className="pm-plan__price">
                <b>${yearly ? year : month}</b> {id === "free" ? "forever" : yearly ? "/ year" : "/ 30 days"}
              </p>
              <p className="pm-plan__sub">
                {mine && currentNote
                  ? currentNote
                  : id === "free"
                    ? "No charge, no end date"
                    : `${yearly ? `Save $${month * 12 - year}${paid ? " a year" : ""}` : `or $${year} a year`}${paid ? "" : ` · ${TRIAL_DAYS} days free for new stores`}`}
              </p>
              {action?.(id)}
              <p className="pm-plan__intro">{intro}</p>
              <ul>
                {lines.map(([bold, rest]) => (
                  <li key={bold + rest}>
                    <Check />
                    <span>
                      {bold && <b>{bold}</b>}
                      {rest}
                    </span>
                  </li>
                ))}
              </ul>
            </article>
          );
        })}
      </div>
    </div>
  );
}
