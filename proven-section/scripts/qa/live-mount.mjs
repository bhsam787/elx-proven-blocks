// QA: how ps-core.js mounts, tracks and hides prepared sections on a store page (not in preview mode).
//   node scripts/qa/live-mount.mjs      QA_BUILT=1: the minified files the store gets
import { chromium } from "playwright";
import { blockSource, liquid, readBlock, sampleContext } from "../../app/preview/renderer.server.js";
import { readAsset } from "../../app/preview/files.server.js";
import { withHtml } from "../../app/preview/prepare.server.js";

setTimeout(() => (console.log("TIMEOUT"), process.exit(1)), 60_000).unref();
liquid.registerFilter("asset_url", (file) => `http://store.test/${file}`);
liquid.registerFilter("stylesheet_tag", (url) => `<link rel="stylesheet" href="${url}">`);
const defaults = (type) => Object.fromEntries(readBlock(type).defs.settings.filter((def) => def.id).map((def) => [def.id, def.default ?? ""]));
const proven = {};
const section = (code, type, settings, more) => (proven[`w_${code}`] = { value: { type, ...more, ...withHtml(type, { s: { ...defaults(type), ...settings } }) } });
section("BAR-TOP", "announcement-bar", { mode: "rotate", show_arrows: true });
section("BAR-LOW", "announcement-bar", { mode: "rotate", show_arrows: true, text_1: "Second bar" });
section("RAT-LOW", "store-rating", { score: "4.9" });
section("BAR-OFF", "announcement-bar", { text_1: "Not for this shopper" }, { t: 50 });

async function page(design) {
  const context = sampleContext();
  let html = "";
  for (const code of ["BAR-TOP", "BAR-OFF", "BAR-LOW", "RAT-LOW"]) {
    const scope = { ...context, request: { ...context.request, design_mode: design }, app: { metafields: { proven } }, block: { id: code, settings: { widget_id: code }, shopify_attributes: "" } };
    html += (code === "BAR-LOW" ? '<div style="height:3000px"></div>' : "") + (await liquid.parseAndRender(blockSource(), scope, { globals: scope }));
  }
  return `<!doctype html><script>window.sent=[];window.Shopify={designMode:${design},analytics:{publish:(n,e)=>sent.push(e.code+" "+e.action)}};localStorage.elx_ps_ab='{"BAR-OFF":0.9}';window.requestIdleCallback=(fn)=>(window.idle=window.idle||[]).push(fn)</script><body>${html}</body>`;
}
const browser = await chromium.launch();
async function open({ design = false, js = true } = {}) {
  const tab = await browser.newPage({ viewport: { width: 390, height: 844 }, javaScriptEnabled: js });
  const html = await page(design);
  await tab.route("http://store.test/**", (route) => {
    const file = new URL(route.request().url()).pathname.slice(1);
    if (!file) return route.fulfill({ contentType: "text/html", body: html });
    const body = readAsset(file);
    return body ? route.fulfill({ contentType: file.endsWith("css") ? "text/css" : "text/javascript", body }) : route.abort();
  });
  tab.on("pageerror", (error) => check(`no page error: ${error.message}`, false));
  await tab.goto("http://store.test/");
  if (js) await tab.waitForTimeout(300);
  return tab;
}
let failed = 0;
function check(name, ok, detail = "") {
  if (!ok) failed++;
  console.log(ok ? "PASS" : "FAIL", name, ok ? "" : detail);
}
const mounted = (tab) => tab.evaluate(() => [...document.querySelectorAll("[data-ps-mounted]")].map((el) => el.dataset.psWidget).join());

let tab = await open();
check("only the section near the screen is mounted at first", (await mounted(tab)) === "BAR-TOP", await mounted(tab));
check("the control group's section is gone", !(await tab.locator("#ps-BAR-OFF").count()));
const active = () => tab.evaluate(() => document.querySelector("#ps-BAR-LOW .is-active").textContent);
const before = await active();
await tab.evaluate(() => document.querySelector("#ps-BAR-LOW [data-ps-bar-next]").click());
check("a tap on a section that isn't mounted yet works at once", (await mounted(tab)).includes("BAR-LOW") && (await active()) !== before, before);
await tab.waitForTimeout(1500);
const events = await tab.evaluate(() => window.sent.join());
check("view after a second, one interact, the control group's holdout view", events.split(",").sort().join() === "BAR-LOW interact,BAR-OFF holdout_view,BAR-TOP view", events);
await tab.evaluate(() => scrollTo(0, 5000));
await tab.waitForTimeout(1600);
check("the rest mounts when it is scrolled to, and is counted", (await mounted(tab)).includes("RAT-LOW") && (await tab.evaluate(() => window.sent.join())).includes("RAT-LOW view"));
check("nothing was drawn twice", !(await tab.locator("[data-ps-drawn]").count()));
await tab.close();

tab = await open();
await tab.evaluate(() => window.idle.forEach((fn) => fn()));
check("and everything mounts when the browser is idle", (await mounted(tab)) === "BAR-TOP,BAR-LOW,RAT-LOW", await mounted(tab));
await tab.close();

tab = await open({ design: true });
check("theme editor: all mounted at once, no A/B hiding", (await mounted(tab)) === "BAR-TOP,BAR-OFF,BAR-LOW,RAT-LOW", await mounted(tab));
await tab.waitForTimeout(1300);
check("theme editor: nothing counted", (await tab.evaluate(() => window.sent.length)) === 0);
await tab.close();

tab = await open({ js: false });
check("without JavaScript the content still shows", (await tab.locator("#ps-BAR-TOP .is-active").isVisible()) && (await tab.locator("#ps-RAT-LOW .ps-rtg__score").innerText()) === "4.9");
await browser.close();
process.exit(failed ? 1 : 0);
