/**
 * Fixed prices typed into drawer texts ("Free shipping from 150 €") that aren't in the store's
 * currency: shoppers read euros while the cart counts dollars. The editor offers `{goal}` instead.
 */
import { applyTranslations, collectTexts } from "./translations";
import type { CartDesign } from "./types";

const SIGNS: Record<string, string[]> = {
  "€": ["EUR"],
  "£": ["GBP", "EGP", "LBP", "SYP"],
  "¥": ["JPY", "CNY"],
  "₹": ["INR"],
  "৳": ["BDT"],
  "zł": ["PLN"],
  $: ["USD", "CAD", "AUD", "NZD", "SGD", "HKD", "TWD", "MXN", "ARS", "CLP", "COP", "BRL"],
};
const CODES = "USD|EUR|GBP|CAD|AUD|NZD|CHF|JPY|CNY|INR|BDT|PLN|SEK|NOK|DKK|CZK";
const SIGN = "[€£¥₹৳$]|zł";
const NUMBER = "\\d+(?:[.,\\u00a0' ]\\d+)*";
const MONEY = new RegExp(`(?:(${SIGN}|\\b(?:${CODES})\\b)\\s?${NUMBER})|(?:${NUMBER}\\s?(${SIGN}|(?:${CODES})\\b))`, "g");

/** Amounts in `text` that are in another currency than the store's. */
export function foreignMoney(text: string, currency: string): string[] {
  const out: string[] = [];
  for (const match of text.matchAll(MONEY)) {
    const mark = match[1] || match[2];
    const own = SIGNS[mark] ? SIGNS[mark].includes(currency) : mark === currency;
    if (!own) out.push(match[0].trim());
  }
  return out;
}

export interface ForeignText {
  key: string;
  label: string;
  value: string;
  amounts: string[];
  /** Language of a translated text; none = the main texts. */
  locale?: string;
}

/** Every drawer text (translations too) with a price in another currency. */
export function foreignTexts(design: CartDesign, currency: string): ForeignText[] {
  if (!currency) return [];
  const out: ForeignText[] = [];
  const labels = new Map<string, string>();
  for (const { key, label, value } of collectTexts(design, { ui: false })) {
    labels.set(key, label);
    const amounts = foreignMoney(value, currency);
    if (amounts.length) out.push({ key, label, value, amounts });
  }
  for (const [locale, map] of Object.entries(design.translations ?? {}))
    for (const [key, value] of Object.entries(map ?? {})) {
      const amounts = labels.has(key) && typeof value === "string" ? foreignMoney(value, currency) : [];
      if (amounts.length) out.push({ key, label: labels.get(key)!, value, amounts, locale });
    }
  return out;
}

/** The free-shipping goal the {goal} token prints: only with a visible rewards bar that has one. */
export const hasGoal = (design: CartDesign) =>
  [...design.body, ...design.footer].some((block) => block.type === "rewards" && !block.hidden && block.goals.some((goal) => goal.reward === "shipping"));

/** Replaces those amounts with {goal}: the store's own free-shipping goal, in the shopper's currency. */
export function withGoalToken(design: CartDesign, currency: string): CartDesign {
  const texts = foreignTexts(design, currency);
  const swap = (text: ForeignText) => text.amounts.reduce((value, amount) => value.replace(amount, "{goal}"), text.value);
  const main = Object.fromEntries(texts.filter((text) => !text.locale).map((text) => [text.key, swap(text)]));
  const translations = { ...design.translations };
  for (const text of texts) if (text.locale) translations[text.locale] = { ...translations[text.locale], [text.key]: swap(text) };
  return { ...applyTranslations(design, main), ...(design.translations ? { translations } : {}) };
}
