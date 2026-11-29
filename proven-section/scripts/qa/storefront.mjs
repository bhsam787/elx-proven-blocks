// QA on the real storefront: opens a page (store password "sam" if asked),
// finds our sections and screenshots each at desktop, laptop, tablet, phone.
//   node scripts/qa/storefront.mjs [/products/handle] [label] [preview_theme_id]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(here, "out", "store");
fs.mkdirSync(out, { recursive: true });
const [pagePath = "/products/adidas-classic-backpack", label = "pdp", themeId] = process.argv.slice(2);
const base = "https://shiam-dev-05.myshopify.com";
const joiner = pagePath.includes("?") ? "&" : "?";
const url = `${base}${pagePath}${themeId ? `${joiner}preview_theme_id=${themeId}` : ""}`;

const browser = await chromium.connectOverCDP("http://localhost:9333");
const context = browser.contexts()[0];
const page = await context.newPage();
const errors = [];
page.on("pageerror", (err) => errors.push(err.message));
page.on("console", (msg) => {
  if (msg.type() === "error" && /ps-|proven/i.test(msg.text())) errors.push(msg.text());
});

await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
if (page.url().includes("/password")) {
  await page.fill('input[type="password"]', "sam");
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded" }).catch(() => {}),
    page.click('button:has-text("Enter")'),
  ]);
  await page.waitForTimeout(1500);
  await page.goto(url, { waitUntil: "domcontentloaded" });
}

const sizes = [
  ["desktop", 1440, 900],
  ["laptop", 1280, 800],
  ["tablet", 820, 1180],
  ["mobile", 390, 844],
];
const report = [];
for (const [name, width, height] of sizes) {
  await page.setViewportSize({ width, height });
  await page.waitForTimeout(1500);
  const widgets = await page.$$("[data-ps-widget]");
  const info = await page.evaluate(() => ({
    overflow: document.documentElement.scrollWidth - innerWidth,
    widgets: [...document.querySelectorAll("[data-ps-widget]")].map((el) => {
      const r = el.getBoundingClientRect();
      return {
        cls: el.className.split(" ").slice(0, 2).join(" "),
        code: el.dataset.psWidget,
        w: Math.round(r.width),
        h: Math.round(r.height),
      };
    }),
    missing: document.querySelectorAll(".ps-missing").length,
  }));
  for (let i = 0; i < widgets.length; i++) {
    if (!(await widgets[i].isVisible())) continue;
    await widgets[i].scrollIntoViewIfNeeded({ timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(400);
    const box = await widgets[i].boundingBox();
    if (!box || box.height < 2) continue;
    await page.screenshot({
      path: path.join(out, `${label}-${name}-${i + 1}.png`),
      clip: { x: 0, y: Math.max(0, box.y - 140), width, height: Math.min(height, box.height + 280) },
    });
  }
  report.push({ size: name, ...info });
}
console.log(JSON.stringify({ url: page.url().replace(/\?.*/, ""), report, errors }, null, 1));
await page.close();
process.exit(0);
