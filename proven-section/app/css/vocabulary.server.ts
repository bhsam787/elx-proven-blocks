import fs from "node:fs";
import path from "node:path";
import { EXTENSION_DIR, readBlock } from "../preview/renderer.server.js";
import type { CssVocabulary } from "./CssCodeEditor";

const VARIABLES: { name: string; info: string }[] = [
  { name: "--ps-accent", info: "Accent color" },
  { name: "--ps-text", info: "Text color" },
  { name: "--ps-bg", info: "Background color" },
  { name: "--ps-radius", info: "Corner radius" },
  { name: "--ps-line", info: "Border color" },
  { name: "--ps-soft", info: "Soft accent tint" },
  { name: "--ps-muted", info: "Secondary text color" },
];

/** ".ps-delivery__main-text" → "Main text", the root → "Whole section". */
export function labelForClass(selector: string, root: string): string {
  if (selector === root) return "Whole section";
  const words = selector.replace(/^\.ps-[a-z0-9-]+?__/, "").replace(/^\.ps-/, "").replace(/[-_]+/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** Classes, main parts and variables of one section type (for autocomplete). */
export function cssVocabulary(type: string): CssVocabulary & { root: string } {
  const { source, schema } = readBlock(type);
  const css = schema.stylesheet
    ? fs.readFileSync(path.join(EXTENSION_DIR, "assets", schema.stylesheet), "utf8")
    : "";
  const fromCss = css.match(/\.ps-[a-z0-9_-]+/g) ?? [];
  const fromMarkup = (source.match(/\bps-[a-z0-9]+(?:-[a-z0-9]+)*(?:__[a-z0-9-]+)?/g) ?? []).map((c) => `.${c}`);
  const classes = [...new Set([...fromCss, ...fromMarkup])]
    .filter((name) => !/\{|\}/.test(name))
    .sort();
  const rootMatch = source.match(/class="ps (ps-[a-z0-9-]+)/);
  const root = rootMatch ? `.${rootMatch[1]}` : ".ps";
  const parts = classes
    .filter((name) => name === root || (name.includes("__") && !name.includes("--")))
    .map((selector) => ({ selector, label: labelForClass(selector, root) }));
  const variables = [
    ...VARIABLES,
    ...[...new Set(css.match(/--ps-[a-z0-9-]+/g) ?? [])]
      .filter((name) => !VARIABLES.some((item) => item.name === name))
      .map((name) => ({ name, info: "Section variable" })),
  ];
  return { classes, parts, variables, root };
}
