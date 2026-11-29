// QA in the real Shopify admin: connects to the Chromium started with
// --remote-debugging-port=9333 (logged in by a person), opens an app page,
// waits for the embedded app, screenshots it and prints console errors.
//   node scripts/qa/admin.mjs <path-in-app e.g. /app/library> [out-name] [--click "selector"]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(here, "out", "admin");
fs.mkdirSync(out, { recursive: true });
const positional = [];
for (let i = 2; i < process.argv.length; i++) {
  if (process.argv[i].startsWith("--")) i++;
  else positional.push(process.argv[i]);
}
const [appPath = "/app", name = "page"] = positional;
const store = process.env.STORE ?? "shiam-dev-05";
const handle = process.env.APP_HANDLE ?? "elx-proven-section";

const browser = await chromium.connectOverCDP("http://localhost:9333");
const context = browser.contexts()[0];
const page = context.pages().find((p) => p.url().includes("admin.shopify.com")) ?? (await context.newPage());
const errors = [];
page.on("console", (msg) => msg.type() === "error" && errors.push(msg.text().slice(0, 300)));
page.on("pageerror", (err) => errors.push(err.message));

if (process.env.VIEWPORT) {
  const [w, h] = process.env.VIEWPORT.split("x").map(Number);
  await page.setViewportSize({ width: w, height: h });
}
const url = `https://admin.shopify.com/store/${store}/apps/${handle}${appPath}`;
await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
const frameHandle = await page.waitForSelector('iframe[name="app-iframe"]', { timeout: 60000 });
const frame = await frameHandle.contentFrame();
await frame.waitForLoadState("networkidle", { timeout: 60000 }).catch(() => {});
await page.waitForTimeout(Number(process.env.WAIT ?? 2500));
// Narrow the app's iframe itself (tests our layout at phone/tablet widths).
if (process.env.APP_WIDTH) {
  await frameHandle.evaluate((el, w) => {
    el.style.width = `${w}px`;
    el.style.maxWidth = `${w}px`;
  }, Number(process.env.APP_WIDTH));
  await page.waitForTimeout(1500);
}
const clickIndex = process.argv.indexOf("--click");
if (clickIndex > -1) {
  await frame.click(process.argv[clickIndex + 1], { timeout: 15000 });
  await page.waitForTimeout(Number(process.env.WAIT ?? 2500));
}
const evalIndex = process.argv.indexOf("--eval");
if (evalIndex > -1) {
  console.log("EVAL:", JSON.stringify(await frame.evaluate(process.argv[evalIndex + 1]), null, 1));
}
const info = await frame.evaluate(() => ({
  url: location.pathname,
  height: document.documentElement.scrollHeight,
  title: document.querySelector("s-page")?.getAttribute("heading"),
  overflowX: document.documentElement.scrollWidth - innerWidth,
  diagnostics: document.querySelector("[data-qa=diagnostics]")?.textContent ?? null,
  banners: [...document.querySelectorAll("s-banner")].map((b) => (b.getAttribute("heading") ?? "") + ": " + b.textContent.trim().slice(0, 160)),
}));
await page.bringToFront();
// Hide the CLI's dev console overlay (admin page) so it doesn't cover the app.
await page.evaluate(() => {
  const label = [...document.querySelectorAll("*")].find((el) => el.childElementCount === 0 && /dev previews/.test(el.textContent ?? ""));
  let node = label;
  while (node && node !== document.body) {
    if (getComputedStyle(node).position === "fixed") { node.style.display = "none"; break; }
    node = node.parentElement;
  }
});
const cdp = await context.newCDPSession(page);
const box = await frameHandle.boundingBox();
const capture = async (file) => {
  const { data } = await cdp.send("Page.captureScreenshot", {
    format: "png",
    clip: { x: box.x, y: box.y, width: box.width, height: box.height, scale: 0.75 },
  });
  fs.writeFileSync(path.join(out, file), Buffer.from(data, "base64"));
};
// The whole app, one viewport at a time (the app scrolls inside its iframe).
for (const old of fs.readdirSync(out).filter((f) => f.startsWith(`${name}-`))) fs.unlinkSync(path.join(out, old));
const viewport = await frame.evaluate(() => innerHeight);
const parts = Math.min(8, Math.ceil(info.height / viewport));
for (let i = 0; i < parts; i++) {
  await frame.evaluate((y) => window.scrollTo(0, y), i * viewport);
  await page.waitForTimeout(450);
  await capture(`${name}-${i + 1}.png`);
}
await frame.evaluate(() => window.scrollTo(0, 0));
console.log(JSON.stringify({ ...info, errors: errors.filter((e) => !/favicon|Failed to load resource.*(404|403)/.test(e)) }, null, 1));
process.exit(0);
