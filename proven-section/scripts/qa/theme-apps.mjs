// QA: in the theme editor (product template), opens "Add block" under the
// product details and screenshots the block picker (Apps tab).
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
const here = path.dirname(fileURLToPath(import.meta.url));
const browser = await chromium.connectOverCDP("http://localhost:9333");
const page = await browser.contexts()[0].newPage();
await page.setViewportSize({ width: 1440, height: 900 });
await page.goto("https://admin.shopify.com/store/shiam-dev-05/themes/current/editor?template=product", { waitUntil: "domcontentloaded", timeout: 90000 });
await page.waitForTimeout(12000);
await page.getByText("Add block", { exact: true }).first().click();
await page.waitForTimeout(2500);
const apps = page.getByRole("tab", { name: /apps/i });
if (await apps.count()) { await apps.first().click(); await page.waitForTimeout(1500); }
await page.screenshot({ path: path.join(here, "out", "theme", "picker.png") });
const text = await page.locator("body").innerText();
console.log(["Proven", "Delivery", "Benefit", "ELX"].map((w) => `${w}: ${text.includes(w)}`).join(" | "));
await page.close();
process.exit(0);
