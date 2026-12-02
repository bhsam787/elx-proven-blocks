// QA for the "Add to theme" paste helper: clicks Add to theme in My sections,
// waits for the theme editor tab, and checks that the new empty ELX block
// previews the section with the "paste this ID" note. Never saves the theme;
// the editor tab is closed without saving.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(here, "out", "admin");
fs.mkdirSync(out, { recursive: true });
const store = process.env.STORE ?? "shiam-dev-05";
const browser = await chromium.connectOverCDP("http://localhost:9333");
const context = browser.contexts()[0];
const page = await context.newPage();
await page.setViewportSize({ width: 1500, height: 950 });
await page.goto(`https://admin.shopify.com/store/${store}/apps/elx-proven-section/app/widgets`, { waitUntil: "domcontentloaded" });
const frame = await (await page.waitForSelector('iframe[name="app-iframe"]', { timeout: 60000 })).contentFrame();
const link = frame.locator("a.pv-btn", { hasText: "Add to theme" }).first();
await link.waitFor({ timeout: 60000 });
const code = await frame.locator(".pv-witem").first().locator(".pv-code").first().innerText().catch(() => "?");
const [editor] = await Promise.all([context.waitForEvent("page", { timeout: 30000 }), link.click()]);
console.log("clicked for", code.split("\n")[0], "→", editor.url().slice(0, 120));
let found = null;
for (let i = 0; i < 45 && !found; i++) {
  await editor.waitForTimeout(2000);
  for (const f of editor.frames()) {
    const text = await f.locator(".ps-paste").first().innerText({ timeout: 300 }).catch(() => null);
    if (text) { found = { text, url: f.url().slice(0, 80) }; await f.locator(".ps-paste").first().scrollIntoViewIfNeeded().catch(() => {}); break; }
  }
}
await editor.waitForTimeout(1500);
await editor.screenshot({ path: path.join(out, "paste-helper.png") });
console.log(found ? `FOUND: ${found.text.replace(/\s+/g, " ")}` : "NOT FOUND");
await editor.close({ runBeforeUnload: false });
await page.close();
await browser.close().catch(() => {});
