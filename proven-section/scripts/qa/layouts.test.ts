// QA: changing layouts never undoes the merchant's work.
//   npx tsx --test scripts/qa/layouts.test.ts
import { deepEqual, equal } from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { defaultSettings, registerDefs, type Settings } from "../../app/widgets/settingDefs";
import { applyTemplate, currentLayout, designsFor } from "../../app/widgets/templates";

const dir = new URL("../../app/widgets/defs/", import.meta.url);
const types = readdirSync(dir).map((file) => file.replace(/\.json$/, ""));
for (const type of types) registerDefs(type, JSON.parse(readFileSync(new URL(`${type}.json`, dir), "utf8")).settings);

test("a layout change keeps everything the merchant changed", () => {
  for (const type of types) {
    const defaults = defaultSettings(type);
    const designs = designsFor(type, defaults);
    if (designs.length < 2) continue;
    // Untouched: every layout gives its own values, and Original gives the defaults back.
    let now: Settings = defaults;
    for (const design of [...designs.slice(1), designs[0]]) {
      now = applyTemplate(now, design, designs);
      equal(currentLayout(now, designs)?.id, design.id);
      for (const [key, value] of Object.entries(design.settings)) if (key in defaults) deepEqual(now[key], value, `${type} ${design.name} ${key}`);
    }
    deepEqual(now, defaults, type);
    // Changed: all of it stays, whatever layout is picked.
    const mine: Settings = { ...defaults, __design: { root: { bg: "#123456" } } };
    for (const [key, value] of Object.entries(defaults)) if (key !== "look") mine[key] = typeof value === "string" ? "my-own-value" : typeof value === "number" ? value + 0.123 : value;
    now = mine;
    for (const design of designs) {
      now = applyTemplate(now, design, designs);
      for (const key of Object.keys(mine)) if (key !== "look" && typeof mine[key] !== "boolean") deepEqual(now[key], mine[key], `${type} ${design.name} ${key}`);
    }
  }
});

test("one own text is enough: no other text, icon or photo changes", () => {
  const defaults = defaultSettings("announcement-bar");
  const designs = designsFor("announcement-bar", defaults);
  const next = applyTemplate({ ...defaults, text_3: "Mine" }, designs[1], designs);
  deepEqual([next.text_1, next.icon_2, next.text_3, next.look], [defaults.text_1, defaults.icon_2, "Mine", designs[1].settings.look]);
});
