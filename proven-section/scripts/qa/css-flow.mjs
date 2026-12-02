// QA: CSS studio → pick a part in the preview → type CSS → preview restyles →
// Save → saved in the database.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { PrismaClient } from "@prisma/client";
const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(here, "out", "admin");
const prisma = new PrismaClient();
// Only a QA test widget (named "QA …"): this script saves CSS, never into a merchant-facing widget.
const widget = await prisma.widget.findFirst({ where: { type: process.argv[2] ?? "delivery-promise", name: { startsWith: "QA" } } });
if (!widget) {
  console.error("No QA widget (name starting with \"QA\") of this type: create one first.");
  await prisma.$disconnect();
  process.exit(1);
}
const browser = await chromium.connectOverCDP("http://localhost:9333");
const context = browser.contexts()[0];
const page = context.pages().find((p) => p.url().includes("admin.shopify.com"));
await page.bringToFront();
const cdp = await context.newCDPSession(page);
const shot = async (name) => {
  const box = await (await page.$('iframe[name="app-iframe"]')).boundingBox();
  const { data } = await cdp.send("Page.captureScreenshot", { format: "png", clip: { ...box, scale: 0.75 } });
  fs.writeFileSync(path.join(out, name), Buffer.from(data, "base64"));
};
await page.goto(`https://admin.shopify.com/store/shiam-dev-05/apps/elx-proven-section/app/css/${widget.id}`, { waitUntil: "domcontentloaded" });
const frame = await (await page.waitForSelector('iframe[name="app-iframe"]')).contentFrame();
await frame.waitForSelector(".cm-content", { timeout: 60000 });
await page.waitForTimeout(3000);
const preview = frame.frameLocator(".pv-css__device iframe");
await preview.locator(".ps-delivery__main").click({ position: { x: 5, y: 5 } });
await page.waitForTimeout(800);
console.log("picked:", await frame.locator(".pv-css__selector").innerText().catch(() => "none"));
await page.keyboard.type("color: #fc4c02;", { delay: 35 });
await page.keyboard.press("Escape");
await page.waitForTimeout(3000);
console.log("preview color:", await preview.locator(".ps-delivery__main").evaluate((el) => getComputedStyle(el).color));
console.log("status:", (await frame.locator(".pv-css__status").innerText()).replace(/\s+/g, " "));
await shot("css-2.png");
await frame.click(".pv-csspage__btn:not(.pv-csspage__btn--primary)");
await page.waitForTimeout(5000);
const saved = await prisma.widget.findUnique({ where: { id: widget.id } });
console.log("saved css:", JSON.stringify(saved.customCss.slice(-80)));
console.log("state:", await frame.locator(".pv-csspage__state").innerText());
await prisma.$disconnect();
process.exit(0);
