/**
 * Offer tab: what the bundle sells and for how much (kind-specific), its copy
 * and add-ons. Proof notes from our A/B tests sit next to the controls.
 */
import { useState } from "react";
import type {
  BoxStep,
  Bundle,
  BundleItem,
  Tier,
} from "../../packages/bundle-core/src/types";
import {
  MediaField,
  PolarisField,
  PolarisSwitch,
} from "../widgets/SettingsForm";
import {
  DealField,
  ProductList,
  ProofNote,
  SortableList,
  useCatalog,
} from "./fields";
import {
  KIND_INFO,
  PROOF,
  TOKEN_HELP,
  dealText,
  newId,
  offerSummary,
  pickProducts,
  preselectOnly,
} from "./lib";

export type Change = (next: Bundle, key?: string) => void;

const MAX_TIERS = 6;

/* ---------- Tiers (also the box sizes) ---------- */

function TierCard({
  tier,
  index,
  handle,
  unit,
  slim,
  onChange,
  onRemove,
  onPreselect,
  canRemove,
}: {
  tier: Tier;
  index: number;
  handle: React.ReactNode;
  unit: "tiers" | "box";
  /** Compact layout or photos off: the card shows no subtitle / photo. */
  slim?: { subtitle: boolean; image: boolean };
  onChange: (tier: Tier, key: string) => void;
  onRemove: () => void;
  onPreselect: () => void;
  canRemove: boolean;
}) {
  const catalog = useCatalog();
  const [open, setOpen] = useState(index === 0 && unit === "tiers");
  const set = (patch: Partial<Tier>, key: string) =>
    onChange({ ...tier, ...patch }, `tier:${tier.id}:${key}`);
  const pickGift = async () => {
    const picked = await pickProducts(
      tier.gift ? [tier.gift.productId] : [],
      false,
    );
    const product = picked?.[0];
    if (!product) return;
    catalog.add([product]);
    set(
      {
        gift: {
          productId: product.id,
          variantId: product.variants[0]?.id ?? "",
          title: product.title,
          image: product.image ? { url: product.image } : undefined,
        },
      },
      "gift",
    );
  };
  return (
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions
    <div
      className={`pvb-tier${open ? " is-open" : ""}`}
      onMouseEnter={() => catalog.focus(tier.id)}
      onMouseLeave={() => catalog.focus(null)}
    >
      <div className="pvb-tier__head">
        {handle}
        <button
          type="button"
          className="pvb-tier__toggle"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          <span className="pvb-tier__qty">{tier.qty}×</span>
          <span className="pvb-tier__name">
            <s-text type="strong">{tier.title || `Tier ${index + 1}`}</s-text>
            <s-text color="subdued">
              {dealText(tier.deal, catalog.format)}
              {tier.gift ? " · gift" : ""}
              {tier.freeShipping ? " · free shipping" : ""}
            </s-text>
          </span>
          {tier.preselect && <s-badge tone="info">Default</s-badge>}
          {tier.badge && <s-badge>{tier.badge}</s-badge>}
          <s-icon type={open ? "chevron-up" : "chevron-down"} color="subdued" />
        </button>
        {canRemove && (
          <s-button
            variant="tertiary"
            icon="delete"
            accessibilityLabel={`Remove ${tier.title || "tier"}`}
            onClick={onRemove}
          />
        )}
      </div>
      {open && (
        <div className="pvb-tier__body">
          <div className="pvb-grid2">
            <PolarisField
              kind="number"
              label={unit === "box" ? "Items in the box" : "Quantity"}
              value={String(tier.qty)}
              min={1}
              max={99}
              onValue={(raw) =>
                set(
                  {
                    qty: Math.max(
                      1,
                      Math.min(99, Math.round(Number(raw) || 1)),
                    ),
                  },
                  "qty",
                )
              }
            />
            <DealField
              label={unit === "box" ? "Deal on every item" : "Deal"}
              deal={tier.deal}
              onChange={(deal) => set({ deal }, "deal")}
            />
          </div>
          <PolarisField
            label={unit === "box" ? "Name" : "Title"}
            value={tier.title}
            onValue={(title) => set({ title }, "title")}
            details={
              unit === "box"
                ? "Shown in the size ladder above the products."
                : TOKEN_HELP
            }
          />
          {unit === "box" ? (
            <>
              {tier.deal.type !== "percent" && (
                <PolarisField
                  label="Deal text"
                  value={tier.subtitle ?? ""}
                  onValue={(subtitle) =>
                    set({ subtitle: subtitle || undefined }, "subtitle")
                  }
                  placeholder="Save $5"
                  details="Shown under the name in the ladder (a % deal shows “20% off” by itself)."
                />
              )}
              <PolarisSwitch
                label="Free shipping"
                checked={Boolean(tier.freeShipping)}
                onValue={(on) => set({ freeShipping: on || undefined }, "ship")}
              />
              {tier.freeShipping && (
                <ProofNote tone="caution">{PROOF.freeShipping}</ProofNote>
              )}
            </>
          ) : (
            <>
              {slim?.subtitle ? (
                <s-text color="subdued">
                  The Compact layout shows no subtitle, photo, gift or
                  free-shipping note. Pick Cards, List or Grid in Design to show
                  them.
                </s-text>
              ) : (
                <PolarisField
                  label="Subtitle"
                  value={tier.subtitle ?? ""}
                  onValue={(subtitle) =>
                    set({ subtitle: subtitle || undefined }, "subtitle")
                  }
                  placeholder="{unit} each"
                />
              )}
              <PolarisField
                label="Badge"
                value={tier.badge ?? ""}
                onValue={(badge) => set({ badge: badge || undefined }, "badge")}
                placeholder="Most popular"
              />
              {tier.badge && (
                <ProofNote tone="caution">{PROOF.badge}</ProofNote>
              )}
              {!slim?.image && (
                <MediaField
                  kind="image"
                  label="Pack photo (optional)"
                  info="Blank = the product photo."
                  value={tier.image?.url ?? ""}
                  onChange={(url) =>
                    set(
                      {
                        image:
                          typeof url === "string" && url ? { url } : undefined,
                      },
                      "image",
                    )
                  }
                />
              )}
              <s-stack direction="inline" gap="base" alignItems="center">
                <s-button
                  icon={tier.preselect ? "check" : "target"}
                  disabled={tier.preselect || undefined}
                  onClick={onPreselect}
                >
                  {tier.preselect ? "Selected by default" : "Select by default"}
                </s-button>
                {!slim?.subtitle && (
                  <PolarisSwitch
                    label="Free shipping"
                    checked={Boolean(tier.freeShipping)}
                    onValue={(on) =>
                      set({ freeShipping: on || undefined }, "ship")
                    }
                  />
                )}
              </s-stack>
              {tier.freeShipping && (
                <ProofNote tone="caution">{PROOF.freeShipping}</ProofNote>
              )}
              {!slim?.subtitle && (
                <s-stack gap="small-200">
                  <s-stack
                    direction="inline"
                    gap="small-200"
                    alignItems="center"
                    justifyContent="space-between"
                  >
                    <s-text type="strong">Free gift</s-text>
                    <s-stack direction="inline" gap="small-200">
                      {tier.gift && (
                        <s-button
                          variant="tertiary"
                          icon="x"
                          accessibilityLabel="Remove the gift"
                          onClick={() => set({ gift: undefined }, "gift")}
                        />
                      )}
                      <s-button
                        icon="gift-card"
                        onClick={() => void pickGift()}
                      >
                        {tier.gift ? "Change gift" : "Add a gift"}
                      </s-button>
                    </s-stack>
                  </s-stack>
                  {tier.gift && (
                    <s-text color="subdued">
                      {catalog.byId[tier.gift.productId]?.title ??
                        tier.gift.title ??
                        "Gift"}{" "}
                      is added free with this tier.
                    </s-text>
                  )}
                </s-stack>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

export function TiersEditor({
  tiers,
  onChange,
  unit = "tiers",
  slim,
}: {
  tiers: Tier[];
  onChange: (tiers: Tier[], key?: string) => void;
  unit?: "tiers" | "box";
  slim?: { subtitle: boolean; image: boolean };
}) {
  const add = () => {
    const last = tiers[tiers.length - 1];
    const qty = last ? last.qty + (unit === "box" ? 3 : 1) : 1;
    const percent =
      last && last.deal.type === "percent"
        ? Math.min(90, last.deal.value + 5)
        : 10;
    onChange([
      ...tiers,
      {
        id: newId("t"),
        qty,
        deal: { type: "percent", value: percent },
        title: unit === "box" ? `Box of ${qty}` : `${qty} items`,
        subtitle: unit === "box" ? undefined : "{unit} each",
      },
    ]);
  };
  return (
    <s-stack gap="small-200">
      <SortableList
        items={tiers}
        label={(tier) => tier.title || "tier"}
        onReorder={(next) => onChange(next)}
        render={(tier, index, handle) => (
          <TierCard
            tier={tier}
            index={index}
            handle={handle}
            unit={unit}
            slim={slim}
            canRemove={tiers.length > 1}
            onChange={(next, key) =>
              onChange(
                tiers.map((other) => (other.id === tier.id ? next : other)),
                key,
              )
            }
            onRemove={() =>
              onChange(tiers.filter((other) => other.id !== tier.id))
            }
            onPreselect={() => onChange(preselectOnly(tiers, tier.id))}
          />
        )}
      />
      <s-stack direction="inline" gap="small-200" alignItems="center">
        <s-button
          icon="plus"
          disabled={tiers.length >= MAX_TIERS || undefined}
          onClick={add}
        >
          {unit === "box" ? "Add a box size" : "Add tier"}
        </s-button>
        {unit === "tiers" && tiers.length > 4 && (
          <s-text color="subdued">
            The winning modules used 3 or 4 tiers.
          </s-text>
        )}
        {unit === "tiers" &&
          tiers.length > 0 &&
          !tiers.some((tier) => tier.preselect) && (
            <s-text color="subdued">
              No default: shoppers start with nothing picked.
            </s-text>
          )}
      </s-stack>
    </s-stack>
  );
}

/* ---------- Set items ---------- */

function ItemsEditor({
  items,
  onChange,
  optionalAllowed = true,
}: {
  items: BundleItem[];
  onChange: (items: BundleItem[], key?: string) => void;
  optionalAllowed?: boolean;
}) {
  const catalog = useCatalog();
  const add = async () => {
    const picked = await pickProducts([], true);
    if (!picked?.length) return;
    catalog.add(picked);
    onChange([
      ...items,
      ...picked
        .filter(
          (product) => !items.some((item) => item.productId === product.id),
        )
        .map((product) => ({
          id: newId("i"),
          productId: product.id,
          qty: 1,
          title: product.title,
          handle: product.handle,
          image: product.image ? { url: product.image } : undefined,
        })),
    ]);
  };
  return (
    <s-stack gap="small-200">
      {items.length === 0 && (
        <s-text color="subdued">
          No products yet. Add the products that make up the set, the
          page&apos;s own product first.
        </s-text>
      )}
      <SortableList
        items={items}
        label={(item) =>
          catalog.byId[item.productId]?.title ?? item.title ?? "product"
        }
        onReorder={(next) => onChange(next)}
        render={(item, _index, handle) => {
          const product = catalog.byId[item.productId];
          const set = (patch: Partial<BundleItem>, key: string) =>
            onChange(
              items.map((other) =>
                other.id === item.id ? { ...item, ...patch } : other,
              ),
              `item:${item.id}:${key}`,
            );
          return (
            // eslint-disable-next-line jsx-a11y/no-static-element-interactions
            <div
              className="pvb-item"
              onMouseEnter={() => catalog.focus(item.id)}
              onMouseLeave={() => catalog.focus(null)}
            >
              {handle}
              {product?.image || item.image?.url ? (
                <img
                  src={product?.image ?? item.image?.url}
                  alt=""
                  width={36}
                  height={36}
                />
              ) : (
                <span className="pvc-picks__ph" />
              )}
              <s-text>
                {product?.title ?? item.title ?? `Product ${item.productId}`}
              </s-text>
              <div className="pvb-item__qty">
                <PolarisField
                  kind="number"
                  label="Qty"
                  hideLabel
                  value={String(item.qty)}
                  min={1}
                  max={20}
                  onValue={(raw) =>
                    set(
                      {
                        qty: Math.max(
                          1,
                          Math.min(20, Math.round(Number(raw) || 1)),
                        ),
                      },
                      "qty",
                    )
                  }
                />
              </div>
              {optionalAllowed ? (
                <PolarisSwitch
                  label="Optional"
                  checked={Boolean(item.optional)}
                  onValue={(on) =>
                    set({ optional: on || undefined }, "optional")
                  }
                />
              ) : (
                <span />
              )}
              <s-button
                variant="tertiary"
                icon="delete"
                accessibilityLabel="Remove"
                onClick={() =>
                  onChange(items.filter((other) => other.id !== item.id))
                }
              />
            </div>
          );
        }}
      />
      <div>
        <s-button icon="plus" onClick={() => void add()}>
          Add products
        </s-button>
      </div>
    </s-stack>
  );
}

/* ---------- Box steps ---------- */

function StepsEditor({
  steps,
  onChange,
}: {
  steps: BoxStep[];
  onChange: (steps: BoxStep[], key?: string) => void;
}) {
  return (
    <s-stack gap="small-200">
      <SortableList
        items={steps}
        label={(step) => step.title || "step"}
        onReorder={(next) => onChange(next)}
        render={(step, index, handle) => {
          const set = (patch: Partial<BoxStep>, key: string) =>
            onChange(
              steps.map((other) =>
                other.id === step.id ? { ...step, ...patch } : other,
              ),
              `step:${step.id}:${key}`,
            );
          return (
            <div className="pvb-tier is-open">
              <div className="pvb-tier__head">
                {handle}
                <span className="pvb-tier__name">
                  <s-text type="strong">Step {index + 1}</s-text>
                </span>
                {steps.length > 1 && (
                  <s-button
                    variant="tertiary"
                    icon="delete"
                    accessibilityLabel="Remove step"
                    onClick={() =>
                      onChange(steps.filter((other) => other.id !== step.id))
                    }
                  />
                )}
              </div>
              <div className="pvb-tier__body">
                <PolarisField
                  label="Step title"
                  value={step.title}
                  onValue={(title) => set({ title }, "title")}
                />
                <ProductList
                  label="Products to pick from"
                  ids={step.productIds}
                  onChange={(productIds) => set({ productIds }, "products")}
                  empty="Pick the products shoppers choose from."
                  fromCollections
                />
                <div className="pvb-grid2">
                  <PolarisField
                    kind="number"
                    label="Must pick at least"
                    value={String(step.min)}
                    min={0}
                    max={99}
                    details="0 = optional step"
                    onValue={(raw) =>
                      set(
                        { min: Math.max(0, Math.round(Number(raw) || 0)) },
                        "min",
                      )
                    }
                  />
                  <PolarisField
                    kind="number"
                    label="Can pick at most"
                    value={String(step.max)}
                    min={0}
                    max={99}
                    details="0 = no limit"
                    onValue={(raw) =>
                      set(
                        { max: Math.max(0, Math.round(Number(raw) || 0)) },
                        "max",
                      )
                    }
                  />
                </div>
              </div>
            </div>
          );
        }}
      />
      <div>
        <s-button
          icon="plus"
          onClick={() =>
            onChange([
              ...steps,
              {
                id: newId("s"),
                title: `Step ${steps.length + 1}`,
                productIds: [],
                min: 0,
                max: 0,
              },
            ])
          }
        >
          Add step
        </s-button>
      </div>
    </s-stack>
  );
}

/* ---------- The tab ---------- */

export function OfferTab({
  bundle,
  change,
  onRules,
}: {
  bundle: Bundle;
  change: Change;
  onRules: () => void;
}) {
  const catalog = useCatalog();
  const set = (patch: Partial<Bundle>, key?: string) =>
    change({ ...bundle, ...patch }, key);
  const copy = (key: keyof Bundle["copy"], value: string) =>
    set({ copy: { ...bundle.copy, [key]: value || undefined } }, `copy:${key}`);
  const target = bundle.target;
  const targetText =
    target.mode === "all"
      ? "Every product"
      : target.mode === "collections"
        ? `${target.collectionIds.length} collection${target.collectionIds.length === 1 ? "" : "s"}`
        : target.productIds.length
          ? target.productIds
              .map((id) => catalog.byId[id]?.title ?? `Product ${id}`)
              .slice(0, 3)
              .join(", ") +
            (target.productIds.length > 3
              ? ` +${target.productIds.length - 3}`
              : "")
          : bundle.kind === "set" && (bundle.items ?? []).length
            ? "The pages of the products in the set"
            : "No products yet";
  const setDeal = bundle.deal ?? bundle.tiers?.[0]?.deal;
  const boxProducts = [...new Set((bundle.box?.steps ?? []).flatMap((step) => step.productIds))];

  return (
    <>
      <s-section heading={KIND_INFO[bundle.kind].label}>
        <s-stack gap="small-200">
          <s-paragraph color="subdued">
            {KIND_INFO[bundle.kind].text}
          </s-paragraph>
          <div className="pvb-summary">
            <s-icon type="cart" color="subdued" />
            <s-text>
              <s-text type="strong">Shoppers get: </s-text>
              {offerSummary(bundle, catalog.format)}
            </s-text>
          </div>
          <s-box padding="small-200" borderWidth="base" borderRadius="base">
            <s-stack
              direction="inline"
              gap="small-200"
              alignItems="center"
              justifyContent="space-between"
            >
              <s-stack gap="small-100">
                <s-text type="strong">
                  {bundle.kind === "box" || bundle.kind === "set"
                    ? "Shown on"
                    : bundle.kind === "bxgy"
                      ? "Products they buy"
                      : "Applies to"}
                </s-text>
                <s-text color="subdued">{targetText}</s-text>
              </s-stack>
              <s-button icon="product" onClick={onRules}>
                Change products
              </s-button>
            </s-stack>
          </s-box>
          {target.mode === "products" &&
            target.productIds.length === 0 &&
            // A set always shows on its own products' pages.
            !(bundle.kind === "set" && (bundle.items ?? []).length > 0) && (
              <s-banner tone="warning">
                {bundle.kind === "box" && boxProducts.length
                  ? "Pick the product pages this box shows on: until then it shows nowhere."
                  : "Pick the products this bundle is for: until then it shows nowhere."}
                {bundle.kind === "box" && boxProducts.length > 0 && (
                  <s-button
                    slot="secondary-actions"
                    onClick={() =>
                      set(
                        { target: { ...target, productIds: boxProducts.slice(0, 250) } },
                        "target:box",
                      )
                    }
                  >
                    Show it on the box&apos;s {boxProducts.length} products
                  </s-button>
                )}
              </s-banner>
            )}
        </s-stack>
      </s-section>

      {bundle.kind === "tiers" && (
        <s-section
          heading="Tiers"
          subheading="One card per pack, all visible at once. Drag to reorder."
        >
          <s-stack gap="small-200">
            <ProofNote>{PROOF.cards}</ProofNote>
            <TiersEditor
              tiers={bundle.tiers ?? []}
              slim={{
                subtitle: bundle.design.layout === "compact",
                image:
                  bundle.design.layout === "compact" ||
                  !bundle.design.showImages,
              }}
              onChange={(tiers, key) => set({ tiers }, key)}
            />
            <ProofNote>{PROOF.preselect}</ProofNote>
          </s-stack>
        </s-section>
      )}

      {bundle.kind === "set" && (
        <s-section
          heading="Products in the set"
          subheading="Each product with its own size or colour choice, added in one click."
        >
          <s-stack gap="base">
            <ProofNote>{PROOF.setInline}</ProofNote>
            <ItemsEditor
              items={bundle.items ?? []}
              onChange={(items, key) => set({ items }, key)}
            />
            <DealField
              label="Set deal"
              deal={setDeal ?? { type: "percent", value: 10 }}
              details="Applies when every required product is in the cart."
              onChange={(deal) =>
                // Both places: `deal` (engine) and the first tier (older readers), kept in step.
                set(
                  {
                    deal,
                    tiers: [
                      {
                        ...(bundle.tiers?.[0] ?? {
                          id: "set",
                          qty: 1,
                          title: "The set",
                        }),
                        deal,
                      },
                      ...(bundle.tiers ?? []).slice(1),
                    ],
                  },
                  "set:deal",
                )
              }
            />
          </s-stack>
        </s-section>
      )}

      {bundle.kind === "bxgy" && bundle.bxgy && (
        <s-section heading="The offer">
          <s-stack gap="base">
            <ProofNote>{PROOF.secondItem}</ProofNote>
            <div className="pvb-grid2">
              <PolarisField
                kind="number"
                label="Buy"
                value={String(bundle.bxgy.buy.qty)}
                min={1}
                max={20}
                onValue={(raw) =>
                  set(
                    {
                      bxgy: {
                        ...bundle.bxgy!,
                        buy: {
                          ...bundle.bxgy!.buy,
                          qty: Math.max(1, Math.round(Number(raw) || 1)),
                        },
                      },
                    },
                    "bxgy:bq",
                  )
                }
              />
              <PolarisField
                kind="number"
                label="Get"
                value={String(bundle.bxgy.get.qty)}
                min={1}
                max={20}
                onValue={(raw) =>
                  set(
                    {
                      bxgy: {
                        ...bundle.bxgy!,
                        get: {
                          ...bundle.bxgy!.get,
                          qty: Math.max(1, Math.round(Number(raw) || 1)),
                        },
                      },
                    },
                    "bxgy:gq",
                  )
                }
              />
            </div>
            <DealField
              label="What they get"
              deal={bundle.bxgy.get.deal}
              details="100% off = free."
              onChange={(deal) =>
                set(
                  {
                    bxgy: {
                      ...bundle.bxgy!,
                      get: { ...bundle.bxgy!.get, deal },
                    },
                  },
                  "bxgy:deal",
                )
              }
            />
            {bundle.bxgy.buy.productIds.length > 0 && (
              // Older bundles only: "buy" is now the products in "Applies to" (one place for it).
              <ProductList
                label="Buy products"
                ids={bundle.bxgy.buy.productIds}
                empty="Blank = the products in “Applies to”."
                onChange={(productIds) =>
                  set(
                    {
                      bxgy: {
                        ...bundle.bxgy!,
                        buy: { ...bundle.bxgy!.buy, productIds },
                      },
                    },
                    "bxgy:bp",
                  )
                }
              />
            )}
            <ProductList
              label="Get products"
              ids={bundle.bxgy.get.productIds}
              empty="Blank = the same product they buy."
              onChange={(productIds) =>
                set(
                  {
                    bxgy: {
                      ...bundle.bxgy!,
                      get: { ...bundle.bxgy!.get, productIds },
                    },
                  },
                  "bxgy:gp",
                )
              }
            />
            <PolarisSwitch
              label="Repeat"
              details={`Buy ${bundle.bxgy.buy.qty * 2}, get ${bundle.bxgy.get.qty * 2} and so on, for every full group in the cart.`}
              checked={bundle.bxgy.repeat}
              onValue={(repeat) =>
                set({ bxgy: { ...bundle.bxgy!, repeat } }, "bxgy:repeat")
              }
            />
          </s-stack>
        </s-section>
      )}

      {bundle.kind === "box" && bundle.box && (
        <>
          <s-section
            heading="Steps"
            subheading="What shoppers pick from. One step is enough for most boxes."
          >
            <StepsEditor
              steps={bundle.box.steps}
              onChange={(steps, key) =>
                set({ box: { ...bundle.box!, steps } }, key)
              }
            />
          </s-section>
          <s-section
            heading="Box sizes and prices"
            subheading="Every item is priced at the highest size the box reaches."
          >
            <s-stack gap="small-200">
              <ProofNote>{PROOF.boxProgress}</ProofNote>
              <TiersEditor
                unit="box"
                tiers={bundle.box.tiers}
                onChange={(tiers, key) =>
                  set({ box: { ...bundle.box!, tiers } }, key)
                }
              />
            </s-stack>
          </s-section>
        </>
      )}

      <s-section heading="Words">
        {/* eslint-disable-next-line jsx-a11y/no-static-element-interactions */}
        <div
          className="pvb-fields"
          onMouseEnter={() => catalog.focus("heading")}
          onMouseLeave={() => catalog.focus(null)}
        >
          <PolarisField
            label="Heading"
            value={bundle.copy.heading ?? ""}
            onValue={(value) => copy("heading", value)}
          />
          <PolarisField
            label="Subheading"
            value={bundle.copy.subheading ?? ""}
            onValue={(value) => copy("subheading", value)}
            details={TOKEN_HELP}
          />
          {bundle.kind === "box" && (
            <PolarisField
              label="Progress"
              value={bundle.copy.progress ?? ""}
              placeholder="Pick {left} more"
              details="{left} = items still to pick."
              onValue={(value) => copy("progress", value)}
            />
          )}
          {(bundle.kind === "box" || bundle.kind === "bxgy") && (
            <PolarisField
              label="When the deal is reached"
              value={bundle.copy.done ?? ""}
              placeholder="Your box is ready"
              onValue={(value) => copy("done", value)}
            />
          )}
        </div>
      </s-section>

      <s-section
        heading="Add-ons"
        subheading="Optional extras shoppers can tick (gift wrap, a refill). Keep it to one or two small, relevant items."
      >
        <s-stack gap="small-200">
          <ProofNote>{PROOF.addons}</ProofNote>
          <ProductList
            label="Add-on products"
            ids={(bundle.addons ?? []).map((item) => item.productId)}
            max={3}
            empty="No add-ons."
            onChange={(ids) =>
              set(
                {
                  addons: ids.map(
                    (productId) =>
                      bundle.addons?.find(
                        (item) => item.productId === productId,
                      ) ?? {
                        id: newId("a"),
                        productId,
                        qty: 1,
                        optional: true,
                        title: catalog.byId[productId]?.title,
                        image: catalog.byId[productId]?.image
                          ? { url: catalog.byId[productId]!.image! }
                          : undefined,
                      },
                  ),
                },
                "addons",
              )
            }
          />
        </s-stack>
      </s-section>
    </>
  );
}
