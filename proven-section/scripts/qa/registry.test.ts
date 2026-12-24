// QA: every section type is registered everywhere it has to be (the list in
// docs/SECTION_CONTRACT.md), and nothing points at a type that doesn't exist.
//   npx tsx --test scripts/qa/registry.test.ts
import { deepEqual, ok } from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { TYPE_CATEGORIES } from "../../app/sections/categories";
import { isPopular, SECTIONS } from "../../app/sections/catalog";
import { proofFor } from "../../app/sections/proof";
import { researchFor } from "../../app/sections/research";
import { WHAT } from "../../app/sections/what";
import stages from "../../app/sections/stages.json";

const read = (file: string) => readFileSync(new URL(`../../${file}`, import.meta.url), "utf8");
const has = (file: string) => existsSync(new URL(`../../${file}`, import.meta.url));
/** The keys of an object literal, or the strings of a Set, in a source file (not every map is exported). */
const keysOf = (file: string, name: string) => {
  const [, open, body] = new RegExp(`const ${name}\\b[^=]*= (\\{|new Set\\(\\[)([\\s\\S]*?)(?:\\};|\\]\\);)`).exec(read(file)) ?? [];
  ok(body, `${name} not found in ${file}`);
  const names = open === "{" ? /(?:^|[{,])\s*"?([a-z][a-z0-9-]*)"?:/gm : /"([^"]+)"/g;
  return [...body.replace(/\/\/.*$/gm, "").matchAll(names)].map((match) => match[1]);
};
const ids = SECTIONS.map((section) => section.id).sort();
const missing = (known: string[]) => ids.filter((id) => !known.includes(id));
const unknown = (known: string[]) => known.filter((id) => !ids.includes(id));

test("every section has its settings, code prefix, stage and one-line description", () => {
  const lists = {
    defs: readdirSync(new URL("../../app/widgets/defs", import.meta.url)).map((file) => file.replace(/\.json$/, "")),
    prefix: keysOf("app/widgets/registry.ts", "CODE_PREFIX"),
    stages: Object.keys(stages),
    // Popular sections use their tagline when they have none.
    what: [...Object.keys(WHAT), ...ids.filter((id) => !WHAT[id] && SECTIONS.some((section) => section.id === id && isPopular(section)))],
  };
  for (const [name, known] of Object.entries(lists)) deepEqual({ name, missing: missing(known), unknown: unknown(known) }, { name, missing: [], unknown: [] });
  const codes = [...read("app/widgets/registry.ts").matchAll(/^ {2}"?[a-z][\w-]*"?: "([A-Z]{3})"/gm)].map((match) => match[1]);
  deepEqual(codes.length, new Set(codes).size, "two sections share a code prefix");
});

test("every section has its storefront files", () => {
  for (const id of ids)
    for (const file of [`ps-${id}.js`, `ps-${id}.css`]) {
      ok(has(`packages/sections/${file}`), `${file} is missing`);
      ok(has(`extensions/proven-sections/assets/${file}`), `${file} isn't built: npm run build:sections`);
    }
});

test("each proven section is in exactly one category and has proof; each popular one has research", () => {
  const listed = TYPE_CATEGORIES.flatMap((category) => category.ids);
  deepEqual([...listed].sort(), SECTIONS.filter((section) => !isPopular(section)).map((section) => section.id).sort());
  for (const section of SECTIONS) ok(isPopular(section) ? researchFor(section.id) : proofFor(section.id).wins > 0, `${section.id}: no evidence`);
});

test("the other per-section maps only name real sections", () => {
  const maps = [
    ["app/sections/pages.ts", "FIT"],
    ["app/sections/pages.ts", "CONTENT_PAGE"],
    ["app/sections/spots.js", "PRODUCT_SPOT"],
    ["app/sections/spots.js", "OWN_PAGE"],
    ["app/sections/spots.js", "HOME_SPOT"],
    ["app/widgets/placement.ts", "REQUIRED_PAGES"],
  ];
  for (const [file, name] of maps) deepEqual({ name, unknown: unknown(keysOf(file, name)) }, { name, unknown: [] });
});

test("Liquid: no { or } inside a string in {{ }} (Shopify refuses it, liquidjs doesn't)", () => {
  const dir = new URL("../../extensions/proven-sections/", import.meta.url);
  for (const folder of ["blocks/", "snippets/"])
    for (const file of readdirSync(new URL(folder, dir))) {
      const source = readFileSync(new URL(folder + file, dir), "utf8");
      const bad = [...source.matchAll(/\{\{((?:'[^']*'|"[^"]*"|[^'"}])*)\}\}/g)].filter(([, code]) => /'[^']*[{}][^']*'|"[^"]*[{}][^"]*"/.test(code));
      deepEqual(bad.map(([tag]) => tag), [], file);
    }
});
