/**
 * Money in the shop's format ("{{amount_with_comma_separator}} €"). Amounts
 * are minor units of the presentment currency. Merchant thresholds are in
 * the shop currency: `toPresentment` converts them with Shopify.currency.rate.
 */
export const DEFAULT_MONEY_FORMAT = "${{amount}}";

function group(value: number, decimals: number, thousands: string, decimal: string): string {
  const fixed = (value / 100).toFixed(decimals);
  const [whole, fraction] = fixed.split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, thousands);
  return fraction ? `${grouped}${decimal}${fraction}` : grouped;
}

/** Formats minor units with a Shopify money format (HTML in it is dropped). */
export function formatMoney(cents: number, format: string = DEFAULT_MONEY_FORMAT): string {
  const amount = Math.round(Number(cents) || 0);
  const negative = amount < 0;
  const value = Math.abs(amount);
  const clean = String(format || DEFAULT_MONEY_FORMAT).replace(/<[^>]*>/g, "");
  const out = clean.replace(/\{\{\s*(\w+)\s*\}\}/, (_, token: string) => {
    switch (token) {
      case "amount_no_decimals":
        return group(value, 0, ",", ".");
      case "amount_with_comma_separator":
        return group(value, 2, ".", ",");
      case "amount_no_decimals_with_comma_separator":
        return group(value, 0, ".", ",");
      case "amount_with_apostrophe_separator":
        return group(value, 2, "'", ".");
      case "amount_no_decimals_with_space_separator":
        return group(value, 0, " ", ",");
      case "amount_with_space_separator":
        return group(value, 2, " ", ",");
      case "amount_with_period_and_space_separator":
        return group(value, 2, " ", ".");
      default:
        return group(value, 2, ",", ".");
    }
  });
  return (negative ? "-" : "") + out.replace(/&nbsp;/g, " ").replace(/&amp;/g, "&");
}

/** Shop-currency minor units → presentment minor units. */
export function toPresentment(amount: number, rate: number): number {
  return Math.round((Number(amount) || 0) * (rate > 0 ? rate : 1));
}
