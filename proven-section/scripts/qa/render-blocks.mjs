// QA: renders every section type (or the ones named) through the one app
// block (blocks/proven-section.liquid) at desktop and phone width, saves
// screenshots to scripts/qa/out, and reports console errors and horizontal
// overflow.   node scripts/qa/render-blocks.mjs [type...]
// INTERACTIVE=0         the static preview (default: the interactive demo store)
// CHROMIUM=/path/to/chrome-headless-shell   a Chromium binary for Playwright
// PS_EXTRA_DIRS=/dir    section types not in the extension yet (docs/SECTION_CONTRACT.md)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { listBlocks, previewDocument, sampleContext } from "../../app/preview/renderer.server.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(here, "out");
fs.mkdirSync(out, { recursive: true });
const stages = JSON.parse(fs.readFileSync(path.join(here, "../../app/sections/stages.json"), "utf8"));
const only = process.argv.slice(2);
const blocks = listBlocks().filter((b) => !only.length || only.includes(b.handle));

const browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
let problems = 0;
for (const { handle } of blocks) {
  const assetBase = `file://${path.resolve(here, "../../public")}/`;
  const interactive = process.env.INTERACTIVE !== "0";
  const html = await previewDocument(handle, { stage: stages[handle] ?? "bare", highlight: false, assetBase, context: sampleContext(), interactive });
  const file = path.join(out, `${handle}.html`);
  fs.writeFileSync(file, html);
  for (const [label, width] of [["desktop", 1280], ["mobile", 390]]) {
    const page = await browser.newPage({ viewport: { width, height: 900 }, deviceScaleFactor: 1 });
    const errors = [];
    page.on("console", (msg) => msg.type() === "error" && errors.push(msg.text()));
    page.on("pageerror", (err) => errors.push(err.message));
    await page.goto(`file://${file}`, { waitUntil: "load" });
    await page.waitForTimeout(400);
    // JS section types must have mounted (ps-core.js + ps-<type>.js); "done" ones need no script.
    const unmounted = await page.evaluate(() => document.querySelectorAll(".ps-js[data-ps-type]:not([data-ps-mounted], [data-ps-ok=done])").length);
    if (unmounted) errors.push(`${unmounted} JS section(s) not mounted`);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    const block = await page.$(".ps");
    // A section that hides itself (e.g. a rule not met) is reported, not a crash.
    const hidden = block ? !(await block.isVisible()) : false;
    if (hidden) errors.push("section is hidden");
    const target = block && !hidden ? block : page;
    await target.screenshot({ path: path.join(out, `${handle}-${label}.png`) });
    await page.screenshot({ path: path.join(out, `${handle}-${label}-page.png`), fullPage: true });
    const issues = [...errors, ...(overflow > 1 ? [`horizontal overflow ${overflow}px`] : []), ...(block ? [] : ["no .ps root"])];
    if (issues.length) problems += 1;
    console.log(`${issues.length ? "✗" : "✓"} ${handle} ${label}${issues.length ? ": " + issues.join(" | ") : ""}`);
    await page.close();
  }
}
await browser.close();
console.log(problems ? `${problems} problem(s)` : "all clean");
