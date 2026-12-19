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

/** Saving of `deal` on `subtotal`: money (minor units) and whole percent. */
export function saving(deal: Deal | undefined, subtotal: number): { amount: number; percent: number } {
  const amount = subtotal - applyDeal(deal, subtotal);
  return { amount, percent: subtotal > 0 ? Math.round((amount / subtotal) * 100) : 0 };
}

export function toFnDeal(deal: Deal | undefined): { t: FnDeal["t"]; v: number } {
  if (!deal) return { t: "n", v: 0 };
  return { t: deal.type === "percent" ? "p" : deal.type === "amount" ? "a" : deal.type === "price" ? "x" : "n", v: Number(deal.value) || 0 };
}

export function fromFnDeal(deal: FnDeal): Deal {
  return { type: deal.t === "p" ? "percent" : deal.t === "a" ? "amount" : deal.t === "x" ? "price" : "none", value: deal.v };
}
