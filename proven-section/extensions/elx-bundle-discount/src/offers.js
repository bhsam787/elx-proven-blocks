/**
 * Section offers (FnConfig.o, see packages/bundle-core/src/types.ts FnOffer):
 * store sections whose saving this discount applies, after the bundles.
 *  - gift:   100% off ONE unit of a `_gift` line of the gift product while the
 *            other lines (pre-discount, gift lines left out, like the section's
 *            own progress bar) reach the goal × presentment rate. A gift line
 *            tagged with another section's code (`_elx_s`) is left alone.
 *  - second: only in carts whose attribute `_elx_s` lists the section's code
 *            (the section sets it when it runs on the storefront, so a section
 *            that isn't on the theme discounts nothing). Per line, quantity ≥ 2.
 * A line gets at most one candidate: lines bundles already target (`taken`)
 * and lines an earlier offer took are skipped. Plain loops (QuickJS).
 */
import { minor } from "./shared";

const money = (cents) => (Math.max(0, cents) / 100).toFixed(2);
const tail = (gid) => {
  const s = String(gid || "");
  const i = s.lastIndexOf("/");
  return i >= 0 ? s.slice(i + 1) : s;
};

/** CartLinesDiscountsGenerateRun candidates for the section offers. */
export function offerCandidates(input, taken) {
  const raw = input && input.discount && input.discount.metafield && input.discount.metafield.jsonValue;
  const offers = raw && Array.isArray(raw.o) ? raw.o : null;
  if (!offers || !offers.length) return [];
  const lines = (input.cart && input.cart.lines) || [];
  if (!lines.length) return [];
  const rate = Number(input.presentmentCurrencyRate) || 1;

  const seen = {};
  const attr = input.cart.s && input.cart.s.value;
  if (attr) {
    const codes = String(attr).split(",");
    for (let i = 0; i < codes.length; i++) if (codes[i]) seen[codes[i].trim()] = true;
  }

  // Per line: product id, unit price, gift flag (computed once).
  const info = [];
  let others = 0;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    const m = l.merchandise;
    const product = m && m.__typename === "ProductVariant" && m.product ? tail(m.product.id) : "";
    const price = minor(l.cost.amountPerQuantity.amount);
    const gift = Boolean(l.gf && l.gf.value);
    if (!gift) others += price * l.quantity;
    info.push({ id: l.id, product, price, gift, code: (l.s && l.s.value) || "", quantity: l.quantity });
  }

  const used = {};
  const candidates = [];
  for (let k = 0; k < offers.length; k++) {
    const o = offers[k];
    if (!o || !o.c) continue;
    if (o.k === "gift") {
      if (!o.p || others <= 0 || others < Math.round((Number(o.t) || 0) * rate)) continue;
      for (let i = 0; i < info.length; i++) {
        const line = info[i];
        if (!line.gift || line.product !== String(o.p) || taken[line.id] || used[line.id]) continue;
        if (line.code && line.code !== o.c) continue;
        if (!(line.price > 0)) continue;
        used[line.id] = true;
        candidates.push({ message: o.m, targets: [{ cartLine: { id: line.id, quantity: 1 } }], value: { percentage: { value: 100 } } });
        break;
      }
      continue;
    }
    if (o.k !== "second" || !seen[o.c]) continue;
    const value = Number(o.v) || 0;
    if (value <= 0) continue;
    let scope = null;
    for (let i = 0; i < info.length; i++) {
      const line = info[i];
      if (line.quantity < 2 || line.gift || !line.product || !(line.price > 0) || taken[line.id] || used[line.id]) continue;
      if (o.p) {
        if (!scope) {
          scope = {};
          for (let j = 0; j < o.p.length; j++) scope[o.p[j]] = true;
        }
        if (!scope[line.product]) continue;
      }
      const pairs = Math.floor(line.quantity / 2);
      let candidate = null;
      if (o.ty === "s") {
        candidate = { quantity: pairs, value: { percentage: { value: Math.min(value, 100) } } };
      } else if (o.ty === "b") {
        candidate = { quantity: line.quantity, value: { percentage: { value: Math.min(value, 90) } } };
      } else if (o.ty === "a") {
        const off = Math.min(Math.round(value * rate) * pairs, pairs * 2 * line.price);
        if (off > 0) candidate = { quantity: pairs * 2, value: { fixedAmount: { amount: money(off), appliesToEachItem: false } } };
      }
      if (!candidate) continue;
      used[line.id] = true;
      candidates.push({ message: o.m, targets: [{ cartLine: { id: line.id, quantity: candidate.quantity } }], value: candidate.value });
    }
  }
  return candidates;
}
