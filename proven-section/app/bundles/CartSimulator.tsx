/**
 * "Check what shoppers pay": pick a shopping situation (or build a cart) and see the
 * exact price at checkout, worked out by the same `evaluate()` the checkout Function
 * runs. Nothing touches a real cart. Every change re-checks by itself.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import type { Bundle, EvalDiscount, EvalLine } from "../../packages/bundle-core/src/types";
import { ATTR_BUNDLE, ATTR_GROUP } from "../../packages/bundle-core/src/types";
import { percentOff } from "../../packages/bundle-core/src/deal";
import { PolarisField, PolarisSelect, Segmented } from "../widgets/polaris";
import { useCatalog } from "./fields";
import { newId, referencedIds, type CatalogProduct } from "./lib";

interface SimLine {
  id: string;
  productId: string;
  variantId: string;
  quantity: number;
  /** Added with the bundle (widget) or elsewhere (quick add, cart page). */
  via: boolean;
}

export type SimResult = { ok: true; discounts: EvalDiscount[] } | { ok: false; error: string };

interface Scenario {
  id: string;
  label: string;
  lines: Omit<SimLine, "id">[];
}

const line = (product: CatalogProduct | undefined, quantity: number, via = true): Omit<SimLine, "id"> | null =>
  product ? { productId: product.id, variantId: product.variants.find((variant) => variant.available)?.id ?? product.variants[0]?.id ?? "", quantity, via } : null;

/** Ready-made shopping situations for this bundle, in plain words. */
function scenariosFor(bundle: Bundle, inTarget: string[], products: CatalogProduct[], byId: Record<string, CatalogProduct>): Scenario[] {
  const page = products.find((product) => inTarget.includes(product.id)) ?? products[0];
  const out: Scenario[] = [];
  const add = (id: string, label: string, lines: (Omit<SimLine, "id"> | null)[]) => {
    const clean = lines.filter(Boolean) as Omit<SimLine, "id">[];
    if (clean.length) out.push({ id, label, lines: clean });
  };
  switch (bundle.kind) {
    case "tiers": {
      const tiers = [...(bundle.tiers ?? [])].sort((a, b) => a.qty - b.qty);
      for (const tier of tiers) add(`t${tier.qty}`, `Picks the ${tier.title || `${tier.qty}-pack`}`, [line(page, tier.qty)]);
      const best = tiers.find((tier) => tier.deal.type !== "none") ?? tiers[tiers.length - 1];
      if (best) add("elsewhere", `Adds ${best.qty} with quick add (not the bundle)`, [line(page, best.qty, false)]);
      break;
    }
    case "bxgy": {
      const rule = bundle.bxgy;
      if (!rule) break;
      const get = rule.get.productIds.length ? byId[rule.get.productIds[0]] : page;
      add("short", `Buys ${rule.buy.qty} only`, [line(page, rule.buy.qty)]);
      add("one", `Buys ${rule.buy.qty}, gets ${rule.get.qty}`, get === page ? [line(page, rule.buy.qty + rule.get.qty)] : [line(page, rule.buy.qty), line(get, rule.get.qty)]);
      add(
        "two",
        `Buys ${rule.buy.qty * 2}, gets ${rule.get.qty * 2}`,
        get === page ? [line(page, (rule.buy.qty + rule.get.qty) * 2)] : [line(page, rule.buy.qty * 2), line(get, rule.get.qty * 2)],
      );
      break;
    }
    case "set": {
      const items = (bundle.items ?? []).filter((item) => !item.optional);
      add("all", "Buys the whole set", items.map((item) => line(byId[item.productId], item.qty)));
      if (items.length > 1) add("part", "Buys only one item of it", [line(byId[items[0].productId], items[0].qty)]);
      break;
    }
    case "box": {
      const pool = [...new Set((bundle.box?.steps ?? []).flatMap((step) => step.productIds))].map((id) => byId[id]).filter(Boolean);
      const fill = (count: number) => {
        const lines: (Omit<SimLine, "id"> | null)[] = [];
        for (let i = 0; i < count; i++) {
          const product = pool[i % Math.max(1, pool.length)] ?? page;
          const same = lines.find((one) => one?.productId === product?.id);
          if (same) same.quantity += 1;
          else lines.push(line(product, 1));
        }
        return lines;
      };
      const sizes = [...(bundle.box?.tiers ?? [])].sort((a, b) => a.qty - b.qty);
      if (sizes[0] && sizes[0].qty > 1) add("short", `A box of ${sizes[0].qty - 1} (one too few)`, fill(sizes[0].qty - 1));
      for (const size of sizes) add(`b${size.qty}`, `A box of ${size.qty}`, fill(size.qty));
      break;
    }
  }
  return out;
}

export function CartSimulator({ bundle, inTarget = bundle.target.productIds, code, live, result, running, onRun }: {
  bundle: Bundle;
  /** The products of its collections, when it targets collections. */
  inTarget?: string[];
  code: string;
  live: boolean;
  result: SimResult | null;
  running: boolean;
  onRun: (lines: EvalLine[]) => void;
}) {
  const catalog = useCatalog();
  const refs = new Set(referencedIds(bundle));
  const products = Object.values(catalog.byId).sort((a, b) => Number(refs.has(b.id)) - Number(refs.has(a.id)));
  const scenarios = useMemo(() => scenariosFor(bundle, inTarget, products, catalog.byId), [bundle, inTarget, products, catalog.byId]);
  // Start with the situation the bundle is made for (the preselected pack, or the first full deal).
  const start = scenarios.find((scenario) => /^(one|all|t\d|b\d)/.test(scenario.id) && scenario.id !== "t1") ?? scenarios[0];
  const [picked, setPicked] = useState<string | null>(start?.id ?? null);
  const [lines, setLines] = useState<SimLine[]>(() => (start?.lines ?? []).map((one) => ({ ...one, id: newId("l") })));
  const product = (id: string) => catalog.byId[id];
  const priceOf = (one: SimLine) => {
    const item = product(one.productId);
    return item?.variants.find((variant) => variant.id === one.variantId)?.price ?? item?.price ?? 0;
  };

  // Every change re-checks by itself (no "Check price" button to find).
  const first = useRef(true);
  useEffect(() => {
    const evalLines: EvalLine[] = lines.map((one) => ({
      id: one.id,
      productId: one.productId,
      variantId: one.variantId,
      quantity: one.quantity,
      unitPrice: priceOf(one),
      attrs: one.via ? { [ATTR_BUNDLE]: code, ...(bundle.kind === "set" || bundle.kind === "box" ? { [ATTR_GROUP]: "sim-1" } : {}) } : {},
    }));
    if (!evalLines.length) return;
    const timer = window.setTimeout(() => onRun(evalLines), first.current ? 0 : 250);
    first.current = false;
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lines]);

  const choose = (scenario: Scenario) => {
    setPicked(scenario.id);
    setLines(scenario.lines.map((one) => ({ ...one, id: newId("l") })));
  };
  const edit = (id: string, patch: Partial<SimLine>) => {
    setPicked(null);
    setLines((current) => current.map((one) => (one.id === id ? { ...one, ...patch } : one)));
  };

  const subtotal = lines.reduce((sum, one) => sum + priceOf(one) * one.quantity, 0);
  const off = new Map<string, number>();
  if (result?.ok)
    for (const discount of result.discounts) {
      const units = discount.targets.reduce((sum, target) => sum + target.quantity, 0) || 1;
      for (const target of discount.targets) {
        const one = lines.find((other) => other.id === target.lineId);
        if (!one) continue;
        const amount = "percent" in discount.value ? percentOff(discount.value.percent, [priceOf(one) * target.quantity]) : (discount.value.amount * target.quantity) / units;
        off.set(one.id, (off.get(one.id) ?? 0) + amount);
      }
    }
  const totalOff = Math.round([...off.values()].reduce((sum, value) => sum + value, 0));
  const freeShipping = result?.ok && result.discounts.some((discount) => discount.freeShipping);
  const names = [...new Set(result?.ok ? result.discounts.map((discount) => discount.message) : [])];
  const saves = totalOff > 0 || freeShipping;

  // Why there's no bundle price, in words.
  const why = (): string => {
    if (bundle.rules.onlyViaWidget && lines.length && lines.every((one) => !one.via)) return "“Only through the bundle” is on (Rules tab), and these items weren't added with the bundle.";
    if (bundle.target.mode === "products" && bundle.kind !== "set" && bundle.kind !== "box") {
      if (!bundle.target.productIds.length) return "The bundle has no products yet: pick them on the Offer tab.";
      if (lines.every((one) => !bundle.target.productIds.includes(one.productId))) return "These products aren't part of this bundle.";
    }
    if (bundle.kind === "tiers") {
      const units = lines.reduce((sum, one) => sum + one.quantity, 0);
      const first = [...(bundle.tiers ?? [])].sort((a, b) => a.qty - b.qty).find((tier) => tier.deal.type !== "none" || tier.gift || tier.freeShipping);
      if (first && units < first.qty) return `The first price break is at ${first.qty} items.`;
    }
    if (bundle.kind === "box" && !(bundle.box?.steps ?? []).some((step) => step.productIds.length)) return "The box has no products yet: add them to its steps on the Offer tab.";
    if (bundle.kind === "set" && !(bundle.items ?? []).length) return "The set has no products yet: add them on the Offer tab.";
    if (bundle.kind === "box") {
      const smallest = Math.min(...(bundle.box?.tiers ?? []).map((tier) => tier.qty));
      const units = lines.reduce((sum, one) => sum + one.quantity, 0);
      if (units < smallest) return `The smallest box is ${smallest} items.`;
    }
    if (bundle.kind === "bxgy" && bundle.bxgy) return `They need ${bundle.bxgy.buy.qty + bundle.bxgy.get.qty} items in the cart (buy ${bundle.bxgy.buy.qty} + get ${bundle.bxgy.get.qty}).`;
    if (bundle.kind === "set") return "Every product of the set has to be in the cart.";
    return "These items don't match the bundle's products.";
  };

  const notes: string[] = [];
  if (!live) notes.push("This bundle isn't live yet: the real checkout gives this price once it's published and active.");
  if (!bundle.rules.combinesWith.product) notes.push("If another product discount also fits, Shopify gives the shopper the better one, not both.");
  if (!bundle.rules.combinesWith.order) notes.push("Order discount codes (e.g. 10% off everything) won't stack with this bundle.");
  const now = new Date().toISOString();
  if (bundle.rules.startsAt && bundle.rules.startsAt > now) notes.push("The schedule hasn't started: today the checkout gives no bundle price.");
  if (bundle.rules.endsAt && bundle.rules.endsAt < now) notes.push("The schedule has ended: the checkout gives no bundle price.");

  return (
    <div className="pvb-sim">
      <ol className="pvb-sim__how">
        <li>
          <span>1</span>Pick what a shopper does
        </li>
        <li>
          <span>2</span>Change the cart if you like
        </li>
        <li>
          <span>3</span>See what they pay at checkout
        </li>
      </ol>

      <div className="pvb-sim__cols">
        <div className="pvb-sim__left">
          <s-text type="strong">What does the shopper do?</s-text>
          <div className="pvb-sim__chips" role="radiogroup" aria-label="Shopping situation">
            {scenarios.map((scenario) => (
              <button key={scenario.id} type="button" role="radio" aria-checked={picked === scenario.id} className="pvb-sim__chip" onClick={() => choose(scenario)}>
                {scenario.label}
              </button>
            ))}
          </div>

          <div className="pvb-sim__cart">
            <s-stack direction="inline" alignItems="center" justifyContent="space-between">
              <s-text type="strong">Their cart</s-text>
              <s-button
                variant="tertiary"
                icon="plus"
                disabled={!products.length || undefined}
                onClick={() => {
                  setPicked(null);
                  setLines((current) => [...current, { id: newId("l"), ...line(products[0], 1)! }]);
                }}
              >
                Add a product
              </s-button>
            </s-stack>
            {lines.map((one) => {
              const item = product(one.productId);
              return (
                <div key={one.id} className="pvb-sim__line">
                  {item?.image ? <img src={item.image} alt="" width={40} height={40} /> : <span className="pvb-sim__ph" />}
                  <div className="pvb-sim__fields">
                    <PolarisSelect
                      label="Product"
                      hideLabel
                      value={one.productId}
                      options={products.map((other) => ({ value: other.id, label: other.title }))}
                      onValue={(productId) => edit(one.id, { productId, variantId: product(productId)?.variants[0]?.id ?? "" })}
                    />
                    <div className="pvb-sim__row">
                      {item && item.variants.length > 1 && (
                        <PolarisSelect
                          label="Variant"
                          hideLabel
                          value={one.variantId}
                          options={item.variants.map((variant) => ({ value: variant.id, label: variant.title }))}
                          onValue={(variantId) => edit(one.id, { variantId })}
                        />
                      )}
                      <PolarisField
                        kind="number"
                        label="Quantity"
                        hideLabel
                        value={String(one.quantity)}
                        min={1}
                        max={99}
                        onValue={(raw) => edit(one.id, { quantity: Math.max(1, Math.min(99, Math.round(Number(raw) || 1))) })}
                      />
                    </div>
                    <Segmented
                      label="How it was added"
                      value={one.via ? "bundle" : "elsewhere"}
                      onValue={(value) => edit(one.id, { via: value === "bundle" })}
                      options={[
                        { value: "bundle", label: "With the bundle" },
                        { value: "elsewhere", label: "Elsewhere (quick add, cart)" },
                      ]}
                    />
                  </div>
                  <s-button variant="tertiary" icon="delete" accessibilityLabel="Remove from the cart" onClick={() => {
                      setPicked(null);
                      setLines((current) => current.filter((other) => other.id !== one.id));
                    }} />
                </div>
              );
            })}
            {!lines.length && <s-text color="subdued">The cart is empty. Pick a situation above or add a product.</s-text>}
          </div>
        </div>

        <div className={`pvb-sim__receipt${running ? " is-busy" : ""}`} aria-live="polite">
          <div className="pvb-sim__rhead">
            <s-icon type="receipt" />
            <s-text type="strong">At checkout</s-text>
            {running && <s-spinner size="base" accessibilityLabel="Checking" />}
          </div>
          {result && !result.ok ? (
            <s-banner tone="critical">{result.error}</s-banner>
          ) : (
            <>
              {lines.map((one) => {
                const full = priceOf(one) * one.quantity;
                const cut = off.get(one.id) ?? 0;
                return (
                  <div key={one.id} className="pvb-sim__rline">
                    <span>
                      {one.quantity} × {product(one.productId)?.title ?? "Product"}
                    </span>
                    <span>
                      {cut > 0 && <s className="pvb-sim__was">{catalog.format(full)}</s>} {catalog.format(Math.round(full - cut))}
                    </span>
                  </div>
                );
              })}
              <div className="pvb-sim__rline is-sub">
                <span>Subtotal</span>
                <span>{catalog.format(subtotal)}</span>
              </div>
              {totalOff > 0 && (
                <div className="pvb-sim__rline is-off">
                  <span>{names.join(" + ") || "Bundle discount"}</span>
                  <span>−{catalog.format(totalOff)}</span>
                </div>
              )}
              {freeShipping && (
                <div className="pvb-sim__rline is-off">
                  <span>Shipping</span>
                  <span>Free</span>
                </div>
              )}
              <div className="pvb-sim__rline is-total">
                <span>Total</span>
                <span>{catalog.format(subtotal - totalOff)}</span>
              </div>
              {result?.ok && (
                <div className={`pvb-sim__verdict${saves ? " is-yes" : ""}`}>
                  <s-icon type={saves ? "check-circle" : "info"} />
                  <span>
                    {saves
                      ? `This shopper saves ${totalOff > 0 ? catalog.format(totalOff) : ""}${totalOff > 0 && freeShipping ? " and " : ""}${freeShipping ? "shipping" : ""}. The cart and checkout show it as “${names[0] ?? "Bundle discount"}”.`
                      : `No bundle price for this cart. ${why()}`}
                  </span>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {notes.length > 0 && (
        <s-banner tone="info" heading="Good to know">
          <ul className="pvb-proof">
            {notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </s-banner>
      )}
    </div>
  );
}
