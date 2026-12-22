import type { Deal, FnDeal } from "./types";

/** Price of a bundle whose items cost `subtotal` (minor units) with `deal`. Never below 0 or above subtotal. */
export function applyDeal(deal: Deal | undefined, subtotal: number): number {
  if (!deal || deal.type === "none" || subtotal <= 0) return Math.max(0, subtotal);
  const value = Number(deal.value) || 0;
  let price = subtotal;
  if (deal.type === "percent") price = Math.round(subtotal * (1 - Math.min(100, Math.max(0, value)) / 100));
  else if (deal.type === "amount") price = subtotal - Math.round(value);
  else if (deal.type === "price") price = Math.round(value);
  return Math.min(subtotal, Math.max(0, price));
}

/**
 * Money a percent deal takes off, the way checkout does it: Shopify rounds the discount of every
 * cart line down to the cent, then adds the lines up. `lines` = the subtotal of each cart line.
 */
export function percentOff(percent: number, lines: number[]): number {
  const rate = Math.min(100, Math.max(0, Number(percent) || 0));
  // The tiny nudge keeps float noise (28.999999) from losing a cent.
  return lines.reduce((sum, line) => sum + Math.floor((Math.max(0, line) * rate) / 100 + 1e-6), 0);
}

/** Saving of `deal` on `subtotal`: money (minor units) and whole percent. */
export function saving(deal: Deal | undefined, subtotal: number): { amount: number; percent: number } {
  const amount = subtotal - applyDeal(deal, subtotal);
  return { amount, percent: savingPercent(deal, amount, subtotal) };
}

/** The percent to show for a saving: the deal's own percent (7.5 stays 7.5), else rounded down. Never more than the shopper saves. */
export function savingPercent(deal: Deal | undefined, amount: number, subtotal: number): number {
  if (!(amount > 0) || !(subtotal > 0)) return 0;
  if (deal?.type === "percent") return Math.min(100, Math.round((Number(deal.value) || 0) * 100) / 100);
  return Math.floor((amount / subtotal) * 100 + 1e-6);
}

export function toFnDeal(deal: Deal | undefined): { t: FnDeal["t"]; v: number } {
  if (!deal) return { t: "n", v: 0 };
  return { t: deal.type === "percent" ? "p" : deal.type === "amount" ? "a" : deal.type === "price" ? "x" : "n", v: Number(deal.value) || 0 };
}

export function fromFnDeal(deal: FnDeal): Deal {
  return { type: deal.t === "p" ? "percent" : deal.t === "a" ? "amount" : deal.t === "x" ? "price" : "none", value: deal.v };
}
