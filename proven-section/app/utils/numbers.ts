/** Numbers in the words of the admin pages (always US English, like the rest of the app). */

/** Making a formatter is slow and charts format hundreds of numbers, so each one is made once. */
const formatters = new Map<string, Intl.NumberFormat>();

export function money(value: number, currency: string, exact = false) {
  const key = `${currency}|${exact}`;
  try {
    let formatter = formatters.get(key);
    if (!formatter) {
      const digits = exact ? 2 : 0;
      formatter = new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: digits, minimumFractionDigits: digits });
      formatters.set(key, formatter);
    }
    return formatter.format(value);
  } catch {
    return `${num(value)} ${currency}`;
  }
}

const whole = new Intl.NumberFormat("en-US");
export const num = (value: number) => whole.format(Math.round(value));

export const percent = (value: number, digits = 0) => `${(value * 100).toFixed(digits)}%`;

const shortDay = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const longDay = new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
/** "Dec 4" (or "Fri, Dec 4") for a UTC day like "2026-12-04". */
export const dayLabel = (day: string, long = false) => (long ? longDay : shortDay).format(new Date(`${day.slice(0, 10)}T12:00:00Z`));

/** Change vs the previous period, or null when there's nothing to compare. */
export function change(now: number, before: number) {
  if (!before) return null;
  return now / before - 1;
}
