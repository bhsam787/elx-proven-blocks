/**
 * "Customize" (content) and "Design" (look) settings of one block, plus the
 * header. Every change goes through `onChange(nextBlock)`.
 */
import { useState, type ReactNode } from "react";
import type {
  AnnouncementBlock,
  Block,
  Header,
  RewardGoal,
  TextStyle,
  TrustBlock,
  Visibility,
} from "../../packages/cart-core/src/types";
import { uid } from "../../packages/cart-core/src/blocks";
import { BLOCK_PROOF, UPSELL_WARNING } from "./proof";
import {
  BoxFields,
  Card,
  Choice,
  CollectionPicker,
  ColorInput,
  IconPick,
  ImageInput,
  Money,
  Pair,
  ProductsPicker,
  Slider,
  Text,
  TextStyleFields,
  type BoxKey,
  Toggle,
} from "./fields";

type Any = Record<string, unknown>;

const TOKENS_HELP = "Tokens: {count} items, {subtotal}, {total}, {savings}, {remaining} to the next goal, {goal}.";

function Note({ tone = "info", children }: { tone?: "info" | "warning"; children: ReactNode }) {
  return (
    <s-banner tone={tone}>
      <s-text>{children}</s-text>
    </s-banner>
  );
}

const DISCOUNT_NOTE =
  "Shoppers pay the product's normal price unless you create an automatic discount in Shopify that makes it free (Discounts → Amount off products for the gift product, or Buy X get Y). The label here doesn't change the price.";

// ---------------------------------------------------------------------------
// Lists inside blocks (announcement messages, trust items, reward goals)
// ---------------------------------------------------------------------------

function ItemList<T extends { id: string }>({
  noun,
  items,
  onChange,
  create,
  render,
  max = 8,
}: {
  noun: string;
  items: T[];
  onChange: (items: T[]) => void;
  create: () => T;
  render: (item: T, set: (patch: Partial<T>) => void) => ReactNode;
  max?: number;
}) {
  const move = (from: number, to: number) => {
    if (to < 0 || to >= items.length) return;
    const next = [...items];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    onChange(next);
  };
  return (
    <s-stack gap="small-300">
      {items.map((item, index) => (
        <div key={item.id} className="pvc-li">
          <div className="pvc-li__head">
            <s-text type="strong">
              {noun} {index + 1}
            </s-text>
            <span className="pvc-li__tools">
              <s-button variant="tertiary" icon="arrow-up" disabled={index === 0 || undefined} accessibilityLabel={`Move ${noun} ${index + 1} up`} onClick={() => move(index, index - 1)} />
              <s-button
                variant="tertiary"
                icon="arrow-down"
                disabled={index === items.length - 1 || undefined}
                accessibilityLabel={`Move ${noun} ${index + 1} down`}
                onClick={() => move(index, index + 1)}
              />
              <s-button variant="tertiary" icon="delete" tone="critical" accessibilityLabel={`Remove ${noun} ${index + 1}`} onClick={() => onChange(items.filter((other) => other.id !== item.id))} />
            </span>
          </div>
          {render(item, (patch) => onChange(items.map((other) => (other.id === item.id ? { ...other, ...patch } : other))))}
        </div>
      ))}
      {items.length < max && (
        <s-button icon="plus" onClick={() => onChange([...items, create()])}>
          Add {noun.toLowerCase()}
        </s-button>
      )}
    </s-stack>
  );
}

/**
 * "Amount per market": rows of key (language, market handle or currency code)
 * + amount, stored as `amounts` in minor units. Rows with a blank key stay local.
 */
function AmountsEditor({ value, currency, onChange }: { value: Record<string, number> | undefined; currency: string; onChange: (amounts: Record<string, number> | undefined) => void }) {
  const [rows, setRows] = useState<{ id: string; key: string; amount: number }[]>(() =>
    Object.entries(value ?? {}).map(([key, amount]) => ({ id: uid("m"), key, amount })),
  );
  const [open, setOpen] = useState(rows.length > 0);
  const commit = (next: typeof rows) => {
    setRows(next);
    const amounts: Record<string, number> = {};
    for (const row of next) if (row.key.trim()) amounts[row.key.trim()] = row.amount;
    onChange(Object.keys(amounts).length ? amounts : undefined);
  };
  if (!open)
    return (
      <s-button variant="tertiary" icon="globe" onClick={() => setOpen(true)}>
        Different amount per market
      </s-button>
    );
  return (
    <s-stack gap="small-200">
      <s-text type="strong">Amount per market</s-text>
      <s-text color="subdued">
        Key: a language code (de), a market handle (eu) or a currency (CHF); &quot;default&quot; for everything else. Amounts are in that
        market&apos;s currency and win over &quot;Unlocks at&quot;.
      </s-text>
      {rows.map((row) => (
        <div key={row.id} className="pvc-amt">
          <Text label="Language, market or currency" value={row.key} placeholder="CHF" onChange={(key) => commit(rows.map((other) => (other.id === row.id ? { ...other, key } : other)))} />
          <Money label="Amount" value={row.amount} currency="" onChange={(amount) => commit(rows.map((other) => (other.id === row.id ? { ...other, amount } : other)))} />
          <s-button variant="tertiary" icon="delete" tone="critical" accessibilityLabel={`Remove ${row.key || "row"}`} onClick={() => commit(rows.filter((other) => other.id !== row.id))} />
        </div>
      ))}
      <s-button icon="plus" onClick={() => setRows([...rows, { id: uid("m"), key: "", amount: 0 }])}>
        Add market
      </s-button>
      {!rows.length && <s-text color="subdued">Every market uses {currency ? `the ${currency} amount` : "the main amount"} until you add one.</s-text>}
    </s-stack>
  );
}

// ---------------------------------------------------------------------------
// Customize: content per block type
// ---------------------------------------------------------------------------

export function BlockContent({ block, currency, onChange }: { block: Block; currency: string; onChange: (block: Block) => void }) {
  const set = (key: string, value: unknown) => onChange({ ...(block as unknown as Any), [key]: value } as unknown as Block);
  const b = block as unknown as Any;
  const str = (key: string) => (typeof b[key] === "string" ? (b[key] as string) : "");

  const fields = (() => {
    switch (block.type) {
      case "announcement":
        return (
          <>
            <Choice
              label="Messages"
              value={block.mode}
              options={[
                { value: "still", label: "Still" },
                { value: "rotate", label: "Rotate" },
                { value: "ticker", label: "Ticker" },
              ]}
              onChange={(v) => set("mode", v)}
            />
            {block.mode !== "still" && <Slider label={block.mode === "rotate" ? "Seconds per message" : "Speed"} value={block.speed} min={2} max={12} unit="" fallback={4} onChange={(v) => set("speed", v)} />}
            <ItemList<AnnouncementBlock["items"][number]>
              noun="Message"
              items={block.items}
              onChange={(items) => set("items", items)}
              create={() => ({ id: uid("i"), text: "New message", icon: "none" })}
              render={(item, patch) => (
                <Pair>
                  <Text label="Text" value={item.text} details={TOKENS_HELP} onChange={(text) => patch({ text })} />
                  <IconPick value={item.icon} onChange={(icon) => patch({ icon })} />
                </Pair>
              )}
            />
          </>
        );
      case "rewards":
        return (
          <>
            <Choice
              label="Look"
              value={block.look}
              options={[
                { value: "bar", label: "Bar" },
                { value: "milestones", label: "Milestones" },
                { value: "steps", label: "Steps" },
              ]}
              onChange={(v) => set("look", v)}
            />
            <Text label="Progress text" value={block.progressText} details="{remaining}: how much more to the next goal. {goal}: its amount." onChange={(v) => set("progressText", v)} />
            <Text label="All tiers unlocked message" value={block.doneText} onChange={(v) => set("doneText", v)} />
            <Text label="Small print (optional)" value={block.note} onChange={(v) => set("note", v || undefined)} />
            <Choice
              label="Counts toward goals"
              value={block.basis}
              options={[
                { value: "subtotal", label: "Subtotal" },
                { value: "total", label: "Total" },
              ]}
              onChange={(v) => set("basis", v)}
            />
            <Toggle label="Show goal labels" checked={block.showLabels} onChange={(v) => set("showLabels", v)} />
            <s-text type="strong">Tiers</s-text>
            <ItemList<RewardGoal>
              noun="Tier"
              max={5}
              items={block.goals}
              onChange={(goals) => set("goals", goals)}
              create={() => ({ id: uid("g"), amount: (block.goals.at(-1)?.amount ?? 5000) + 2500, label: "New reward", icon: "gift", reward: "none" })}
              render={(goal, patch) => (
                <s-stack gap="small-300">
                  <Pair>
                    <Money label="Unlocks at" value={goal.amount} currency={currency} onChange={(amount) => patch({ amount })} />
                    <Text label="Label" value={goal.label} onChange={(label) => patch({ label })} />
                  </Pair>
                  <Pair>
                    <IconPick value={goal.icon} onChange={(icon) => patch({ icon })} />
                    <Choice
                      label="Reward"
                      value={goal.reward}
                      options={[
                        { value: "shipping", label: "Free shipping" },
                        { value: "discount", label: "Discount" },
                        { value: "gift", label: "Free gift" },
                        { value: "none", label: "Just a milestone" },
                      ]}
                      onChange={(reward) => patch({ reward })}
                    />
                  </Pair>
                  {goal.reward === "gift" && (
                    <ProductsPicker
                      label="Gift products"
                      max={8}
                      value={goal.gifts ?? (goal.gift ? [goal.gift] : [])}
                      details="Shoppers choose from these. One product is added automatically when Auto-add is on and it has a single variant."
                      onChange={(gifts) => patch({ gifts, gift: undefined })}
                    />
                  )}
                  <Text
                    label="Text before this tier (optional)"
                    value={goal.neededText}
                    placeholder={block.progressText}
                    details="{remaining}: how much more. Blank uses the block's progress text."
                    onChange={(neededText) => patch({ neededText: neededText || undefined })}
                  />
                  <Text
                    label="Text once unlocked (optional)"
                    value={goal.unlockedText}
                    placeholder="Free shipping unlocked!"
                    details="Shown when this tier is reached; while more tiers remain it comes before the next tier's text."
                    onChange={(unlockedText) => patch({ unlockedText: unlockedText || undefined })}
                  />
                  <AmountsEditor value={goal.amounts} currency={currency} onChange={(amounts) => patch({ amounts })} />
                </s-stack>
              )}
            />
            {block.goals.some((goal, index) => index > 0 && goal.amount < block.goals[index - 1].amount) && (
              <Note tone="warning">Tiers should go from the lowest amount to the highest. Use the arrows to reorder them.</Note>
            )}
            <s-text type="strong">Gifts</s-text>
            <Toggle
              label="Add gifts automatically"
              checked={block.autoAdd}
              details="Only gifts with a single variant are added for the shopper; gifts with several variants (sizes, colours) stay in the picker so the shopper can choose. A gift the shopper removes isn't added again, and gifts are removed when the cart drops below their tier."
              onChange={(v) => set("autoAdd", v)}
            />
            <Toggle
              label="Keep gifts from lower tiers"
              checked={Boolean(block.stackGifts)}
              details="Off: only the highest unlocked tier's gift stays in the cart."
              onChange={(v) => set("stackGifts", v || undefined)}
            />
            <Toggle
              label="Several gifts per tier"
              checked={Boolean(block.multipleGifts)}
              details="Off: one gift from each tier."
              onChange={(v) => set("multipleGifts", v || undefined)}
            />
            <Text
              label="Gift picker heading"
              value={block.giftsHeading}
              placeholder="Choose your free gift"
              details="Leave blank to hide the picker under the bar."
              onChange={(v) => set("giftsHeading", v)}
            />
            <Pair>
              <Text label="Gift button" value={block.giftButton} placeholder="Add" onChange={(v) => set("giftButton", v || undefined)} />
              <Text label="Gift price label" value={block.giftPriceLabel} placeholder="FREE" onChange={(v) => set("giftPriceLabel", v || undefined)} />
            </Pair>
            <Note>
              The bar only shows progress. Free shipping, discounts and free gifts must be set up in Shopify (Settings → Shipping, or
              Discounts) at the same amounts, or shoppers won&apos;t get them at checkout.
            </Note>
            {block.goals.some((goal) => goal.reward === "gift") && <Note tone="warning">{DISCOUNT_NOTE}</Note>}
          </>
        );
      case "gift":
        return (
          <>
            <Text label="Title" value={block.title} onChange={(v) => set("title", v)} />
            <Money label="Unlocks at" value={block.minAmount} currency={currency} details="0 = always available." onChange={(v) => set("minAmount", v)} />
            <Text label="Locked text" value={block.lockedText} details="{remaining}: how much more to unlock." onChange={(v) => set("lockedText", v || undefined)} />
            <ProductsPicker label="Gift products" value={block.products} onChange={(v) => set("products", v)} />
            <Pair>
              <Text label="Button" value={block.buttonLabel} onChange={(v) => set("buttonLabel", v)} />
              <Text label="Price label" value={block.priceLabel} placeholder="FREE" onChange={(v) => set("priceLabel", v || undefined)} />
            </Pair>
            <Choice
              label="Layout"
              value={block.layout}
              options={[
                { value: "list", label: "List" },
                { value: "carousel", label: "Carousel" },
              ]}
              onChange={(v) => set("layout", v)}
            />
            <Toggle label="Only one gift per cart" checked={block.single} onChange={(v) => set("single", v)} />
            <Note tone="warning">{DISCOUNT_NOTE}</Note>
          </>
        );
      case "items":
        return (
          <>
            <Pair>
              <Toggle label="Show variant" checked={block.showVariant} onChange={(v) => set("showVariant", v)} />
              <Toggle label="Show vendor" checked={block.showVendor} onChange={(v) => set("showVendor", v)} />
            </Pair>
            <Pair>
              <Toggle label="Show compare-at price" checked={block.showCompareAt} onChange={(v) => set("showCompareAt", v)} />
              <Toggle label="Show unit price" checked={block.showUnitPrice} onChange={(v) => set("showUnitPrice", v)} />
            </Pair>
            <Toggle label="Show line properties (engraving, bundles)" checked={block.showProperties} onChange={(v) => set("showProperties", v)} />
            <Text label="Savings badge" value={block.savingsBadge} details={'{amount}: the saving. Leave blank to hide the badge.'} onChange={(v) => set("savingsBadge", v)} />
            <Choice
              label="Quantity"
              value={block.qty}
              options={[
                { value: "stepper", label: "Stepper" },
                { value: "pill", label: "Pill" },
                { value: "boxed", label: "Boxed" },
                { value: "minimal", label: "Minimal" },
              ]}
              onChange={(v) => set("qty", v)}
            />
            <Choice
              label="Remove"
              value={block.remove}
              options={[
                { value: "trash", label: "Trash icon" },
                { value: "x", label: "× icon" },
                { value: "text", label: "Text link" },
                { value: "none", label: "None" },
              ]}
              onChange={(v) => set("remove", v)}
            />
            {block.remove === "text" && <Text label="Remove text" value={block.removeText} onChange={(v) => set("removeText", v)} />}
            <Choice
              label="Price"
              value={block.pricePosition}
              options={[
                { value: "right", label: "Right" },
                { value: "below", label: "Below title" },
              ]}
              onChange={(v) => set("pricePosition", v)}
            />
            <Toggle label="Lines between items" checked={block.divider} onChange={(v) => set("divider", v)} />
            <Toggle
              label="Subscribe and save switch"
              checked={block.subscribe.enabled}
              details="Only on products with a subscription plan."
              onChange={(v) => set("subscribe", { ...block.subscribe, enabled: v })}
            />
            {block.subscribe.enabled && <Text label="Switch text" value={block.subscribe.text} onChange={(v) => set("subscribe", { ...block.subscribe, text: v })} />}
          </>
        );
      case "upsell":
        return (
          <>
            <Text label="Title" value={block.title} onChange={(v) => set("title", v)} />
            <Choice
              label="Products from"
              value={block.source}
              options={[
                { value: "recommendations", label: "Shopify recommendations" },
                { value: "collection", label: "A collection" },
                { value: "products", label: "Products I pick" },
              ]}
              onChange={(v) => set("source", v)}
            />
            {block.source === "recommendations" && (
              <Choice
                label="Recommendation type"
                value={block.intent ?? "related"}
                options={[
                  { value: "related", label: "Related" },
                  { value: "complementary", label: "Complementary" },
                ]}
                details="Complementary products are set in the Search & Discovery app; without them, related products show."
                onChange={(v) => set("intent", v)}
              />
            )}
            {block.source === "collection" && <CollectionPicker label="Collection" value={block.collection} onChange={(v) => set("collection", v)} />}
            {block.source === "products" && <ProductsPicker label="Products" value={block.products} onChange={(v) => set("products", v)} />}
            <Slider label="Products shown" value={block.limit} min={1} max={10} unit="" onChange={(v) => set("limit", v)} />
            <Choice
              label="Layout"
              value={block.layout}
              options={[
                { value: "carousel", label: "Carousel" },
                { value: "list", label: "List" },
                { value: "grid", label: "Grid" },
              ]}
              onChange={(v) => set("layout", v)}
            />
            <Choice
              label="Card"
              value={block.card}
              options={[
                { value: "row", label: "Row" },
                { value: "stack", label: "Stacked" },
              ]}
              onChange={(v) => set("card", v)}
            />
            <Choice
              label="Add button"
              value={block.button}
              options={[
                { value: "text", label: "Text" },
                { value: "plus", label: "Plus icon" },
                { value: "bag", label: "Bag icon" },
                { value: "arrow", label: "Arrow" },
              ]}
              onChange={(v) => set("button", v)}
            />
            {block.button === "text" && <Text label="Button text" value={block.buttonLabel} onChange={(v) => set("buttonLabel", v)} />}
            <Pair>
              <Toggle label="Variant picker" checked={block.variantPicker} onChange={(v) => set("variantPicker", v)} />
              <Toggle label="Hide products in the cart" checked={block.hideInCart} onChange={(v) => set("hideInCart", v)} />
            </Pair>
            <Pair>
              <Toggle label="Carousel arrows" checked={block.arrows} onChange={(v) => set("arrows", v)} />
              <Toggle label="Compare-at price" checked={block.showCompareAt} onChange={(v) => set("showCompareAt", v)} />
            </Pair>
          </>
        );
      case "addon":
        return (
          <>
            <ProductsPicker
              label="Add-on product"
              max={1}
              value={block.product ? [block.product] : []}
              details="Create a product for it (e.g. “Gift wrapping”), with its price."
              onChange={(products) => set("product", products[0])}
            />
            <Text label="Title" value={block.title} onChange={(v) => set("title", v)} />
            <Text label="Text" value={block.text} onChange={(v) => set("text", v || undefined)} />
            <Pair>
              <IconPick value={block.icon} onChange={(v) => set("icon", v)} />
              <Text label="Price text" value={block.priceText} details="{amount}: the product's price." onChange={(v) => set("priceText", v || undefined)} />
            </Pair>
            <ImageInput label="Image (instead of the icon)" value={block.image} onChange={(v) => set("image", v)} />
            <Choice
              label="Control"
              value={block.control}
              options={[
                { value: "toggle", label: "Switch" },
                { value: "checkbox", label: "Checkbox" },
                { value: "button", label: "Button" },
              ]}
              onChange={(v) => set("control", v)}
            />
            <Toggle
              label="On by default"
              checked={block.defaultOn}
              details="Adds a paid extra before the shopper chose it. Only use it with a clear label and price."
              onChange={(v) => set("defaultOn", v)}
            />
            {!block.product && <Note tone="warning">Pick a product: without one, the add-on doesn&apos;t show on your store.</Note>}
            <Note>The add-on is added at its product&apos;s price. To offer it free or cheaper, create a discount in Shopify.</Note>
          </>
        );
      case "discount":
        return (
          <>
            <Choice
              label="Look"
              value={block.look}
              options={[
                { value: "field", label: "Open field" },
                { value: "collapsed", label: "Collapsed" },
                { value: "inline", label: "Inline" },
              ]}
              onChange={(v) => set("look", v)}
            />
            <Pair>
              <Text label="Label" value={block.label} onChange={(v) => set("label", v)} />
              <Text label="Placeholder" value={block.placeholder} onChange={(v) => set("placeholder", v)} />
            </Pair>
            <Pair>
              <Text label="Button" value={block.buttonLabel} onChange={(v) => set("buttonLabel", v)} />
              <Text label="Error text" value={block.errorText} onChange={(v) => set("errorText", v)} />
            </Pair>
            <Toggle label="Show applied codes as chips" checked={block.showApplied} onChange={(v) => set("showApplied", v)} />
          </>
        );
      case "note":
        return (
          <>
            <Text label="Label" value={block.label} onChange={(v) => set("label", v)} />
            <Text label="Placeholder" value={block.placeholder} onChange={(v) => set("placeholder", v)} />
            <Toggle label="Collapsed until clicked" checked={block.collapsed} onChange={(v) => set("collapsed", v)} />
          </>
        );
      case "savings":
        return (
          <>
            <Text label="Text" value={block.text} details="{amount}: what the shopper saves. Hidden when there are no savings." onChange={(v) => set("text", v)} />
            <Toggle label="Count compare-at savings too" checked={block.includeCompareAt} onChange={(v) => set("includeCompareAt", v)} />
          </>
        );
      case "totals":
        return (
          <>
            <Pair>
              <Toggle label="Subtotal" checked={block.showSubtotal} onChange={(v) => set("showSubtotal", v)} />
              <Text label="Subtotal label" value={block.subtotalLabel} onChange={(v) => set("subtotalLabel", v)} />
            </Pair>
            <Pair>
              <Toggle label="Discounts" checked={block.showDiscounts} onChange={(v) => set("showDiscounts", v)} />
              <Text label="Discounts label" value={block.discountsLabel} onChange={(v) => set("discountsLabel", v)} />
            </Pair>
            <Pair>
              <Text label="Shipping label" value={block.shippingLabel} details="Blank hides the row." onChange={(v) => set("shippingLabel", v)} />
              <Text label="Shipping text" value={block.shippingText} placeholder="Calculated at checkout" onChange={(v) => set("shippingText", v)} />
            </Pair>
            <Pair>
              <Toggle label="Total" checked={block.showTotal} onChange={(v) => set("showTotal", v)} />
              <Text label="Total label" value={block.totalLabel} onChange={(v) => set("totalLabel", v)} />
            </Pair>
            <Text label="Small print" value={block.taxNote} onChange={(v) => set("taxNote", v)} />
          </>
        );
      case "checkout":
        return (
          <>
            <Text label="Button text" value={block.label} details="{total}: the cart total." onChange={(v) => set("label", v)} />
            <Pair>
              <Choice
                label="Total"
                value={block.totalPosition}
                options={[
                  { value: "label", label: "In the text" },
                  { value: "right", label: "On the right" },
                  { value: "none", label: "Hidden" },
                ]}
                onChange={(v) => set("totalPosition", v)}
              />
              <IconPick value={block.icon} onChange={(v) => set("icon", v)} />
            </Pair>
            <Text label="Continue shopping link" value={block.continueLabel} details="Blank hides it." onChange={(v) => set("continueLabel", v)} />
            <Text label="View cart link" value={block.viewCartLabel} details="Blank hides it." onChange={(v) => set("viewCartLabel", v)} />
          </>
        );
      case "express":
        return (
          <>
            <Text label="Divider text" value={block.dividerText} placeholder="or pay with" onChange={(v) => set("dividerText", v || undefined)} />
            <Note>Shows Shopify&apos;s express buttons (Shop Pay, PayPal, Apple Pay…) that your store has turned on. The preview shows placeholders.</Note>
          </>
        );
      case "payments":
        return (
          <>
            <Choice
              label="Icons"
              value={block.source}
              options={[
                { value: "auto", label: "My store's" },
                { value: "custom", label: "Pick" },
              ]}
              onChange={(v) => set("source", v)}
            />
            {block.source === "custom" && (
              <Text
                label="Payment types"
                value={block.custom.join(", ")}
                details="Comma separated, e.g. visa, master, american_express, paypal, apple_pay, google_pay, shopify_pay, klarna."
                onChange={(v) => set("custom", v.split(",").map((item) => item.trim()).filter(Boolean))}
              />
            )}
          </>
        );
      case "trust":
        return (
          <>
            <Choice
              label="Layout"
              value={block.layout}
              options={[
                { value: "row", label: "Row" },
                { value: "columns", label: "Columns" },
                { value: "list", label: "List" },
                { value: "inline", label: "Inline" },
              ]}
              onChange={(v) => set("layout", v)}
            />
            <Toggle label="Dividers" checked={block.dividers} onChange={(v) => set("dividers", v)} />
            <ItemList<TrustBlock["items"][number]>
              noun="Badge"
              max={6}
              items={block.items}
              onChange={(items) => set("items", items)}
              create={() => ({ id: uid("i"), icon: "check", title: "New promise" })}
              render={(item, patch) => (
                <s-stack gap="small-300">
                  <Pair>
                    <Text label="Title" value={item.title} onChange={(title) => patch({ title })} />
                    <IconPick value={item.icon} onChange={(icon) => patch({ icon })} />
                  </Pair>
                  <Text label="Text (optional)" value={item.text} onChange={(text) => patch({ text: text || undefined })} />
                </s-stack>
              )}
            />
          </>
        );
      case "banner":
        return (
          <>
            <Text label="Title" value={block.title} onChange={(v) => set("title", v)} />
            <Text label="Text" value={block.text} multiline onChange={(v) => set("text", v || undefined)} />
            <ImageInput label="Image" value={block.image} onChange={(v) => set("image", v)} />
            <Choice
              label="Image position"
              value={block.imagePosition}
              options={[
                { value: "right", label: "Right" },
                { value: "left", label: "Left" },
                { value: "background", label: "Background" },
                { value: "none", label: "No image" },
              ]}
              onChange={(v) => set("imagePosition", v)}
            />
            <Pair>
              <Text label="Button" value={block.cta} onChange={(v) => set("cta", v || undefined)} />
              <Text label="Link" value={block.link} placeholder="/collections/all" onChange={(v) => set("link", v || undefined)} />
            </Pair>
          </>
        );
      case "notice":
        return (
          <>
            <Pair>
              <IconPick value={block.icon} onChange={(v) => set("icon", v)} />
              <Text label="Text" value={block.text} onChange={(v) => set("text", v)} />
            </Pair>
            <Pair>
              <Text label="Link text" value={block.linkLabel} onChange={(v) => set("linkLabel", v || undefined)} />
              <Text label="Link" value={block.link} onChange={(v) => set("link", v || undefined)} />
            </Pair>
            <Text label="Popover text" value={block.popover} multiline details="When set, the link opens this text inside the drawer." onChange={(v) => set("popover", v || undefined)} />
          </>
        );
      case "countdown":
        return (
          <>
            <Choice
              label="Timer"
              value={block.mode}
              options={[
                { value: "reserve", label: "Cart reservation" },
                { value: "deadline", label: "Real deadline" },
              ]}
              onChange={(v) => set("mode", v)}
            />
            {block.mode === "reserve" ? (
              <Slider label="Minutes" value={block.minutes} min={1} max={60} unit=" min" onChange={(v) => set("minutes", v)} />
            ) : (
              <Text label="Ends at (date and time)" value={block.endsAt} placeholder="2026-12-31T23:59" onChange={(v) => set("endsAt", v || undefined)} />
            )}
            <Text label="Text" value={block.text} details="{time}: the time left." onChange={(v) => set("text", v)} />
            <Text label="When it ends" value={block.endedText} onChange={(v) => set("endedText", v)} />
            <IconPick value={block.icon} onChange={(v) => set("icon", v)} />
            <Note tone="warning">
              {block.mode === "reserve"
                ? "Shopify doesn't hold stock for carts. Word it as a note (e.g. “We'll hold your cart for…”), never as fake scarcity."
                : "Use a deadline only for a real sale that ends then."}
            </Note>
          </>
        );
      case "text":
        return (
          <>
            <Text label="Text" value={block.text} multiline details={TOKENS_HELP} onChange={(v) => set("text", v)} />
            <Choice
              label="Kind"
              value={block.variant}
              options={[
                { value: "heading", label: "Heading" },
                { value: "body", label: "Body" },
                { value: "small", label: "Small" },
              ]}
              onChange={(v) => set("variant", v)}
            />
          </>
        );
      case "image":
        return (
          <>
            <ImageInput label="Image" value={block.image} onChange={(v) => set("image", v)} />
            <Slider label="Width ÷ height" value={block.ratio} min={0.5} max={4} step={0.1} unit="" fallback={2} onChange={(v) => set("ratio", v)} />
            <Text label="Link" value={block.link} onChange={(v) => set("link", v || undefined)} />
          </>
        );
      case "button":
        return (
          <>
            <Text label="Label" value={block.label} onChange={(v) => set("label", v)} />
            <Choice
              label="Action"
              value={block.action}
              options={[
                { value: "link", label: "Open a link" },
                { value: "close", label: "Close the drawer" },
                { value: "checkout", label: "Checkout" },
                { value: "cart", label: "Cart page" },
              ]}
              onChange={(v) => set("action", v)}
            />
            {block.action === "link" && <Text label="Link" value={block.link} placeholder="/collections/all" onChange={(v) => set("link", v || undefined)} />}
          </>
        );
      case "spacer":
        return <Slider label="Height" value={block.height} min={0} max={96} onChange={(v) => set("height", v)} />;
      // The divider's thickness is in Design, with its colour (user, 2026-12-26: one thing in one place).
      case "canvas":
        return (
          <>
            <Slider label="Height" value={block.height} min={40} max={600} onChange={(v) => set("height", v)} />
            <s-paragraph color="subdued">Use “Edit canvas” to place text, images and shapes freely.</s-paragraph>
          </>
        );
    }
  })();

  const proof = BLOCK_PROOF[block.type];
  return (
    <s-stack gap="base">
      {proof && (
        <s-banner tone="success">
          <s-text>{proof}</s-text>
        </s-banner>
      )}
      {block.type === "upsell" && (block.layout === "carousel" || block.limit > 1) && <Note tone="warning">{UPSELL_WARNING}</Note>}
      {fields && (
        <Card title="Content" part={block.id}>
          {fields}
        </Card>
      )}
      <Card title="Layer">
        <Text label="Name in the list (only you see it)" value={str("name")} placeholder="" onChange={(v) => set("name", v.trim() ? v : undefined)} />
        <VisibilityFields value={block.visibility} currency={currency} onChange={(v) => set("visibility", v)} />
      </Card>
    </s-stack>
  );
}

function VisibilityFields({ value, currency, onChange }: { value: Visibility | undefined; currency: string; onChange: (v: Visibility | undefined) => void }) {
  const v = value ?? {};
  const set = (patch: Partial<Visibility>) => {
    const next: Visibility = { ...v, ...patch };
    if (next.device === "all") delete next.device;
    if (!next.minSubtotal) delete next.minSubtotal;
    if (!next.maxSubtotal) delete next.maxSubtotal;
    onChange(Object.keys(next).length ? next : undefined);
  };
  return (
    <s-stack gap="base">
      <Choice
        label="Show on"
        value={v.device ?? "all"}
        options={[
          { value: "all", label: "All" },
          { value: "mobile", label: "Phones" },
          { value: "desktop", label: "Desktop" },
        ]}
        onChange={(device) => set({ device })}
      />
      <Pair>
        <Money label="Only from subtotal" value={v.minSubtotal} currency={currency} details="0 = no minimum." onChange={(minSubtotal) => set({ minSubtotal })} />
        <Money label="Only up to subtotal" value={v.maxSubtotal} currency={currency} details="0 = no maximum." onChange={(maxSubtotal) => set({ maxSubtotal })} />
      </Pair>
    </s-stack>
  );
}

// ---------------------------------------------------------------------------
// Design: box, text styles and colors per block
// ---------------------------------------------------------------------------

/** Text style slots a block has: [field, label, preview part suffix]. */
const TEXT_SLOTS: Partial<Record<Block["type"], [string, string][]>> = {
  announcement: [["style", "Message text"]],
  rewards: [["textStyle", "Progress text"]],
  gift: [["titleStyle", "Title"]],
  items: [
    ["titleStyle", "Product title"],
    ["variantStyle", "Variant"],
    ["priceStyle", "Price"],
    ["vendorStyle", "Vendor"],
  ],
  upsell: [["titleStyle", "Title"]],
  savings: [["style", "Text"]],
  totals: [
    ["labelStyle", "Labels"],
    ["valueStyle", "Amounts"],
  ],
  checkout: [["style", "Button text"]],
  trust: [
    ["titleStyle", "Badge title"],
    ["textStyle", "Badge text"],
  ],
  banner: [
    ["titleStyle", "Title"],
    ["textStyle", "Text"],
  ],
  countdown: [["style", "Text"]],
  text: [["style", "Text"]],
  button: [["style", "Label"]],
};

/** Color fields a block has: [field, label]. */
/** Blocks with nothing to design (a spacer is only its height, in Customize): no Design popup. */
export const NO_DESIGN = new Set<Block["type"]>(["spacer"]);

const COLOR_SLOTS: Partial<Record<Block["type"], [string, string][]>> = {
  rewards: [
    ["barColor", "Bar fill"],
    ["trackColor", "Bar track"],
  ],
  gift: [
    ["buttonColor", "Button colour"],
    ["buttonText", "Button text"],
  ],
  items: [
    ["badgeBackground", "Savings badge"],
    ["badgeText", "Savings badge text"],
  ],
  upsell: [
    ["cardBackground", "Card background"],
    ["buttonColor", "Button colour"],
    ["buttonText", "Button text"],
  ],
  addon: [["accent", "Switch / button"]],
  discount: [
    ["buttonColor", "Button colour"],
    ["buttonText", "Button text"],
  ],
  savings: [["amountColor", "Amount"]],
  checkout: [
    ["background", "Button colour"],
    ["color", "Button text"],
  ],
  trust: [["iconColor", "Icons"]],
  button: [
    ["background", "Button colour"],
    ["color", "Label"],
  ],
  divider: [["color", "Line"]],
  canvas: [["background", "Background"]],
};

/**
 * Box fields that repeat a block's Look card or do nothing for it (user, 2026-12-26:
 * only relevant fields, nothing twice). "all" = no Box card.
 */
const BOX_OMIT: Partial<Record<Block["type"], BoxKey[] | "all">> = {
  spacer: "all", // its height is the whole block
  divider: ["background", "gradient", "padding", "radius", "borderWidth", "borderColor", "shadow", "borderBottomOnly"], // a line: only the space around it
  checkout: ["radius"], // Look → Corner radius rounds the button itself
  canvas: ["background"], // Look → Background
  button: ["background", "gradient"], // Look → Button colours the button; a box colour would only fill the strip behind it
};
/**
 * Colour slots that repeat a text card's own Color (the button's text colour): the colour
 * sits with the rest of that text's styling, not in the Look card (user, 2026-12-26).
 */
const COLOR_IN_TEXT: Partial<Record<Block["type"], string[]>> = {
  checkout: ["color"],
  button: ["color"],
};
/** What the Look card is about, when it's one thing. */
const LOOK_TITLE: Partial<Record<Block["type"], string>> = { checkout: "Button", button: "Button" };

export function BlockDesign({ block, onChange }: { block: Block; onChange: (block: Block) => void }) {
  const b = block as unknown as Any;
  const set = (key: string, value: unknown) => {
    const copy = { ...b, [key]: value };
    if (value === undefined) delete copy[key];
    onChange(copy as unknown as Block);
  };
  const texts = TEXT_SLOTS[block.type] ?? [];
  // A colour that lives in a text card shows here only while it still has a value (so it can be cleared).
  const colors = (COLOR_SLOTS[block.type] ?? []).filter(([key]) => !COLOR_IN_TEXT[block.type]?.includes(key) || b[key] !== undefined);

  const specific = (() => {
    switch (block.type) {
      case "rewards":
        return (
          <>
            <Slider label="Bar height" value={block.barHeight} min={2} max={16} fallback={6} onChange={(v) => set("barHeight", v)} />
            <Choice
              label="Goal icons"
              value={block.iconStyle ?? "filled"}
              options={[
                { value: "filled", label: "Filled" },
                { value: "outline", label: "Outline" },
                { value: "plain", label: "Plain" },
              ]}
              onChange={(v) => set("iconStyle", v)}
            />
          </>
        );
      case "items":
        return (
          <>
            <Slider label="Image size" value={block.imageSize} min={48} max={140} onChange={(v) => set("imageSize", v)} />
            <Slider label="Image width ÷ height" value={block.imageRatio} min={0.6} max={1.5} step={0.05} unit="" fallback={1} onChange={(v) => set("imageRatio", v)} />
          </>
        );
      case "checkout":
        return (
          <Pair>
            <Slider label="Height" value={block.height} min={40} max={72} onChange={(v) => set("height", v)} />
            <Slider label="Corner radius" value={block.radius} min={0} max={36} fallback={8} onChange={(v) => set("radius", v)} />
          </Pair>
        );
      case "payments":
        return (
          <>
            <Slider label="Icon size" value={block.size} min={18} max={48} onChange={(v) => set("size", v)} />
            <Choice
              label="Align"
              value={block.align}
              options={[
                { value: "left", label: "Left" },
                { value: "center", label: "Center" },
                { value: "right", label: "Right" },
              ]}
              onChange={(v) => set("align", v)}
            />
            <Toggle label="Grayscale" checked={block.grayscale} onChange={(v) => set("grayscale", v)} />
          </>
        );
      case "divider":
        return <Slider label="Thickness" value={block.thickness} min={1} max={6} onChange={(v) => set("thickness", v)} />;
      case "button":
        // Filled / outline / text sits with the button's colours.
        return (
          <Choice
            label="Style"
            value={block.variant}
            options={[
              { value: "filled", label: "Filled" },
              { value: "outline", label: "Outline" },
              { value: "text", label: "Text" },
            ]}
            onChange={(v) => set("variant", v)}
          />
        );
      default:
        return null;
    }
  })();

  return (
    <s-stack gap="base">
      {(specific || colors.length > 0) && (
        <Card title={LOOK_TITLE[block.type] ?? "Look"} part={block.id}>
          {specific}
          {colors.length > 0 && (
            <div className="pvc-colors">
              {colors.map(([key, label]) => (
                <ColorInput key={key} label={label} value={b[key] as string | undefined} onChange={(v) => set(key, v)} />
              ))}
            </div>
          )}
        </Card>
      )}
      {texts.map(([key, label]) => (
        <Card key={key} title={label} part={block.id}>
          <TextStyleFields value={b[key] as TextStyle | undefined} onChange={(v) => set(key, v)} />
        </Card>
      ))}
      {(BOX_OMIT[block.type] !== "all" || block.box) && (
        <Card title={block.type === "divider" ? "Space around" : "Box"} part={block.id}>
          <BoxFields value={block.box} omit={BOX_OMIT[block.type] === "all" ? [] : (BOX_OMIT[block.type] as BoxKey[] | undefined)} onChange={(v) => set("box", v)} />
        </Card>
      )}
    </s-stack>
  );
}

// ---------------------------------------------------------------------------
// Header
// ---------------------------------------------------------------------------

export function HeaderContent({ header, onChange }: { header: Header; onChange: (header: Header) => void }) {
  const set = <K extends keyof Header>(key: K, value: Header[K]) => onChange({ ...header, [key]: value });
  return (
    <Card title="Header" part="header">
      <Text label="Title" value={header.title} onChange={(v) => set("title", v)} />
      <Text label="Sub line (optional)" value={header.subtitle} placeholder="Free returns for 30 days" onChange={(v) => set("subtitle", v || undefined)} />
      <Choice
        label="Item count"
        value={header.count}
        options={[
          { value: "pill", label: "Pill" },
          { value: "brackets", label: "(3)" },
          { value: "text", label: "Text" },
          { value: "none", label: "Hidden" },
        ]}
        onChange={(v) => set("count", v)}
      />
      {header.count === "text" && <Text label="Count text" value={header.countText} details="{count}: the number of items." onChange={(v) => set("countText", v)} />}
      <Choice
        label="Close button"
        value={header.close}
        options={[
          { value: "plain", label: "Plain ×" },
          { value: "circle", label: "Circle" },
          { value: "square", label: "Square" },
          { value: "text", label: "Text" },
        ]}
        onChange={(v) => set("close", v)}
      />
      {header.close === "text" && <Text label="Close text" value={header.closeText} onChange={(v) => set("closeText", v)} />}
    </Card>
  );
}

export function HeaderDesign({ header, onChange }: { header: Header; onChange: (header: Header) => void }) {
  const set = <K extends keyof Header>(key: K, value: Header[K]) => onChange({ ...header, [key]: value });
  return (
    <s-stack gap="base">
      <Card title="Layout" part="header">
        <Choice
          label="Align"
          value={header.align}
          options={[
            { value: "left", label: "Left" },
            { value: "center", label: "Center" },
          ]}
          onChange={(v) => set("align", v)}
        />
        <Toggle label="Line under the header" checked={header.divider} onChange={(v) => set("divider", v)} />
      </Card>
      <Card title="Title" part="header">
        <TextStyleFields value={header.titleStyle} showAlign={false} onChange={(v) => set("titleStyle", v)} />
      </Card>
      <Card title="Sub line" part="header">
        <TextStyleFields value={header.subtitleStyle} showAlign={false} onChange={(v) => set("subtitleStyle", v)} />
      </Card>
      <Card title="Box" part="header">
        {/* "Line under the header" above draws that line: no second "Bottom border only" (2026-12-27). */}
        <BoxFields value={header.box} omit={["borderBottomOnly"]} onChange={(v) => set("box", v)} />
      </Card>
    </s-stack>
  );
}
