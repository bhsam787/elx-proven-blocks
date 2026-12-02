// QA: theme editor → "Add section" (template) → search our section by name →
// add it → save the theme. Reports what the picker shows.
//   node scripts/qa/theme-add.mjs "Delivery date promise" <template> <draftThemeId>
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(here, "out", "theme");
fs.mkdirSync(out, { recursive: true });
const [name = "Delivery date promise", template = "product", themeId = "current"] = process.argv.slice(2);
if (themeId === "current") {
  console.error("This script saves the theme: pass a draft theme id (never the live theme).");
  process.exit(1);
}
const slug = name.toLowerCase().replace(/\W+/g, "-");
const browser = await chromium.connectOverCDP("http://localhost:9333");
const context = browser.contexts()[0];
for (const p of context.pages()) if (p.url().includes("/themes/")) await p.close();
const page = await context.newPage();
await page.setViewportSize({ width: 1440, height: 900 });
await page.goto(`https://admin.shopify.com/store/shiam-dev-05/themes/${themeId}/editor?template=${template}`, { waitUntil: "domcontentloaded", timeout: 90000 });
await page.waitForTimeout(14000);
const editor = page.frames().find((f) => f.url().startsWith("https://online-store-web.shopifyapps.com/themes/"));
if (!editor) throw new Error("theme editor frame not found");
// The last "Add section" in the sidebar is the template's own one.
const addButtons = editor.locator('button[aria-labelledby^="AddSection-"]');
const ids = await addButtons.evaluateAll((els) => els.map((el) => el.getAttribute("aria-labelledby")));
console.log("add-section buttons:", ids.join(", "));
const templateButton = editor.locator(`button[aria-labelledby="AddSection-${template}-label"]`);
await ((await templateButton.count()) ? templateButton.first() : addButtons.nth(Math.min(1, ids.length - 1))).click();
await page.waitForTimeout(2500);
const search = editor.locator('input[type="search"], input[placeholder*="Search"]').first();
await search.fill(name.split(" ")[0]);
await page.waitForTimeout(2500);
const appsTab = editor.getByRole("tab", { name: /Apps/ }).or(editor.locator('button:has-text("Apps")')).first();
if (await appsTab.count()) {
  await appsTab.click();
  await page.waitForTimeout(1500);
}
await page.screenshot({ path: path.join(out, `${slug}-picker.png`) });
const option = editor.getByText(name, { exact: false }).first();
const found = await option.count();
console.log("found in picker:", found > 0);
if (found) {
  await option.click();
  await page.waitForTimeout(6000);
  await page.screenshot({ path: path.join(out, `${slug}-added.png`) });
  if (process.env.CODE) {
    const field = editor.locator('xpath=(//*[normalize-space(text())="Widget ID"])[last()]/following::input[1]');
    console.log("widget id field:", await field.count());
    await field.fill(process.env.CODE);
    await page.waitForTimeout(4000);
    await page.screenshot({ path: path.join(out, `${slug}-code.png`) });
  }
  // Save the theme (⌘S works inside the editor).
  await editor.locator("body").click({ position: { x: 5, y: 5 } }).catch(() => {});
  await page.keyboard.press("Meta+s");
  await page.waitForTimeout(7000);
  await page.screenshot({ path: path.join(out, `${slug}-saved.png`) });
  console.log("saved (⌘S)");
}
await page.close();
process.exit(0);
