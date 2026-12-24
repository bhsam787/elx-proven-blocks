/**
 * The bundle editor's Design tab, like the section editor's: the whole bundle and
 * each of its parts (heading, pack card, price, saving, button…) can be styled one
 * by one, with phone overrides. Stored in `design.style`; compiled here to CSS
 * that goes in front of the merchant's custom CSS (`bakeStyle`), so the storefront
 * widget and every preview only ever see plain CSS.
 */
import type { Bundle, BundleDesign } from "../../packages/bundle-core/src/types";
import { designCss, type Design, type PartKind, type StyleKey } from "../widgets/design";

const PART = /^\.elx-bd__[a-z0-9-]+$/;
/** The bundle's own colour settings set these custom properties (the Whole bundle controls may too). */
const VARS: [StyleKey, string][] = [
  ["accent", "--elx-accent"],
  ["text", "--elx-text"],
  ["line", "--elx-line"],
];

/** The bundle's style as CSS for `scopeCss` (`:root` = the bundle itself). */
export function bundleStyleCss(style: BundleDesign["style"]): string {
  // Parts are repeated 3 times: the widget's own rules go up to 3 classes deep.
  return style ? designCss(style as Design, { part: PART, vars: VARS, repeat: 3 }) : "";
}

/** A design with its style turned into CSS (in front of the custom CSS, which still comes last). */
export function bakeDesign<T extends Partial<BundleDesign>>(design: T): T {
  if (!design?.style) return design;
  const { style, ...rest } = design;
  const css = [bundleStyleCss(style), rest.customCss ?? ""].filter((part) => part.trim()).join("\n");
  return { ...rest, ...(css ? { customCss: css } : {}) } as T;
}

/** The bundle as the storefront gets it: main design and every A/B variant's design baked. */
export function bakeBundle(bundle: Bundle): Bundle {
  const test = bundle.test
    ? {
        ...bundle.test,
        variants: bundle.test.variants.map((variant) =>
          variant.patch.design ? { ...variant, patch: { ...variant.patch, design: bakeDesign(variant.patch.design) } } : variant,
        ),
      }
    : bundle.test;
  return { ...bundle, design: bakeDesign(bundle.design), ...(test ? { test } : {}) };
}

/** The bundle without its per-part style (the editor paints that live into the preview). */
export function withoutStyle(bundle: Bundle): Bundle {
  if (!bundle.design.style) return bundle;
  const { style, ...design } = bundle.design;
  void style;
  return { ...bundle, design };
}

/* ---------- Parts: names and kinds for the Design tab ---------- */

/** Classes that are a helper or a state, never a part worth styling. */
const NOT_A_PART = new Set(["sr", "in", "muted", "w", "x", "root"]);

const PARTS: Record<string, { label: string; kind: PartKind }> = {
  head: { label: "Heading area", kind: "layout" },
  title: { label: "Heading", kind: "text" },
  subhead: { label: "Subheading", kind: "text" },
  tiers: { label: "Pack list", kind: "layout" },
  opt: { label: "Pack card", kind: "box" },
  dot: { label: "Pick circle", kind: "media" },
  img: { label: "Photo", kind: "media" },
  body: { label: "Pack text", kind: "layout" },
  name: { label: "Pack name", kind: "text" },
  sub: { label: "Pack subtitle", kind: "text" },
  price: { label: "Price area", kind: "layout" },
  now: { label: "Price", kind: "text" },
  was: { label: "Crossed-out price", kind: "text" },
  save: { label: "Saving badge", kind: "button" },
  up: { label: "Step-up note", kind: "text" },
  badge: { label: "Badge", kind: "button" },
  chips: { label: "Extras row", kind: "layout" },
  chip: { label: "Extra chip (gift, free shipping)", kind: "button" },
  label: { label: "Small label", kind: "text" },
  rows: { label: "Item list", kind: "layout" },
  row: { label: "Item row", kind: "box" },
  check: { label: "Checkbox", kind: "media" },
  select: { label: "Option picker", kind: "box" },
  field: { label: "Option field", kind: "box" },
  flabel: { label: "Option label", kind: "text" },
  units: { label: "Per-item options", kind: "layout" },
  ugrid: { label: "Per-item grid", kind: "layout" },
  total: { label: "Total line", kind: "box" },
  tl: { label: "Total label", kind: "text" },
  tv: { label: "Total price", kind: "text" },
  btn: { label: "Add button", kind: "button" },
  themebtn: { label: "Theme button note", kind: "text" },
  note: { label: "Message under the button", kind: "text" },
  done: { label: "Done message", kind: "text" },
  addons: { label: "Add-ons", kind: "box" },
  choice: { label: "This item or the offer", kind: "layout" },
  go: { label: "Link to the Add to cart button", kind: "text" },
  offer: { label: "Offer box", kind: "box" },
  side: { label: "Offer side", kind: "layout" },
  k: { label: "Offer text", kind: "text" },
  plus: { label: "Plus sign", kind: "text" },
  tag: { label: "Tag", kind: "button" },
  tabs: { label: "Step tabs", kind: "layout" },
  tab: { label: "Step tab", kind: "button" },
  ladder: { label: "Deal ladder", kind: "box" },
  grid: { label: "Product grid", kind: "layout" },
  card: { label: "Product card", kind: "box" },
  cimg: { label: "Product photo", kind: "media" },
  ctitle: { label: "Product name", kind: "text" },
  cprice: { label: "Product price", kind: "text" },
  cadd: { label: "Add to box button", kind: "button" },
  qty: { label: "Quantity box", kind: "box" },
  qbtn: { label: "Quantity buttons", kind: "button" },
  qn: { label: "Quantity number", kind: "text" },
  tnum: { label: "Step number", kind: "text" },
  sum: { label: "Box summary", kind: "box" },
  prog: { label: "Progress", kind: "layout" },
  bar: { label: "Progress bar", kind: "box" },
  ptext: { label: "Progress text", kind: "text" },
  contents: { label: "Box contents", kind: "layout" },
  box: { label: "Box", kind: "box" },
};

/** The part class of an element ("elx-bd__name"), or null. */
export function bundlePartClass(element: Element): string | null {
  for (const name of element.classList) {
    const match = /^elx-bd__([a-z0-9-]+)$/.exec(name);
    if (match && !NOT_A_PART.has(match[1])) return name;
  }
  return null;
}

export function bundlePartInfo(selector: string): { label: string; kind: PartKind } {
  const suffix = selector.replace(/^\.elx-bd__/, "");
  const known = PARTS[suffix];
  if (known) return known;
  const text = suffix.replace(/-/g, " ");
  return { label: text.charAt(0).toUpperCase() + text.slice(1), kind: "box" };
}
