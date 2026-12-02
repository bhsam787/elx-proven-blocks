// QA: opens our "Add to theme" deep link in the theme editor and reports
// what the editor shows (toasts, the selected block, the sidebar).
//   node scripts/qa/deeplink.mjs <handle> [template] [target] [themeId]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(here, "out", "theme");
fs.mkdirSync(out, { recursive: true });
const [handle = "delivery-promise", template = "product", target = "mainSection", themeId = "current"] = process.argv.slice(2);
if (process.env.SAVE && (!themeId || themeId === "current")) {
  console.error("SAVE=1 needs a draft theme id (never the live theme).");
  process.exit(1);
}
const apiKey = fs.readFileSync(path.join(here, "../../shopify.app.toml"), "utf8").match(/client_id = "([^"]+)"/)[1];

const browser = await chromium.connectOverCDP("http://localhost:9333");
const context = browser.contexts()[0];
for (const p of context.pages()) if (p.url().includes("/themes/")) await p.close();
const page = await context.newPage();
await page.setViewportSize({ width: 1440, height: 900 });
const params = new URLSearchParams({ template, addAppBlockId: `${apiKey}/${handle}`, target });
await page.goto(`https://admin.shopify.com/store/shiam-dev-05/themes/${themeId}/editor?${params}`, {
  waitUntil: "domcontentloaded",
  timeout: 90000,
});
const shots = [];
for (const wait of [6000, 8000, 8000]) {
  await page.waitForTimeout(wait);
  const name = `deeplink-${handle}-${target.replace(/\W+/g, "_")}-${shots.length + 1}.png`;
  await page.screenshot({ path: path.join(out, name) });
  shots.push(name);
}
const editor = page.frames().find((f) => f.url().startsWith("https://online-store-web.shopifyapps.com/themes/"));
const text = editor ? await editor.locator("body").innerText() : "";
const toast = text.match(/(couldn.t|can.t|cannot|not supported|doesn.t support|unable)[^\n]{0,140}/i)?.[0] ?? null;
if (process.env.SAVE) {
  await editor?.locator("body").click({ position: { x: 5, y: 5 } }).catch(() => {});
  await page.keyboard.press("Meta+s");
  await page.waitForTimeout(6000);
  await page.screenshot({ path: path.join(out, `deeplink-${handle}-saved.png`) });
}
const sectionName = JSON.parse(fs.readFileSync(path.join(here, "../../app/widgets/defs", `${handle}.json`), "utf8")).name;
console.log(JSON.stringify({ shots, toast, blockInSidebar: text.includes(sectionName) }, null, 1));
await page.close();
process.exit(0);
