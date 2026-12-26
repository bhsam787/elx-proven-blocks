/** Design tab: layout picker, colours, prices and the add button. Blank colours = the theme's look. */
import type { ReactNode } from "react";
import { DesignPanel, type DesignPart, type DesignScope } from "../widgets/DesignPanel";
import type { Design } from "../widgets/design";
import type {
  Bundle,
  BundleDesign,
} from "../../packages/bundle-core/src/types";
import { PolarisField, PolarisSelect, PolarisSwitch, Segmented } from "../widgets/polaris";
import { ProofNote } from "./fields";
import { PROOF } from "./lib";
import type { Change } from "./OfferTab";

const LAYOUTS: {
  value: BundleDesign["layout"];
  label: string;
  text: string;
}[] = [
  {
    value: "cards",
    label: "Cards",
    text: "Roomy cards, bigger photos",
  },
  {
    value: "list",
    label: "List",
    text: "Slim rows, one per pack",
  },
  {
    value: "grid",
    label: "Grid",
    text: "Tiles side by side",
  },
  {
    value: "compact",
    label: "Compact",
    text: "Small buttons in a row",
  },
];

const BUTTON_DEFAULT: Record<Bundle["kind"], string> = {
  tiers: "Add to cart",
  set: "Add {qty} items to cart",
  bxgy: "Add {qty} items to cart",
  box: "Add box to cart",
};

/**
 * The Whole-bundle colours. One that styles a single part only (`varOwners`) shows in
 * that part instead, with the part's own words (user, 2026-12-26: a card's border width
 * and its border colour must sit together, not in two places).
 */
function bundleColours(design: BundleDesign, set: (patch: Partial<BundleDesign>, key: string) => void, parts: DesignPart[]) {
  const moved = new Set(parts.flatMap((part) => (part.moved ?? []).map((item) => item.name)));
  const items: { name: string; section: string; inPart: string; field: (label: string) => ReactNode }[] = [
    { name: "--elx-accent", section: "Accent", inPart: "Accent", field: (label) => <Color label={label} value={design.accent} onValue={(accent) => set({ accent }, "accent")} /> },
    { name: "--elx-text", section: "Text", inPart: "Text color", field: (label) => <Color label={label} value={design.text} onValue={(text) => set({ text }, "text")} /> },
    { name: "--elx-bg", section: "Background", inPart: "Background", field: (label) => <Color label={label} value={design.background} onValue={(background) => set({ background }, "bg")} /> },
    { name: "--elx-card", section: "Card background", inPart: "Background", field: (label) => <Color label={label} value={design.cardBackground} onValue={(cardBackground) => set({ cardBackground }, "card")} /> },
    { name: "--elx-sel", section: "Picked card background", inPart: "Background when picked", field: (label) => <Color label={label} value={design.selectedBackground} onValue={(selectedBackground) => set({ selectedBackground }, "selected")} /> },
    { name: "--elx-line", section: "Card borders & lines", inPart: "Border color", field: (label) => <Color label={label} value={design.border} onValue={(border) => set({ border }, "border")} /> },
  ];
  const radius = (label: string) => (
    <PolarisField
      kind="number"
      label={label}
      value={design.radius === undefined ? "" : String(design.radius)}
      min={0}
      max={32}
      placeholder="Theme"
      onValue={(raw) => set({ radius: raw === "" ? undefined : Math.max(0, Math.min(32, Math.round(Number(raw) || 0))) }, "radius")}
    />
  );
  const left = items.filter((item) => !moved.has(item.name));
  return {
    section: (
      <s-stack gap="base">
        <s-text color="subdued">Blank = your theme&apos;s colours.</s-text>
        {left.length > 0 && (
          <div className="pvb-grid2">
            {left.map((item) => (
              <div key={item.name}>{item.field(item.section)}</div>
            ))}
          </div>
        )}
        {!moved.has("--elx-r") && radius("Corner radius (px)")}
      </s-stack>
    ),
    moved: Object.fromEntries([
      // The part passes the name the colour has there (an accent that paints a border is its "Border color").
      ...items.filter((item) => moved.has(item.name)).map((item) => [item.name, (label: string) => item.field(item.name === "--elx-sel" ? item.inPart : label)]),
      ...(moved.has("--elx-r") ? [["--elx-r", () => radius("Corner radius (px)")]] : []),
    ]) as Record<string, (label: string) => ReactNode>,
  };
}

function Color({
  label,
  value,
  onValue,
}: {
  label: string;
  value: string | undefined;
  onValue: (value: string | undefined) => void;
}) {
  return (
    <div className="pvb-color">
      <PolarisField
        kind="color"
        label={label}
        value={value ?? ""}
        placeholder="Theme"
        onValue={(next) => onValue(next || undefined)}
      />
      {value && (
        <s-button
          variant="tertiary"
          icon="undo"
          accessibilityLabel={`Reset ${label} to the theme's`}
          onClick={() => onValue(undefined)}
        />
      )}
    </div>
  );
}

export function DesignTab({
  bundle,
  change,
  thumb,
  parts,
  part,
  onPart,
  onHoverPart,
  device,
  onDevice,
  onScope,
  onOpenCss,
}: {
  /** Which screens the Design panel styles (the preview switch then shows only that device). */
  onScope?: (scope: DesignScope) => void;
  /** Opens the CSS studio (its own page in a full-screen modal). */
  onOpenCss: () => void;
  bundle: Bundle;
  change: Change;
  /** Parts found in the preview, the one open, and the preview's screen (for phone-only styles). */
  parts: DesignPart[];
  part: string | null;
  onPart: (selector: string | null) => void;
  onHoverPart: (selector: string | null) => void;
  device: "desktop" | "phone";
  onDevice: (device: "desktop" | "phone") => void;
  /** A sample bundle in one layout, for the layout tiles. */
  thumb: (layout: BundleDesign["layout"]) => ReactNode;
}) {
  const design = bundle.design;
  const set = (patch: Partial<BundleDesign>, key: string) =>
    change({ ...bundle, design: { ...design, ...patch } }, `design:${key}`);
  const colours = bundleColours(design, set, parts);
  // Layouts, the price per item and the step up only exist for quantity tiers.
  const tiers = bundle.kind === "tiers";
  const ownButton = bundle.kind === "box" || design.addButton === "own";
  return (
    <>
      {tiers && (
        <s-section heading="Layout">
          <div className="pvb-layouts" role="radiogroup" aria-label="Layout">
            {LAYOUTS.map((layout) => (
              <button
                key={layout.value}
                type="button"
                role="radio"
                aria-checked={design.layout === layout.value}
                className="pvb-layout"
                onClick={() => set({ layout: layout.value }, "layout")}
              >
                <span className="pvb-layout__stage" aria-hidden="true">
                  <span className="pvb-layout__shot">{thumb(layout.value)}</span>
                </span>
                <span className="pvb-layout__info">
                  <span className="pvb-layout__name">{layout.label}</span>
                  <span className="pvb-layout__text">{layout.text}</span>
                </span>
              </button>
            ))}
          </div>
          {design.layout === "compact" && (
            <ProofNote tone="caution">
              Compact shows only the name and price of each pack (no photo,
              subtitle, gift or free-shipping note). Every pack stays visible: a
              quantity dropdown lost in our tests.
            </ProofNote>
          )}
        </s-section>
      )}

      <s-section heading="Prices">
        <s-stack gap="base">
          <Segmented
            label="Show the saving as"
            value={design.savingAs}
            onValue={(value) =>
              set({ savingAs: value as BundleDesign["savingAs"] }, "saving")
            }
            options={[
              { value: "money", label: "Money (−$5)" },
              { value: "percent", label: "Percent (−20%)" },
            ]}
          />
          {design.savingAs === "money" && (
            <ProofNote>{PROOF.savingMoney}</ProofNote>
          )}
          {tiers && (
            <>
              <PolarisSwitch
                label="Price per item"
                checked={design.showUnitPrice}
                onValue={(on) => set({ showUnitPrice: on }, "unit")}
              />
              {design.showUnitPrice && (
                <>
                  <PolarisField
                    label="Unit word"
                    value={design.unitLabel ?? ""}
                    placeholder="each"
                    details="“each”, “per pair”, “per portion”, “a day”…"
                    onValue={(unitLabel) =>
                      set({ unitLabel: unitLabel || undefined }, "unitLabel")
                    }
                  />
                  <ProofNote>{PROOF.unitPrice}</ProofNote>
                </>
              )}
              <PolarisSwitch
                label="Show the small step up on bigger packs"
                details="Bigger packs show “+$8 for 3” instead of their saving."
                checked={Boolean(design.showUpgrade)}
                onValue={(on) =>
                  set({ showUpgrade: on || undefined }, "upgrade")
                }
              />
              {design.showUpgrade && <ProofNote>{PROOF.upward}</ProofNote>}
            </>
          )}
          <PolarisSwitch
            label="Crossed-out full price"
            checked={design.showCompareAt}
            onValue={(on) => set({ showCompareAt: on }, "compare")}
          />
          <PolarisSwitch
            label="Photos"
            checked={design.showImages}
            onValue={(on) => set({ showImages: on }, "images")}
          />
          <PolarisSwitch
            label="Total line above the button"
            checked={design.showTotal}
            onValue={(on) => set({ showTotal: on }, "total")}
          />
          {design.showTotal && <ProofNote>{PROOF.total}</ProofNote>}
        </s-stack>
      </s-section>

      <s-section heading="Add to cart">
        <s-stack gap="base">
          {bundle.kind === "box" ? (
            <s-text color="subdued">
              A box has its own button: the theme&apos;s Add to cart button only knows the one product of the page. It takes your theme&apos;s
              button style, so it looks like part of your store.
            </s-text>
          ) : (
            <PolarisSelect
              label="Button"
              value={design.addButton}
              options={[
                { value: "theme", label: "Your theme's Add to cart button" },
                { value: "own", label: "The bundle's own button" },
              ]}
              details={
                ownButton
                  ? "The bundle shows a second button in your theme's button style. Pages without an Add to cart button always show it."
                  : `${tiers ? "Your theme's button adds the pack the shopper picks." : "Shoppers choose “Just this item” or the offer, and your theme's button adds it."} Put the bundle right above that button. Pages without one show the bundle's own.`
              }
              onValue={(value) =>
                set({ addButton: value as BundleDesign["addButton"], ownPicked: value === "own" || undefined }, "button")
              }
            />
          )}
          {!tiers && !ownButton && (
            <div className="pvb-grid2">
              <PolarisField
                label="Choice 1: the product alone"
                value={bundle.copy.single ?? ""}
                placeholder="Just this item"
                onValue={(single) => change({ ...bundle, copy: { ...bundle.copy, single: single || undefined } }, "copy:single")}
              />
              <PolarisField
                label="Choice 2: the offer"
                value={bundle.copy.full ?? ""}
                placeholder={bundle.kind === "set" ? "The full set" : `Buy ${bundle.bxgy?.buy.qty ?? 1}, Get ${bundle.bxgy?.get.qty ?? 1}`}
                onValue={(full) => change({ ...bundle, copy: { ...bundle.copy, full: full || undefined } }, "copy:full")}
              />
            </div>
          )}
          {ownButton && (
            <PolarisField
              label="Button label"
              value={design.buttonLabel ?? ""}
              placeholder={BUTTON_DEFAULT[bundle.kind]}
              details={`${bundle.kind === "box" ? "Shown once the box is ready (before that it says how many to pick). " : ""}Tokens: {qty} items, {total} price.`}
              onValue={(buttonLabel) =>
                set({ buttonLabel: buttonLabel || undefined }, "buttonLabel")
              }
            />
          )}
        </s-stack>
      </s-section>

      <DesignPanel
        noun="bundle"
        ownStyleTitle="Bundle colours"
        design={(design.style ?? {}) as Design}
        parts={parts}
        selected={part}
        onSelect={onPart}
        onHover={onHoverPart}
        device={device === "phone" ? "mobile" : "desktop"}
        onDevice={(next) => onDevice(next === "mobile" ? "phone" : "desktop")}
        onScope={onScope}
        hideRoot={["accent", "text", "muted", "line", "bg", "radius"]}
        varControls={colours.moved}
        sectionFields={colours.section}
        onChange={(next, label, key) => {
          const style = { ...(next.root && Object.keys(next.root).length ? { root: next.root } : {}), ...(next.parts && Object.keys(next.parts).length ? { parts: next.parts } : {}) };
          change({ ...bundle, design: { ...design, style: Object.keys(style).length ? (style as BundleDesign["style"]) : undefined } }, `style:${key}|${label}`);
        }}
      />
      <s-section heading="Custom CSS">
        <s-stack gap="base">
          <s-paragraph color="subdued">
            For anything the controls above don&apos;t cover. The CSS studio shows your product page with this bundle: click any part to get its
            selector, with autocomplete for the bundle&apos;s classes and colours. It only styles this bundle.
          </s-paragraph>
          <s-stack direction="inline" gap="small-200" alignItems="center">
            <s-button icon="code" onClick={onOpenCss}>
              {design.customCss?.trim() ? "Edit custom CSS" : "Open the CSS studio"}
            </s-button>
            {design.customCss?.trim() && <s-badge tone="info">In use</s-badge>}
          </s-stack>
        </s-stack>
      </s-section>
    </>
  );
}
