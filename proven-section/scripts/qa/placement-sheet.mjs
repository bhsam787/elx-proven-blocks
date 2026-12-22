// QA: every section on its own demo page, highlighted, as contact sheets, to
// check where it sits (app/sections/spots.js).
//   CHROMIUM=… node scripts/qa/placement-sheet.mjs <outDir> [type...]
// WIDTH=390 for phones, PAGE=product to force a page type.
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "playwright";
import { listBlocks, previewDocument, sampleContext } from "../../app/preview/renderer.server.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.resolve(process.argv[2] ?? path.join(here, "out/placement"));
fs.mkdirSync(out, { recursive: true });
const stages = JSON.parse(fs.readFileSync(path.join(here, "../../app/sections/stages.json"), "utf8"));
const only = process.argv.slice(3);
const types = listBlocks().map((b) => b.handle).filter((id) => !only.length || only.includes(id));
const width = Number(process.env.WIDTH ?? 1280);
const page = process.env.PAGE ?? "";
const browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
const queue = [...types];
const shots = [];
const worker = async () => {
  for (let id = queue.shift(); id; id = queue.shift()) {
    const html = await previewDocument(id, { stage: stages[id] ?? "bare", page, highlight: true, interactive: true, assetBase: pathToFileURL(path.resolve(here, "../../public")) + "/", context: sampleContext() });
    const file = path.join(out, `${id}.html`);
    fs.writeFileSync(file, html);
    const tab = await browser.newPage({ viewport: { width, height: 900 } });
    const errors = [];
    tab.on("pageerror", (error) => errors.push(error.message));
    await tab.goto(pathToFileURL(file).href, { waitUntil: "load" });
    await tab.waitForTimeout(500);
    const over = await tab.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    const height = await tab.evaluate(() => document.querySelector(".ps-highlight")?.getBoundingClientRect().height ?? -1);
    await tab.screenshot({ path: path.join(out, `${id}.png`), fullPage: true });
    await tab.close();
    if (errors.length || over > 1 || height < 8) console.log(`✗ ${id}: ${[...errors, over > 1 && `overflow ${over}`, height < 8 && `height ${height}`].filter(Boolean).join(" | ")}`);
    shots.push(id);
  }
};
await Promise.all(Array.from({ length: 4 }, worker));
const per = width < 600 ? 12 : 8;
for (let i = 0; i < types.length; i += per) {
  const sheet = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const file = path.join(out, `sheet-${i / per + 1}.html`);
  fs.writeFileSync(file, `<body style="margin:8px;display:grid;grid-template-columns:repeat(${per === 8 ? 4 : 6},1fr);gap:8px;font:14px sans-serif">${types.slice(i, i + per).map((id) => `<div><b>${id}</b><div style="height:560px;overflow:hidden;border:1px solid #999"><img src="${id}.png" style="width:100%"></div></div>`).join("")}`);
  await sheet.goto(pathToFileURL(file).href, { waitUntil: "load" });
  await sheet.screenshot({ path: path.join(out, `sheet-${i / per + 1}.png`), fullPage: true });
}
await browser.close();
console.log(`${shots.length} sections → ${out}`);
