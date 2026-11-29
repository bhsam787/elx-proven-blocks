// QA: renders every block (or the ones named) at desktop and phone width,
// saves screenshots to scripts/qa/out, and reports console errors and
// horizontal overflow.   node scripts/qa/render-blocks.mjs [handle...]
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

const browser = await chromium.launch();
let problems = 0;
for (const { handle } of blocks) {
  const assetBase = `file://${path.resolve(here, "../../public")}/`;
  const store = process.env.STORE ?? "fashion";
  const html = await previewDocument(handle, { stage: stages[handle] ?? "bare", highlight: false, assetBase, context: sampleContext({ store }) });
  const file = path.join(out, `${handle}${store === "fashion" ? "" : `-${store}`}.html`);
  fs.writeFileSync(file, html);
  for (const [label, width] of [["desktop", 1280], ["mobile", 390]]) {
    const page = await browser.newPage({ viewport: { width, height: 900 }, deviceScaleFactor: 1 });
    const errors = [];
    page.on("console", (msg) => msg.type() === "error" && errors.push(msg.text()));
    page.on("pageerror", (err) => errors.push(err.message));
    await page.goto(`file://${file}`, { waitUntil: "load" });
    await page.waitForTimeout(400);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    const block = await page.$(".ps");
    const target = block ?? page;
    const tag = store === "fashion" ? "" : `-${store}`;
    await target.screenshot({ path: path.join(out, `${handle}${tag}-${label}.png`) });
    await page.screenshot({ path: path.join(out, `${handle}${tag}-${label}-page.png`), fullPage: true });
    const issues = [...errors, ...(overflow > 1 ? [`horizontal overflow ${overflow}px`] : []), ...(block ? [] : ["no .ps root"])];
    if (issues.length) problems += 1;
    console.log(`${issues.length ? "✗" : "✓"} ${handle} ${label}${issues.length ? ": " + issues.join(" | ") : ""}`);
    await page.close();
  }
}
await browser.close();
console.log(problems ? `${problems} problem(s)` : "all clean");
