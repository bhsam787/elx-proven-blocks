// QA: adds a block with the deep link, types a Widget ID into the block's
// setting in the theme editor, and saves the theme.
//   node scripts/qa/theme-widget-id.mjs <handle> <WIDGET-ID> [template] [themeId]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(here, "out", "theme");
const [handle, code, template = "product", themeId = "current"] = process.argv.slice(2);
const apiKey = fs.readFileSync(path.join(here, "../../shopify.app.toml"), "utf8").match(/client_id = "([^"]+)"/)[1];

const browser = await chromium.connectOverCDP("http://localhost:9333");
const context = browser.contexts()[0];
for (const p of context.pages()) if (p.url().includes("/themes/")) await p.close();
const page = await context.newPage();
await page.setViewportSize({ width: 1440, height: 900 });
const params = new URLSearchParams({ template, addAppBlockId: `${apiKey}/${handle}`, target: "mainSection" });
await page.goto(`https://admin.shopify.com/store/shiam-dev-05/themes/${themeId}/editor?${params}`, {
  waitUntil: "domcontentloaded",
  timeout: 90000,
});
await page.waitForTimeout(22000);
const editor = page.frames().find((f) => f.url().startsWith("https://online-store-web.shopifyapps.com/themes/"));
await page.screenshot({ path: path.join(out, `widget-id-before.png`) });
// The new block is selected in the sidebar: open its settings.
const name = JSON.parse(fs.readFileSync(path.join(here, "../../app/widgets/defs", `${handle}.json`), "utf8")).name;
await editor.getByText(name, { exact: true }).last().click({ force: true });
await page.waitForTimeout(2500);
const field = editor.locator('input[type="text"]').filter({ has: editor.locator("xpath=.") }).last();
const byLabel = editor.getByLabel("Widget ID");
console.log("text inputs:", await editor.locator('input[type="text"]').count());
console.log("widget id fields:", await byLabel.count());
await ((await byLabel.count()) ? byLabel.last() : field).fill(code);
await page.waitForTimeout(4000);
await page.screenshot({ path: path.join(out, `widget-id-${code}.png`) });
await editor.locator("body").click({ position: { x: 5, y: 5 } }).catch(() => {});
await page.keyboard.press("Meta+s");
await page.waitForTimeout(6000);
console.log("saved");
await page.close();
process.exit(0);
