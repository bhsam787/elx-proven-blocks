// QA: the first paint the app prepares when it publishes (app/preview/prepare.server.js)
// and the size limit of a section's metafield.
//   npx tsx --test scripts/qa/prepare.test.ts
import { equal, match, ok } from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { prepareHtml, withHtml } from "../../app/preview/prepare.server.js";
import { listBlocks, previewDocument, sampleContext } from "../../app/preview/renderer.server.js";
import { fitJson } from "../../app/services/section-metafields.server";

const defsDir = new URL("../../app/widgets/defs/", import.meta.url);
const types = readdirSync(defsDir).map((file) => file.replace(/\.json$/, ""));
const defaultSettings = (type: string): Record<string, unknown> => {
  const { settings } = JSON.parse(readFileSync(new URL(`${type}.json`, defsDir), "utf8")) as { settings: { id?: string; default?: unknown }[] };
  return Object.fromEntries(settings.filter((def) => def.id).map((def) => [def.id, def.default ?? ""]));
};

test("money and page values are left to the block as tokens", () => {
  const html = prepareHtml("announcement-bar", { ...defaultSettings("announcement-bar"), text_1: "Over {amount}", amount: 75 })!;
  match(html, /Over \[\[\$7500\]\]/);
  match(html, /^class="ps ps-js [^"]*ps-bar/);
});

test("a section that can't differ on the page says so; one that reads the page doesn't", () => {
  match(prepareHtml("store-rating", { score: "4.8" })!, /data-ps-ok="1"/);
  // No score: the merchant's preview shows a note there, so the browser has to check.
  ok(!prepareHtml("store-rating", { score: "" })!.includes("data-ps-ok"));
});

test("attributes are escaped", () => match(prepareHtml("store-rating", { score: "4", accent_color: '"><script>' })!, /&quot;&gt;&lt;script&gt;/));

test("a renderer that fails never stops a publish", (t) => {
  const log = t.mock.method(console, "error", () => {});
  const copy = { s: null as unknown as Record<string, unknown> };
  equal(withHtml("store-rating", copy), copy);
  equal(log.mock.callCount(), 1);
});

test("every section's default settings can be prepared", (t) => {
  const log = t.mock.method(console, "error", () => {});
  for (const type of types) ok(prepareHtml(type, defaultSettings(type)), `${type}: nothing prepared`);
  equal(log.mock.callCount(), 0, log.mock.calls.map((call) => String(call.arguments[0])).join("\n"));
});

test("a section that is too big loses its translations' HTML first, then all HTML, then isn't published", (t) => {
  t.mock.method(console, "warn", () => {});
  t.mock.method(console, "error", () => {});
  const fit = (s: number, h: number, hl: number) => {
    const copy = { s: "s".repeat(s), h: "h".repeat(h), hl: { de: "d".repeat(hl) } };
    const json = fitJson("Section X", copy, [copy]);
    return json && Object.keys(JSON.parse(json)).join();
  };
  equal(fit(1e3, 1e3, 1e3), "s,h,hl");
  equal(fit(1e3, 1e3, 13e4), "s,h");
  equal(fit(1e3, 13e4, 1e3), "s");
  equal(fit(13e4, 1, 1), null);
});

test("Shopify's comments around snippets stay out of the markup and never break the data", async () => {
  const comment = /<!-- (?:BEGIN|END) app[^>]*-->/g; // the preview prints them like a store does
  for (const { handle } of listBlocks()) {
    const page = await previewDocument(handle, { stage: "bare", context: sampleContext(), interactive: true });
    const [, root, body, json] = /(<div id="ps-[^>]*>)([\s\S]*?)<script type="application\/json" data-ps-data>([\s\S]*?)<\/script>/.exec(page) ?? [];
    if (!json) continue; // printed complete, no data needed
    ok(!comment.test(root + body), `${handle}: a comment in the markup`);
    comment.lastIndex = 0;
    const data = JSON.parse(json.replace(comment, "")) as { type: string; live: string[]; s: object };
    equal(data.type, handle);
    ok(!data.live.some((value) => /BEGIN app|END app/.test(value)), `${handle}: a comment in the live values`);
    ok(Object.keys(data.s).length > 0, `${handle}: no settings`);
  }
});
