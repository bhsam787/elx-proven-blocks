/** Design tab: layout picker, colours, prices and the add button. Blank colours = the theme's look. */
import type { ReactNode } from "react";
import { DesignPanel, type DesignPart, type DesignScope } from "../widgets/DesignPanel";
import type { Design } from "../widgets/design";
import type {
  Bundle,
  BundleDesign,
} from "../../packages/bundle-core/src/types";
import {
  PolarisField,
  PolarisSelect,
  PolarisSwitch,
  Segmented,
} from "../widgets/SettingsForm";
import { ProofNote } from "./fields";
import { PROOF } from "./lib";
import type { Change } from "./OfferTab";

const LAYOUTS: {
  value: BundleDesign["layout"];
  label: string;
  text: string;
  picture: React.ReactNode;
}[] = [
  {
    value: "cards",
    label: "Cards",
    text: "Roomy cards, bigger photos",
    picture: (
      <svg viewBox="0 0 80 48" aria-hidden="true">
        <rect
          x="4"
          y="8"
          width="22"
          height="32"
          rx="4"
          fill="#fff"
          stroke="#c9c9c9"
        />
        <rect
          x="29"
          y="8"
          width="22"
          height="32"
          rx="4"
          fill="#f1f6fe"
          stroke="#2c8ae8"
          strokeWidth="1.6"
        />
        <rect
          x="54"
          y="8"
          width="22"
          height="32"
          rx="4"
          fill="#fff"
          stroke="#c9c9c9"
        />
        <rect x="33" y="28" width="14" height="4" rx="2" fill="#2c8ae8" />
      </svg>
    ),
  },
  {
    value: "list",
    label: "List",
    text: "Slim rows, one per pack",
    picture: (
      <svg viewBox="0 0 80 48" aria-hidden="true">
        <rect
          x="6"
          y="4"
          width="68"
          height="12"
          rx="3"
          fill="#fff"
          stroke="#c9c9c9"
        />
        <rect
          x="6"
          y="18"
          width="68"
          height="12"
          rx="3"
          fill="#f1f6fe"
          stroke="#2c8ae8"
          strokeWidth="1.6"
        />
        <rect
          x="6"
          y="32"
          width="68"
          height="12"
          rx="3"
          fill="#fff"
          stroke="#c9c9c9"
        />
        <circle cx="13" cy="24" r="2.6" fill="#2c8ae8" />
      </svg>
    ),
  },
  {
    value: "grid",
    label: "Grid",
    text: "Tiles side by side",
    picture: (
      <svg viewBox="0 0 80 48" aria-hidden="true">
        <rect
          x="10"
          y="3"
          width="28"
          height="19"
          rx="3"
          fill="#fff"
          stroke="#c9c9c9"
        />
        <rect
          x="42"
          y="3"
          width="28"
          height="19"
          rx="3"
          fill="#f1f6fe"
          stroke="#2c8ae8"
          strokeWidth="1.6"
        />
        <rect
          x="10"
          y="26"
          width="28"
          height="19"
          rx="3"
          fill="#fff"
          stroke="#c9c9c9"
        />
        <rect
          x="42"
          y="26"
          width="28"
          height="19"
          rx="3"
          fill="#fff"
          stroke="#c9c9c9"
        />
      </svg>
    ),
  },
  {
    value: "compact",
    label: "Compact",
    text: "Small buttons in a row",
    picture: (
      <svg viewBox="0 0 80 48" aria-hidden="true">
        {[8, 20, 32].map((y, index) => (
          <g key={y}>
            <circle
              cx="12"
              cy={y + 3}
              r="3"
              fill={index === 1 ? "#2c8ae8" : "#fff"}
              stroke={index === 1 ? "#2c8ae8" : "#c9c9c9"}
            />
            <rect
              x="20"
              y={y + 1}
              width="36"
              height="4"
              rx="2"
              fill="#c9c9c9"
            />
            <rect
              x="60"
              y={y + 1}
              width="14"
              height="4"
              rx="2"
              fill="#303030"
            />
          </g>
        ))}
      </svg>
    ),
  },
];

const BUTTON_DEFAULT: Record<Bundle["kind"], string> = {
  tiers: "Add to cart",
  set: "Add {qty} items to cart",
  bxgy: "Add {qty} items to cart",
  box: "Add box to cart",
};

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
  /** A sample bundle in one layout, for the layout tiles (else the drawn pictures). */
  thumb?: (layout: BundleDesign["layout"]) => ReactNode;
}) {
  const design = bundle.design;
  const set = (patch: Partial<BundleDesign>, key: string) =>
    change({ ...bundle, design: { ...design, ...patch } }, `design:${key}`);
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
                {thumb ? (
                  <span className="pvb-layout__stage" aria-hidden="true">
                    <span className="pvb-layout__shot">{thumb(layout.value)}</span>
                  </span>
                ) : (
                  layout.picture
                )}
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
        sectionFields={
          <s-stack gap="base">
        <s-text color="subdued">Blank = your theme&apos;s colours.</s-text>
        <div className="pvb-grid2">
          <Color
            label="Accent"
            value={design.accent}
            onValue={(accent) => set({ accent }, "accent")}
          />
          <Color
            label="Text"
            value={design.text}
            onValue={(text) => set({ text }, "text")}
          />
          <Color
            label="Background"
            value={design.background}
            onValue={(background) => set({ background }, "bg")}
          />
          <Color
            label="Card"
            value={design.cardBackground}
            onValue={(cardBackground) => set({ cardBackground }, "card")}
          />
          <Color
            label="Selected card"
            value={design.selectedBackground}
            onValue={(selectedBackground) =>
              set({ selectedBackground }, "selected")
            }
          />
          <Color
            label="Border"
            value={design.border}
            onValue={(border) => set({ border }, "border")}
          />
        </div>
        <PolarisField
          kind="number"
          label="Corner radius (px)"
          value={design.radius === undefined ? "" : String(design.radius)}
          min={0}
          max={32}
          placeholder="Theme"
          onValue={(raw) =>
            set(
              {
                radius:
                  raw === ""
                    ? undefined
                    : Math.max(0, Math.min(32, Math.round(Number(raw) || 0))),
              },
              "radius",
            )
          }
        />
      </s-stack>
        }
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
