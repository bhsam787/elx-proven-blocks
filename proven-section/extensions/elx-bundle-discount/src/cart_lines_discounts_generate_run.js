import { bundleDiscounts, hasClass, minor, money } from "./shared";
import { offerCandidates } from "./offers";

/**
 * Product discounts. The engine gives each unit at most one bundle; a line
 * split between two bundles (rare) gets one fixed-amount candidate for both,
 * so two candidates never target the same line. Section offers (free gift,
 * second item) come after the bundles, on lines no bundle took. Plain loops:
 * QuickJS is slow at callbacks.
 */
export function cartLinesDiscountsGenerateRun(input) {
  if (!hasClass(input, "PRODUCT")) return { operations: [] };
  const discounts = bundleDiscounts(input);

  const price = {};
  const lines = input.cart.lines;
  for (let i = 0; i < lines.length; i++) price[lines[i].id] = minor(lines[i].cost.amountPerQuantity.amount);
  const uses = {};
  for (let d = 0; d < discounts.length; d++) {
    const targets = discounts[d].targets;
    for (let t = 0; t < targets.length; t++) uses[targets[t].lineId] = (uses[targets[t].lineId] || 0) + 1;
  }

  const candidates = [];
  /** lineId → { saving, best, message, quantity } for lines shared by several bundles. */
  const shared = {};
  const sharedIds = [];
  for (let d = 0; d < discounts.length; d++) {
    const disc = discounts[d];
    const targets = disc.targets;
    if (!targets.length) continue;
    const percent = "percent" in disc.value ? disc.value.percent : -1;
    let subtotal = 0;
    for (let t = 0; t < targets.length; t++) subtotal += targets[t].quantity * (price[targets[t].lineId] || 0);
    const own = [];
    // A fixed amount is spread by Shopify: only the parts of shared lines are worked out here, so no cent is lost.
    let ownSaving = percent < 0 ? disc.value.amount : 0;
    for (let t = 0; t < targets.length; t++) {
      const target = targets[t];
      if (uses[target.lineId] === 1) {
        own.push({ cartLine: { id: target.lineId, quantity: target.quantity } });
        continue;
      }
      const sub = target.quantity * (price[target.lineId] || 0);
      // Percent: rounded down, like Shopify does for a line of its own.
      const saving =
        percent >= 0 ? Math.floor((sub * percent) / 100 + 1e-6) : subtotal > 0 ? Math.round((disc.value.amount * sub) / subtotal) : 0;
      ownSaving -= saving;
      let e = shared[target.lineId];
      if (!e) {
        e = shared[target.lineId] = { saving: 0, best: -1, message: disc.message, quantity: 0 };
        sharedIds.push(target.lineId);
      }
      e.saving += saving;
      e.quantity += target.quantity;
      if (saving > e.best) {
        e.best = saving;
        e.message = disc.message;
      }
    }
    if (!own.length) continue;
    if (percent > 0) {
      candidates.push({ message: disc.message, targets: own, value: { percentage: { value: percent } } });
    } else if (percent < 0 && ownSaving > 0) {
      candidates.push({
        message: disc.message,
        targets: own,
        value: { fixedAmount: { amount: money(ownSaving), appliesToEachItem: false } },
      });
    }
  }
  for (let s = 0; s < sharedIds.length; s++) {
    const id = sharedIds[s];
    const e = shared[id];
    if (e.saving <= 0) continue;
    candidates.push({
      message: e.message,
      targets: [{ cartLine: { id, quantity: e.quantity } }],
      value: { fixedAmount: { amount: money(e.saving), appliesToEachItem: false } },
    });
  }
  const taken = {};
  for (let c = 0; c < candidates.length; c++) {
    const targets = candidates[c].targets;
    for (let t = 0; t < targets.length; t++) taken[targets[t].cartLine.id] = true;
  }
  const offers = offerCandidates(input, taken);
  for (let c = 0; c < offers.length; c++) candidates.push(offers[c]);
  if (!candidates.length) return { operations: [] };
  return { operations: [{ productDiscountsAdd: { candidates, selectionStrategy: "ALL" } }] };
}
