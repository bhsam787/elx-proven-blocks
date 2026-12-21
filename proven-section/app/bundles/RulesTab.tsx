/** Rules & placement: which products, discount rules, schedule, and the product page block. */
import type { Bundle, BundleRules, BundleTarget } from "../../packages/bundle-core/src/types";
import { useFieldValue } from "../components/useFieldValue";
import { PolarisField, PolarisSwitch, Segmented } from "../widgets/SettingsForm";
import { bundleMessage } from "../../packages/bundle-core/src/compile";
import { ProductList, ProofNote } from "./fields";
import { pickCollections } from "./lib";
import type { Change } from "./OfferTab";

function DateField({ label, value, onValue, details }: { label: string; value: string; onValue: (value: string) => void; details?: string }) {
  const ref = useFieldValue<HTMLElement & { value: string }>("change", value, onValue);
  return <s-date-field ref={ref as never} label={label} details={details} />;
}

/** "2026-12-24T00:00:00.000Z" → "2026-12-24" (the shop's day the merchant picked). */
const dayOf = (iso: string | undefined) => (iso ? iso.slice(0, 10) : "");

export function RulesTab({ bundle, change, collections, onCollections, blockUrl, onCheck }: {
  /** Opens "Check what shoppers pay". */
  onCheck: () => void;
  bundle: Bundle;
  change: Change;
  collections: Record<string, string>;
  onCollections: (found: { id: string; title: string }[]) => void;
  blockUrl: string;
}) {
  const target = bundle.target;
  const rules = bundle.rules;
  const setTarget = (patch: Partial<BundleTarget>, key: string) => change({ ...bundle, target: { ...target, ...patch } }, `target:${key}`);
  const setRules = (patch: Partial<BundleRules>, key: string) => change({ ...bundle, rules: { ...rules, ...patch } }, `rules:${key}`);
  const pick = async () => {
    try {
      const picked = await pickCollections(target.collectionIds);
      if (!picked) return;
      onCollections(picked);
      setTarget({ collectionIds: picked.map((collection) => collection.id) }, "collections");
    } catch {
      shopify.toast.show("The collection picker couldn't open. Try again.", { isError: true });
    }
  };
  const fixedSet = bundle.kind === "set" || bundle.kind === "box";
  const invalidDates = rules.startsAt && rules.endsAt && rules.endsAt < rules.startsAt;

  return (
    <>
      <s-section heading={fixedSet ? "Show on" : "Products"} subheading={fixedSet ? "The product pages where this bundle shows." : "The products this offer applies to; the block shows it on their pages."}>
        <s-stack gap="base">
          <Segmented
            label="Which products"
            value={target.mode}
            onValue={(mode) => setTarget({ mode: mode as BundleTarget["mode"] }, "mode")}
            options={[
              { value: "products", label: "Products" },
              { value: "collections", label: "Collections" },
              { value: "all", label: "All products" },
            ]}
          />
          {target.mode === "products" && (
            <ProductList label="Products" ids={target.productIds} onChange={(productIds) => setTarget({ productIds }, "products")} empty="Pick at least one product." />
          )}
          {target.mode === "collections" && (
            <s-stack gap="small-200">
              <s-stack direction="inline" gap="small-200" alignItems="center" justifyContent="space-between">
                <s-text type="strong">Collections</s-text>
                <s-button icon="collection" onClick={() => void pick()}>
                  {target.collectionIds.length ? "Change" : "Pick collections"}
                </s-button>
              </s-stack>
              {target.collectionIds.length ? (
                <ul className="pvc-picks">
                  {target.collectionIds.map((id) => (
                    <li key={id}>
                      <span className="pvc-picks__ph" />
                      <s-text>{collections[id] ?? `Collection ${id}`}</s-text>
                      <s-button
                        variant="tertiary"
                        icon="x"
                        accessibilityLabel="Remove collection"
                        onClick={() => setTarget({ collectionIds: target.collectionIds.filter((other) => other !== id) }, "collections")}
                      />
                    </li>
                  ))}
                </ul>
              ) : (
                <s-text color="subdued">Pick at least one collection.</s-text>
              )}
              <s-text color="subdued">Products are read from the collections when you publish: publish again after adding products to them.</s-text>
            </s-stack>
          )}
          {target.mode === "all" && <s-paragraph color="subdued">Every product page with the block shows this bundle (unless another bundle targets that product directly).</s-paragraph>}
        </s-stack>
      </s-section>

      <s-section heading="Discount rules">
        <s-stack gap="base">
          <PolarisField
            label="Discount name in the cart and at checkout"
            value={rules.discountName ?? ""}
            maxLength={60}
            placeholder={bundleMessage({ ...bundle, rules: { ...rules, discountName: undefined } })}
            details="What shoppers read next to the saving, e.g. “Bundle & save” or “2nd pair 20% off”. Blank = the name shown here in grey."
            onValue={(discountName) => setRules({ discountName: discountName || undefined }, "name")}
          />
          <PolarisSwitch
            label="Only through the bundle"
            checked={rules.onlyViaWidget}
            details={
              rules.onlyViaWidget
                ? "Only items added with the bundle get the price. Adding 3 from elsewhere (quick add, cart page) pays full price."
                : "Any qualifying items in the cart get the price, however they were added. Best for quantity tiers."
            }
            onValue={(onlyViaWidget) => setRules({ onlyViaWidget }, "via")}
          />
          <s-stack gap="small-200">
            <s-text type="strong">Combines with</s-text>
            <PolarisSwitch label="Order discounts (e.g. 10% off the order)" checked={rules.combinesWith.order} onValue={(order) => setRules({ combinesWith: { ...rules.combinesWith, order } }, "c:order")} />
            <PolarisSwitch label="Other product discounts" checked={rules.combinesWith.product} onValue={(product) => setRules({ combinesWith: { ...rules.combinesWith, product } }, "c:product")} />
            <PolarisSwitch label="Shipping discounts" checked={rules.combinesWith.shipping} onValue={(shipping) => setRules({ combinesWith: { ...rules.combinesWith, shipping } }, "c:shipping")} />
            <s-text color="subdued">When discounts don&apos;t combine, Shopify gives the shopper the better one. The other discount must allow combining too.</s-text>
          </s-stack>
        </s-stack>
      </s-section>

      <s-section heading="Check what shoppers pay">
        <s-stack gap="small-200">
          <s-paragraph color="subdued">
            Before you publish, try a few carts (“buys 1”, “buys the 3-pack”, “adds them with quick add”…) and see the exact price at checkout, with
            the rules above. Nothing is added to a real cart.
          </s-paragraph>
          <div>
            <s-button icon="cart" onClick={onCheck}>
              Check what shoppers pay
            </s-button>
          </div>
        </s-stack>
      </s-section>

      <s-section heading="Schedule" subheading="Leave blank to run until you pause it.">
        <s-stack gap="base">
          <div className="pvb-grid2">
            <DateField label="Starts" value={dayOf(rules.startsAt)} onValue={(day) => setRules({ startsAt: day ? new Date(`${day}T00:00:00`).toISOString() : undefined }, "start")} />
            <DateField label="Ends" value={dayOf(rules.endsAt)} onValue={(day) => setRules({ endsAt: day ? new Date(`${day}T23:59:59`).toISOString() : undefined }, "end")} />
          </div>
          {invalidDates && <s-banner tone="critical">The end is before the start.</s-banner>}
          <ProofNote tone="caution">No countdowns or “only today” claims here: the dates simply switch the bundle on and off.</ProofNote>
        </s-stack>
      </s-section>

      <s-section heading="Product page block">
        <s-stack gap="small-200">
          <s-paragraph color="subdued">
            The “ELX Bundle” block goes on your product template once, near the buy button. It shows the right active bundle on each product.
          </s-paragraph>
          <div>
            <s-button href={blockUrl} target="_blank" icon="external">
              Add to product page
            </s-button>
          </div>
        </s-stack>
      </s-section>
    </>
  );
}
