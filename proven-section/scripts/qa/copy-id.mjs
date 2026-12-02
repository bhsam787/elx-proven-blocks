// Checks the widget-ID copy UX in the real admin: the Copy chip and the
// "Add to theme" link (navigation blocked, so no theme editor tab opens).
//   node scripts/qa/copy-id.mjs [/app/widgets]
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const appPath = process.argv[2] ?? "/app/widgets";
const browser = await chromium.connectOverCDP("http://localhost:9333");
const context = browser.contexts()[0];
const page = context.pages().find((p) => p.url().includes("admin.shopify.com")) ?? (await context.newPage());
const errors = [];
page.on("console", (msg) => msg.type() === "error" && errors.push(msg.text().slice(0, 300)));
page.on("response", (r) => r.status() === 404 && errors.push(`404 ${r.url().slice(0, 160)}`));
await context.grantPermissions(["clipboard-read", "clipboard-write"]).catch(() => {});
await page.goto(`https://admin.shopify.com/store/shiam-dev-05/apps/elx-proven-section${appPath}`, { waitUntil: "domcontentloaded" });
const frame = await (await page.waitForSelector('iframe[name="app-iframe"]', { timeout: 60000 })).contentFrame();
await frame.waitForSelector(".pv-code", { timeout: 60000 });
await page.waitForTimeout(2000);
const toasts = () => page.evaluate(() => [...document.querySelectorAll("[class*='Toast'], [role='status']")].map((n) => n.textContent).filter(Boolean));
await frame.evaluate(() => {
  window.__copied = [];
  const exec = document.execCommand.bind(document);
  document.execCommand = (cmd, ...rest) => {
    if (cmd === "copy") window.__copied.push(["exec", document.activeElement?.value]);
    return exec(cmd, ...rest);
  };
  window.addEventListener("click", (e) => {
    const a = e.target.closest?.("a[target=_blank]");
    if (a) { window.__opened = a.href; e.preventDefault(); }
  });
});
const code = (await frame.textContent(".pv-code")).replace(/Copy|Copied/g, "").trim();
await frame.click(".pv-code");
await page.waitForTimeout(800);
const chipState = await frame.evaluate(() => document.querySelector(".pv-code")?.className);
const clip1 = await page.evaluate(() => navigator.clipboard.readText()).catch((e) => `read failed: ${e.message}`);
const t1 = await toasts();
await page.evaluate(() => navigator.clipboard.writeText("x")).catch(() => {});
const add = await frame.$("a.pv-btn[target=_blank]:has-text('Add to theme')");
await add.click();
await page.waitForTimeout(800);
const clip2 = await page.evaluate(() => navigator.clipboard.readText()).catch((e) => `read failed: ${e.message}`);
const t2 = await toasts();
const rec = await frame.evaluate(() => ({ copied: window.__copied, opened: window.__opened }));
await page.screenshot({ path: fileURLToPath(new URL("./out/admin/copy-id-toast.png", import.meta.url)) });
console.log(JSON.stringify({ code, chipState, clip1, t1, clip2, t2, rec, errors }, null, 1));
await browser.close().catch(() => {});
