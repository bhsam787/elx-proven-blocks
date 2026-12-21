/** The bundle widget's classes and variables for the CSS editor's autocomplete. */
import type { CssVocabulary } from "../../css/CssCodeEditor";
import { CSS } from "../../../packages/bundle-renderer/src/styles";
import { bundlePartInfo } from "../style";

const MAIN = ["title", "opt", "name", "sub", "now", "was", "save", "badge", "img", "total", "btn", "row", "card"];

const VARIABLE_INFO: Record<string, string> = {
  "--elx-accent": "Accent (selected pack, button)",
  "--elx-text": "Text colour",
  "--elx-bg": "Bundle background",
  "--elx-card": "Card background",
  "--elx-sel": "Selected card background",
  "--elx-line": "Lines and borders",
  "--elx-r": "Corner radius",
  "--elx-save": "Saving colour",
  "--elx-on": "Text on the accent",
  "--elx-gap": "Space between cards",
};

export function bundleCssVocabulary(): CssVocabulary {
  const classes = [...new Set(CSS.match(/\.elx-bd(?:__[a-z0-9-]+)?/g) ?? [])].sort();
  const parts = [
    { selector: ".elx-bd", label: "Whole bundle" },
    ...MAIN.map((name) => `.elx-bd__${name}`)
      .filter((selector) => classes.includes(selector))
      .map((selector) => ({ selector, label: bundlePartInfo(selector).label })),
  ];
  const variables = [...new Set(CSS.match(/--elx-[a-z0-9-]+/g) ?? [])].sort().map((name) => ({ name, info: VARIABLE_INFO[name] ?? "Bundle variable" }));
  return { parts, classes, variables };
}
