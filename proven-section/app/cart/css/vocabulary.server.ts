import type { CssVocabulary } from "../../css/CssCodeEditor";
import type { CartDesign } from "../../../packages/cart-core/src/types";
import { defaultDesign } from "../../../packages/cart-core/src/blocks";
import { drawerCss } from "../../../packages/cart-renderer/src/styles";

/** Main parts in plain words (shown first in autocomplete). */
const PARTS: { selector: string; label: string }[] = [
  { selector: ".elx", label: "Whole drawer" },
  { selector: ".elx-drawer", label: "Drawer panel" },
  { selector: ".elx-header", label: "Header" },
  { selector: ".elx-body", label: "Scrolling body" },
  { selector: ".elx-footer", label: "Sticky footer" },
  { selector: ".elx-b", label: "Any block" },
  { selector: ".elx-btn", label: "Buttons" },
  { selector: ".elx-card", label: "Product cards" },
  { selector: ".elx-cv", label: "Canvas blocks" },
];

const VARIABLE_INFO: Record<string, string> = {
  "--elx-text": "Text color",
  "--elx-muted": "Secondary text color",
  "--elx-bg": "Drawer background",
  "--elx-surface": "Cards and panels",
  "--elx-border": "Lines and borders",
  "--elx-accent": "Buttons, progress, links",
  "--elx-accent-text": "Text on the accent",
  "--elx-sale": "Sale price",
  "--elx-success": "Success color",
  "--elx-radius": "Corner radius",
  "--elx-button-radius": "Button corners",
  "--elx-font": "Font",
  "--elx-width": "Drawer width (desktop)",
};

/** The drawer's classes and variables for the CSS editor's autocomplete. */
export function cartCssVocabulary(design?: CartDesign): CssVocabulary {
  let css = "";
  try {
    css = drawerCss({ ...(design ?? defaultDesign()), customCss: undefined });
  } catch {
    css = drawerCss(defaultDesign());
  }
  const classes = [...new Set(css.match(/\.elx(?:-[a-z0-9_-]+)?/g) ?? [])].filter((name) => !/--$/.test(name)).sort();
  const parts = PARTS.filter((part) => classes.includes(part.selector) || part.selector === ".elx");
  const variables = [...new Set(css.match(/--elx-[a-z0-9-]+/g) ?? [])].sort().map((name) => ({ name, info: VARIABLE_INFO[name] ?? "Drawer variable" }));
  return { parts, classes, variables };
}
