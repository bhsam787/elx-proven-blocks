/**
 * Pure maths for the on-store A/B holdout test (no server imports, so it can
 * be unit-tested on its own). See docs/ANALYTICS.md.
 */

/** "Too early to tell" until both groups have this many visitors… */
export const MIN_VISITORS_PER_GROUP = 100;
/** …and the two groups together have this many orders. */
export const MIN_ORDERS_TOTAL = 10;

/** How sure we must be before a test counts as won or lost (sections and bundles). */
export const SURE_ENOUGH = 0.95;

/** "97%": rounded down, so 94.9% never reads as 95%, and never "100% sure". */
export const sureLabel = (sure: number) => (sure > 0.99 ? "over 99%" : `${Math.floor(sure * 100 + 1e-9)}%`);
/** How sure we are of the direction we see, from P(show beats hidden). */
export const sureOf = (confidence: number | null) => (confidence === null ? 0 : Math.max(confidence, 1 - confidence));

export type TestStatus = "off" | "too_early" | "winning" | "losing" | "no_difference";

export interface TestInput {
  on: boolean;
  showVisitors: number;
  showOrders: number;
  holdVisitors: number;
  holdOrders: number;
}

export interface TestVerdict {
  status: TestStatus;
  showConversion: number;
  holdConversion: number;
  /** Relative lift of "show" over "holdout" (0.12 = +12%); null without a baseline. */
  lift: number | null;
  /** Probability that showing the section beats hiding it, 0..1. */
  confidence: number | null;
}

/** Standard normal CDF (Abramowitz–Stegun 7.1.26 via erf, error < 1.5e-7). */
export function normalCdf(z: number): number {
  const sign = z < 0 ? -1 : 1;
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const y =
    1 -
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t *
      Math.exp(-x * x);
  return 0.5 * (1 + sign * y);
}

const rate = (orders: number, visitors: number) =>
  visitors > 0 ? Math.min(1, Math.max(0, orders) / visitors) : 0;

/**
 * Two-proportion z-test, one-sided: confidence = P(show converts better).
 * Pooled standard error; equal rates (or no orders at all) give 0.5.
 */
function probabilityShowBeatsHoldout(
  showOrders: number,
  showVisitors: number,
  holdOrders: number,
  holdVisitors: number,
): number | null {
  if (showVisitors <= 0 || holdVisitors <= 0) return null;
  const p1 = rate(showOrders, showVisitors);
  const p2 = rate(holdOrders, holdVisitors);
  const pooled = Math.min(
    1,
    (Math.min(showOrders, showVisitors) + Math.min(holdOrders, holdVisitors)) /
      (showVisitors + holdVisitors),
  );
  const se = Math.sqrt(pooled * (1 - pooled) * (1 / showVisitors + 1 / holdVisitors));
  if (!(se > 0)) return 0.5;
  return normalCdf((p1 - p2) / se);
}

export function testVerdict(input: TestInput): TestVerdict {
  const showConversion = rate(input.showOrders, input.showVisitors);
  const holdConversion = rate(input.holdOrders, input.holdVisitors);
  const lift = holdConversion > 0 ? showConversion / holdConversion - 1 : null;
  const confidence = probabilityShowBeatsHoldout(
    input.showOrders,
    input.showVisitors,
    input.holdOrders,
    input.holdVisitors,
  );
  const enough =
    input.showVisitors >= MIN_VISITORS_PER_GROUP &&
    input.holdVisitors >= MIN_VISITORS_PER_GROUP &&
    input.showOrders + input.holdOrders >= MIN_ORDERS_TOTAL;

  let status: TestStatus;
  if (!input.on) status = "off";
  else if (!enough || confidence === null) status = "too_early";
  else if (confidence >= SURE_ENOUGH && showConversion > holdConversion) status = "winning";
  else if (1 - confidence >= SURE_ENOUGH) status = "losing";
  else status = "no_difference";

  return { status, showConversion, holdConversion, lift, confidence };
}
