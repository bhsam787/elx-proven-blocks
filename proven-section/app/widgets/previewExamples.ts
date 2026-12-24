/**
 * Sections that hide themselves on the store until something real exists (a sale price,
 * a discount code). Their previews show an example instead of a blank box, and the editor
 * says so. The storefront is unchanged: it still shows nothing until the real thing exists.
 */

/** Hidden unless the product's compare-at price is above its price. */
export const EXAMPLE_SALE = new Set(["savings-price"]);

/** Settings that, left blank, hide the section: the preview uses these example values. */
export const EXAMPLE_VALUES: Record<string, Record<string, string>> = {
  "promo-code-box": { code: "WELCOME10" },
};

const blank = (value: unknown) => !String(value ?? "").trim();

/** The settings the preview renders: blank "must have" values replaced by examples. */
export function withExampleValues(type: string, settings: Record<string, unknown> | undefined) {
  const examples = EXAMPLE_VALUES[type];
  if (!examples || !settings) return settings;
  const next = { ...settings };
  for (const [key, value] of Object.entries(examples)) if (blank(next[key])) next[key] = value;
  return next;
}

/** The editor's note when its preview shows an example, else null. */
export function exampleNote(type: string, settings: Record<string, unknown>, productOnSale: boolean): string | null {
  if (EXAMPLE_SALE.has(type) && !productOnSale)
    return "Your preview product isn't on sale, so this shows an example saving. On your store it only shows on products with a compare-at price.";
  if (type === "promo-code-box" && blank(settings.code))
    return `No code yet, so the preview shows an example (${EXAMPLE_VALUES["promo-code-box"].code}). On your store the box stays hidden until you add an active discount code.`;
  return null;
}
