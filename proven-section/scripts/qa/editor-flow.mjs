// QA: edit a widget's first text setting, confirm the live preview follows,
// save, and confirm the save went through (toast + Save disabled again).
import { chromium } from "playwright";
import { PrismaClient } from "@prisma/client";
const store = process.env.STORE ?? "shiam-dev-05";
const browser = await chromium.connectOverCDP("http://localhost:9333");
const context = browser.contexts()[0];
const page = context.pages().find((p) => p.url().includes("admin.shopify.com"));
const log = (...a) => console.log(...a);
// Always the same widget (the first in the list changes as widgets are saved).
const widgetId = process.env.WIDGET ?? "cmx1qkepo00027fyjd95ccxxd";
// It saves the widget: only a QA test widget (named "QA …"), never a merchant-facing one.
const prisma = new PrismaClient();
const pinned = await prisma.widget.findUnique({ where: { id: widgetId }, select: { name: true } });
await prisma.$disconnect();
if (!pinned?.name?.startsWith("QA")) {
  console.error(`Widget ${widgetId} is not a QA widget (name must start with "QA"): set WIDGET=<id of a QA widget>.`);
  process.exit(1);
}
await page.goto(`https://admin.shopify.com/store/${store}/apps/elx-proven-section/app/widgets`, { waitUntil: "domcontentloaded" });
const appFrame = async () => (await page.waitForSelector('iframe[name="app-iframe"]')).contentFrame();
let frame = await appFrame();
await frame.waitForSelector(`a[href="/app/widgets/${widgetId}"]`, { timeout: 60000 });
await frame.waitForLoadState("networkidle").catch(() => {});
await page.waitForTimeout(2500); // hydration
await frame.click(`.pv-witem__actions a[href="/app/widgets/${widgetId}"]`);
await page.waitForTimeout(3000);
frame = await appFrame();
await frame.waitForSelector(".pv-editor .pv-group__body input.pv-input", { timeout: 60000 });
await page.waitForTimeout(2000);
const input = frame.locator(".pv-group__body input.pv-input").first();
const marker = `QA ${Date.now() % 100000}`;
await input.fill(`${marker} – order within {countdown}, get it {date}`);
await page.waitForTimeout(2500);
const preview = frame.frameLocator(".pv-browser iframe");
const text = await preview.locator(".ps-delivery__main").innerText().catch((e) => `ERR ${e.message}`);
log("preview text:", text);
log("preview follows edit:", text.includes(marker));
log("save enabled:", await frame.locator(".pv-toolbar button.pv-btn--primary").isEnabled());
await frame.click(".pv-toolbar button.pv-btn--primary");
await page.waitForTimeout(4000);
log("dirty after save:", await frame.locator(".pv-toolbar__dirty").count());
log("save enabled after save:", await frame.locator(".pv-toolbar button.pv-btn--primary").isEnabled());
// Mobile toggle + section-only toggle
await frame.click(".pv-editor__tabs .pv-seg button:nth-child(2)");
await page.waitForTimeout(1200);
log("phone frame shown:", await frame.locator(".pv-phone iframe").count());
await frame.click(".pv-stage__bar .pv-seg button:nth-child(2)");
await page.waitForTimeout(2500);
const bare = await frame.frameLocator(".pv-phone iframe").locator(".pdp").count();
log("section-only hides product page:", bare === 0);
// Restore message
await frame.click(".pv-editor__tabs .pv-seg button:nth-child(1)");
await input.fill("Order within {countdown} and get it {date}");
await frame.click(".pv-toolbar button.pv-btn--primary");
await page.waitForTimeout(3500);
log("restored + saved");
process.exit(0);
