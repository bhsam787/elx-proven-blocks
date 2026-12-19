/**
 * "Test a cart": build a cart and see the exact discount the bundle gives
 * (the same `evaluate()` the checkout Function runs), plus what won't combine.
 */
import { useEffect, useState } from "react";
import type { Bundle, EvalDiscount, EvalLine } from "../../packages/bundle-core/src/types";
import { ATTR_BUNDLE, ATTR_GROUP } from "../../packages/bundle-core/src/types";
import { PolarisField, PolarisSelect, PolarisSwitch } from "../widgets/SettingsForm";
import { useCatalog } from "./fields";
import { newId, referencedIds, type CatalogProduct } from "./lib";

interface SimLine {
  id: string;
  productId: string;
  variantId: string;
  quantity: number;
  via: boolean;
}

export type SimResult = { ok: true; discounts: EvalDiscount[] } | { ok: false; error: string };

function startLines(bundle: Bundle, products: CatalogProduct[]): SimLine[] {
  const first = products.find((product) => bundle.target.productIds.includes(product.id)) ?? products[0];
  if (!first) return [];
  const preselected = [...(bundle.tiers ?? []), ...(bundle.box?.tiers ?? [])].find((tier) => tier.preselect);
  if (bundle.kind === "set" && bundle.items?.length)
    return bundle.items
      .filter((item) => !item.optional)
      .map((item) => {
        const product = products.find((one) => one.id === item.productId);
        return { id: newId("l"), productId: item.productId, variantId: product?.variants[0]?.id ?? "", quantity: item.qty, via: true };
      });
  const quantity = bundle.kind === "bxgy" ? (bundle.bxgy?.buy.qty ?? 1) + (bundle.bxgy?.get.qty ?? 1) : (preselected?.qty ?? 2);
  return [{ id: newId("l"), productId: first.id, variantId: first.variants[0]?.id ?? "", quantity, via: true }];
}

export function CartSimulator({ bundle, code, live, result, running, onRun }: {
  bundle: Bundle;
  code: string;
  live: boolean;
  result: SimResult | null;
  running: boolean;
  onRun: (lines: EvalLine[]) => void;
}) {
  const catalog = useCatalog();
  const refs = new Set(referencedIds(bundle));
  const products = Object.values(catalog.byId).sort((a, b) => Number(refs.has(b.id)) - Number(refs.has(a.id)));
  const [lines, setLines] = useState<SimLine[]>(() => startLines(bundle, products));
  const product = (id: string) => catalog.byId[id];
  const priceOf = (line: SimLine) => {
    const item = product(line.productId);
    return item?.variants.find((variant) => variant.id === line.variantId)?.price ?? item?.price ?? 0;
  };
  const evalLines = (): EvalLine[] =>
    lines.map((line) => ({
      id: line.id,
      productId: line.productId,
      variantId: line.variantId,
      quantity: line.quantity,
      unitPrice: priceOf(line),
      attrs: line.via ? { [ATTR_BUNDLE]: code, ...(bundle.kind === "set" || bundle.kind === "box" ? { [ATTR_GROUP]: "sim-1" } : {}) } : {},
    }));
  // Run once on open with the starting cart.
  useEffect(() => {
    if (lines.length) onRun(evalLines());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const set = (id: string, patch: Partial<SimLine>) => setLines((current) => current.map((line) => (line.id === id ? { ...line, ...patch } : line)));
  const subtotal = lines.reduce((sum, line) => sum + priceOf(line) * line.quantity, 0);

  // Money off per line.
  const off = new Map<string, number>();
  if (result?.ok)
    for (const discount of result.discounts) {
      const units = discount.targets.reduce((sum, target) => sum + target.quantity, 0) || 1;
      for (const target of discount.targets) {
        const line = lines.find((one) => one.id === target.lineId);
        if (!line) continue;
        const amount =
          "percent" in discount.value
            ? (priceOf(line) * target.quantity * discount.value.percent) / 100
            : (discount.value.amount * target.quantity) / units;
        off.set(line.id, (off.get(line.id) ?? 0) + amount);
      }
    }
  const totalOff = [...off.values()].reduce((sum, value) => sum + value, 0);
  const freeShipping = result?.ok && result.discounts.some((discount) => discount.freeShipping);

  const warnings: string[] = [];
  if (!live) warnings.push("This bundle isn't live yet: this is what the cart will get once it's published and active.");
  if (bundle.rules.onlyViaWidget && lines.some((line) => !line.via)) warnings.push("“Only through the bundle” is on: items not added with the bundle pay full price.");
  if (!bundle.rules.combinesWith.product) warnings.push("If another product discount also fits these items, Shopify gives the shopper the better one, not both.");
  if (!bundle.rules.combinesWith.order) warnings.push("Order discount codes (e.g. 10% off everything) won't stack with this bundle.");
  const now = new Date().toISOString();
  if (bundle.rules.startsAt && bundle.rules.startsAt > now) warnings.push("The schedule hasn't started: at checkout today, no bundle price applies.");
  if (bundle.rules.endsAt && bundle.rules.endsAt < now) warnings.push("The schedule has ended: no bundle price applies.");
  if (bundle.target.mode === "products" && !bundle.target.productIds.length) warnings.push("No products are picked in Rules & placement yet.");

  return (
    <s-stack gap="base">
      <s-paragraph color="subdued">Build a cart and see the exact discount: the same pricing your checkout uses. Nothing is added to a real cart.</s-paragraph>
      {lines.map((line) => {
        const item = product(line.productId);
        return (
          <div key={line.id} className="pvb-simline">
            <PolarisSelect
              label="Product"
              value={line.productId}
              options={products.map((one) => ({ value: one.id, label: `${refs.has(one.id) ? "★ " : ""}${one.title}` }))}
              onValue={(productId) => set(line.id, { productId, variantId: product(productId)?.variants[0]?.id ?? "" })}
            />
            {item && item.variants.length > 1 ? (
              <PolarisSelect label="Variant" value={line.variantId} options={item.variants.map((variant) => ({ value: variant.id, label: variant.title }))} onValue={(variantId) => set(line.id, { variantId })} />
            ) : (
              <span />
            )}
            <PolarisField kind="number" label="Qty" value={String(line.quantity)} min={1} max={99} onValue={(raw) => set(line.id, { quantity: Math.max(1, Math.min(99, Math.round(Number(raw) || 1))) })} />
            <PolarisSwitch label="Added with the bundle" checked={line.via} onValue={(via) => set(line.id, { via })} />
            <s-button variant="tertiary" icon="delete" accessibilityLabel="Remove line" onClick={() => setLines((current) => current.filter((one) => one.id !== line.id))} />
          </div>
        );
      })}
      <s-stack direction="inline" gap="small-200">
        <s-button
          icon="plus"
          disabled={!products.length || undefined}
          onClick={() => setLines((current) => [...current, { id: newId("l"), productId: products[0].id, variantId: products[0].variants[0]?.id ?? "", quantity: 1, via: true }])}
        >
          Add line
        </s-button>
        <s-button variant="primary" icon="cart" loading={running || undefined} disabled={!lines.length || undefined} onClick={() => onRun(evalLines())}>
          Check price
        </s-button>
      </s-stack>

      {result && !result.ok && <s-banner tone="critical">{result.error}</s-banner>}
      {result?.ok && (
        <s-box padding="base" borderWidth="base" borderRadius="base" background="subdued">
          <s-stack gap="small-200">
            {lines.map((line) => (
              <div key={line.id} className="pvb-simrow">
                <s-text>
                  {line.quantity} × {product(line.productId)?.title ?? "Product"}
                </s-text>
                <s-text>
                  {off.get(line.id) ? (
                    <>
                      <span className="pvb-strike">{catalog.format(priceOf(line) * line.quantity)}</span> {catalog.format(Math.round(priceOf(line) * line.quantity - (off.get(line.id) ?? 0)))}
                    </>
                  ) : (
                    catalog.format(priceOf(line) * line.quantity)
                  )}
                </s-text>
              </div>
            ))}
            <div className="pvb-simrow is-total">
              <s-text type="strong">{totalOff > 0 ? `Bundle discount: −${catalog.format(Math.round(totalOff))}` : "No bundle discount for this cart"}</s-text>
              <s-text type="strong">{catalog.format(Math.round(subtotal - totalOff))}</s-text>
            </div>
            {result.discounts.map((discount, index) => (
              <s-text key={index} color="subdued">
                At checkout: “{discount.message}”
              </s-text>
            ))}
            {freeShipping && <s-badge tone="success">Free shipping unlocked</s-badge>}
          </s-stack>
        </s-box>
      )}
      {warnings.length > 0 && (
        <s-banner tone="warning" heading="Good to know">
          <ul className="pvb-proof">
            {warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </s-banner>
      )}
    </s-stack>
  );
}
