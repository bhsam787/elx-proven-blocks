// QA: what our sections cost a merchant's page, old tree vs new tree: the real
// block and files on a simple theme page, over a slow phone (1.6 Mbps, 150 ms, 4x slower CPU).
//   node scripts/qa/speed.mjs <old tree> <new tree> <type>…    all given types on ONE page; RUNS=5
//   (npm run build:sections first: the store gets the files in the extension's assets)
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import zlib from "node:zlib";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";

const [oldTree, newTree, ...types] = process.argv.slice(2);
const RUNS = Number(process.env.RUNS ?? 5);
setTimeout(() => (console.log("TIMEOUT"), process.exit(1)), 110_000).unref();
const files = new Map([["/theme.js", ["text/javascript", `var t=0;for(var i=0;i<6e5;i++)t+=i;/*${"theme code ".repeat(3000)}*/`]]]);
const server = http.createServer((request, response) => {
  const url = decodeURIComponent(request.url.split("?")[0]);
  const photo = url.match(/\/samples\/(.+)/)?.[1];
  if (photo && fs.existsSync(path.join(newTree, "public/samples", photo))) {
    response.writeHead(200, { "content-type": "image/jpeg" });
    return response.end(fs.readFileSync(path.join(newTree, "public/samples", photo)));
  }
  const [type, body] = files.get(url) ?? [];
  if (!body) return response.writeHead(404).end();
  response.writeHead(200, { "content-type": type, "content-encoding": "gzip" }).end(zlib.gzipSync(body));
});
await new Promise((ready) => server.listen(0, ready));
const base = `http://localhost:${server.address().port}`;

async function buildPage(tree, name) {
  const { blockSource, liquid, readBlock, sampleContext } = await import(pathToFileURL(path.join(path.resolve(tree), "app/preview/renderer.server.js")).href);
  const prepare = await import(pathToFileURL(path.join(path.resolve(tree), "app/preview/prepare.server.js")).href).catch(() => null);
  liquid.registerFilter("asset_url", (file) => `/${name}/${file}`);
  liquid.registerFilter("stylesheet_tag", (url) => `<link href="${url}" rel="stylesheet" type="text/css" media="all" />`);
  const assets = path.join(tree, "extensions/proven-sections/assets");
  for (const file of fs.readdirSync(assets)) if (/^ps-.*\.(js|css)$/.test(file)) files.set(`/${name}/${file}`, [file.endsWith("js") ? "text/javascript" : "text/css", fs.readFileSync(path.join(assets, file))]);
  const proven = { widgets: { value: { widgets: {} } } };
  for (const type of types) {
    const s = Object.fromEntries(readBlock(type).defs.settings.filter((def) => def.id).map((def) => [def.id, def.default ?? ""]));
    if (type === "store-rating") s.score = "4.8";
    proven.widgets.value.widgets[type.toUpperCase()] = { type, s };
    proven[`w_${type.toUpperCase()}`] = { value: { type, ...(prepare ? prepare.withHtml(type, { s }) : { s }) } };
  }
  const context = sampleContext();
  const blocks = [];
  for (const type of types) {
    const scope = { ...context, product: { ...context.product, options: ["Size"], tags: [], variants: [] }, app: { metafields: { proven } }, block: { id: `b-${type}`, settings: { widget_id: type }, shopify_attributes: "" } };
    blocks.push(await liquid.parseAndRender(blockSource(), scope, { globals: scope }));
  }
  const filler = `<div style="height:500px;padding:20px">${"<p>Theme content of the merchant.</p>".repeat(6)}</div>`;
  files.set(`/${name}.html`, ["text/html; charset=utf-8", `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/${name}/ps-base.css"><script src="/theme.js" defer></script></head><body style="margin:0;font:16px/1.5 sans-serif"><header style="padding:20px">Store</header><img src="/samples/product-1.jpg" width="390" height="260" alt="">${blocks.join(filler)}${filler}</body></html>`]);
}
await buildPage(oldTree, "old");
await buildPage(newTree, "new");

const probe = () => {
  const m = (window.__m = { cls: 0, lcp: 0, tbt: 0, longest: 0, tap: 0 });
  const watch = (type, fn, more) => new PerformanceObserver((list) => list.getEntries().forEach(fn)).observe({ type, buffered: true, ...more });
  watch("layout-shift", (entry) => (m.cls += entry.value));
  watch("largest-contentful-paint", (entry) => (m.lcp = entry.startTime));
  watch("longtask", (entry) => ((m.tbt += Math.max(0, entry.duration - 50)), (m.longest = Math.max(m.longest, entry.duration))));
  watch("event", (entry) => entry.interactionId && (m.tap = Math.max(m.tap, entry.duration)), { durationThreshold: 16 });
  const look = () => {
    const el = document.querySelector(".ps");
    if (!m.visible && [...(el?.children ?? [])].some((child) => child.getBoundingClientRect().height)) m.visible = performance.now();
    requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
  document.addEventListener("click", (event) => event.target.closest("a") && event.preventDefault());
};
const browser = await chromium.launch();
const results = { old: [], new: [] };
for (let run = 0; run < RUNS; run++)
  for (const name of run % 2 ? ["new", "old"] : ["old", "new"]) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const client = await page.context().newCDPSession(page);
    await client.send("Network.enable");
    await client.send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: 200_000, uploadThroughput: 90_000 });
    await client.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    let bytes = 0, requests = 0;
    const ours = new Set();
    client.on("Network.requestWillBeSent", (event) => /\/(old|new)(\/|\.html)/.test(event.request.url) && (ours.add(event.requestId), requests++));
    client.on("Network.loadingFinished", (event) => ours.has(event.requestId) && (bytes += event.encodedDataLength));
    await page.addInitScript(probe);
    await page.goto(`${base}/${name}.html`, { waitUntil: "load" });
    await page.waitForTimeout(1500);
    const m = await page.evaluate(() => ({ ...window.__m, fcp: performance.getEntriesByName("first-contentful-paint")[0]?.startTime }));
    let taps = 0;
    // One tap on the first control of every section.
    for (const type of types) {
      const control = page.locator(`#ps-b-${type}`).locator("button:visible, summary:visible, a:visible, [role=tab]:visible").first();
      if (await control.count()) await control.tap({ timeout: 2000 }).then(() => taps++, () => {});
      await page.waitForTimeout(250);
    }
    m.tap = await page.evaluate(() => window.__m.tap);
    results[name].push({ ...m, bytes, requests, taps });
    if (errors.length) console.log(name, "ERRORS", errors);
    await page.close();
  }
await browser.close();
server.close();
const median = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
console.log(`${types.join(", ")} (${RUNS} runs, medians)`);
const rows = [["our bytes (gz, with the page)", "bytes"], ["our requests", "requests"], ["first section visible, ms", "visible"], ["FCP, ms", "fcp"], ["LCP, ms", "lcp"], ["CLS", "cls", 3], ["total blocking time, ms", "tbt"], ["longest task, ms", "longest"], ["sections tapped", "taps"], ["slowest tap to paint, ms (0 = under 16)", "tap"]];
for (const [label, key, digits = 0] of rows) console.log(label.padEnd(42), ...["old", "new"].map((name) => median(results[name].map((r) => r[key] ?? 0)).toFixed(digits).padStart(8)));
process.exit(0);
