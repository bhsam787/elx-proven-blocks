// QA: renders a section with some settings changed and saves what a merchant would see.
//   node scripts/qa/custom-fields.mjs <type> <name> '<settings JSON>' [look …]
// For each look (default: classic) at 1280 and 390 px: screenshot in scripts/qa/out/fields-<type>-<name>-<look>-<width>.png,
// page errors, sideways overflow, nested links, links without a target. CHROMIUM as in render-blocks.mjs.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { previewDocument, sampleContext } from "../../app/preview/renderer.server.js";
const here = path.dirname(fileURLToPath(import.meta.url));
const [type, name, json, ...looks] = process.argv.slice(2);
const stage = JSON.parse(fs.readFileSync(path.join(here, "../../app/sections/stages.json"), "utf8"))[type] ?? "bare";
const browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
const assetBase = `file://${path.resolve(here, "../../public")}/`;
await Promise.all((looks.length ? looks : ["classic"]).map(async (look) => {
  const html = await previewDocument(type, { stage, highlight: false, assetBase, context: sampleContext(), interactive: true, settings: { ...JSON.parse(json), look } });
  const file = path.join(here, "out", `fields-${type}-${name}-${look}`);
  fs.writeFileSync(`${file}.html`, html);
  for (const width of [1280, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    const issues = [];
    page.on("pageerror", (error) => issues.push(error.message));
    await page.goto(`file://${file}.html`);
    await page.waitForTimeout(700);
    issues.push(...(await page.evaluate(() => {
      const out = [];
      if (document.documentElement.scrollWidth > innerWidth + 1) out.push(`overflow ${document.documentElement.scrollWidth - innerWidth}px`);
      const root = document.querySelector(".ps");
      if (!root) return [...out, "no section"];
      if (!root.offsetHeight) out.push("section has no height");
      if (root.querySelector("a a, button a, a button")) out.push("link or button inside another");
      for (const a of root.querySelectorAll("a[href='']")) out.push(`empty link: ${a.className}`);
      if (/undefined|\[\[|NaN/.test(root.textContent)) out.push("undefined / token in the text");
      return out;
    })));
    const el = await page.$(".ps");
    if (el && (await el.isVisible())) await el.screenshot({ path: `${file}-${width}.png` });
    console.log(`${issues.length ? "✗" : "✓"} ${type} ${name} ${look} ${width}${issues.length ? `: ${issues.join(" | ")}` : ""}`);
    await page.close();
  }
}));
await browser.close();
