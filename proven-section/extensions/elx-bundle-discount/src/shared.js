/**
 * ELX Bundles discount Function: input → EvalLine[] → evaluate() (the same
 * engine the storefront widget and the admin simulator use).
 */
import { evaluate } from "../../../packages/bundle-core/src/evaluate";

const tail = (gid) => {
  const s = String(gid || "");
  const i = s.lastIndexOf("/");
  return i >= 0 ? s.slice(i + 1) : s;
};

/** Cart amounts are decimals in the presentment currency; the engine works in minor units (×100). */
const minor = (amount) => Math.round(Number(amount) * 100);

export function hasClass(input, name) {
  const list = (input && input.discount && input.discount.discountClasses) || [];
  for (let i = 0; i < list.length; i++) if (list[i] === name) return true;
  return false;
}

/** The discounts this cart gets (EvalDiscount[]); [] when anything is missing. */
export function bundleDiscounts(input) {
  const raw = input && input.discount && input.discount.metafield && input.discount.metafield.jsonValue;
  if (!raw || !Array.isArray(raw.b) || !raw.b.length) return [];
  const config = raw;
  // Products any bundle prices: other lines are skipped before any work
  // (JS in Functions costs ~1,000 instructions per loop step).
  const want = {};
  let anyProduct = false;
  for (let k = 0; k < config.b.length; k++) {
    const b = config.b[k];
    if (!b) continue;
    if (b.a) anyProduct = true;
    const p = b.p || [];
    for (let j = 0; j < p.length; j++) want[p[j]] = true;
    const gp = (b.x && b.x.gp) || [];
    for (let j = 0; j < gp.length; j++) want[gp[j]] = true;
  }
  const lines = [];
  const cartLines = (input.cart && input.cart.lines) || [];
  for (let i = 0; i < cartLines.length; i++) {
    const l = cartLines[i];
    const m = l.merchandise;
    if (!m || m.__typename !== "ProductVariant" || !m.product) continue;
    const productId = tail(m.product.id);
    const code = l.b && l.b.value;
    if (!anyProduct && !code && !want[productId]) continue;
    const attrs = {};
    if (code) attrs._elx_b = code;
    if (l.v && l.v.value) attrs._elx_v = l.v.value;
    if (l.g && l.g.value) attrs._elx_g = l.g.value;
    if (l.gift && l.gift.value) attrs._elx_gift = l.gift.value;
    lines.push({
      id: l.id,
      productId,
      variantId: tail(m.id),
      quantity: l.quantity,
      unitPrice: minor(l.cost.amountPerQuantity.amount),
      attrs,
    });
  }
  if (!lines.length) return [];
  // Functions get the shop's local date, not a clock: bundle dates are
  // checked at noon of that day (start / end can be off by hours, not days).
  const date = input.shop && input.shop.localTime && input.shop.localTime.date;
  const now = date ? new Date(date + "T12:00:00Z") : new Date();
  const rate = Number(input.presentmentCurrencyRate) || 1;
  return evaluate(config, lines, now, rate);
}

export { minor };
