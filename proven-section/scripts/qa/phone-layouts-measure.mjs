/**
 * Step 2: screenshots every render from phone-layouts-gen.ts at 1280px and 390px and lists
 * choice values that look different on desktop but identical on a phone (the merchant
 * picks "Two columns" on mobile and nothing changes).
 *
 *   node scripts/qa/phone-layouts-measure.mjs <out-dir>
 */
import process from "node:process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";

const OUT = process.argv[2];
const jobs = JSON.parse(readFileSync(join(OUT, "jobs.json"), "utf8"));
const browser = await chromium.launch({ channel: process.env.CHANNEL || "msedge" });

async function shooter(width) {
  const context = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: "reduce" });
  const page = await context.newPage();
  return async (file) => {
    await page.goto(pathToFileURL(file).href);
    await page.waitForFunction(() => [...document.images].every((img) => img.complete), null, { timeout: 4000 }).catch(() => {});
    await page.waitForTimeout(250);
    const target = await page.$(".ps-highlight");
    if (!target) return null;
    return (await target.screenshot({ animations: "disabled", timeout: 8000 }).catch(() => null))?.toString("base64") ?? null;
  };
}

const found = [];
const queue = [...jobs];
async function worker() {
  const wide = await shooter(1280);
  const narrow = await shooter(390);
  for (let job = queue.shift(); job; job = queue.shift()) {
    const shots = [];
    for (const render of job.renders) shots.push({ value: render.value, wide: await wide(render.file), narrow: await narrow(render.file) });
    for (let a = 0; a < shots.length; a++) {
      for (let b = a + 1; b < shots.length; b++) {
        const [x, y] = [shots[a], shots[b]];
        if (x.narrow && x.narrow === y.narrow && x.wide !== y.wide) found.push(`${job.type} [${job.look}] ${job.id}: "${x.value}" = "${y.value}" on phones`);
      }
    }
  }
}
await Promise.all([worker(), worker(), worker(), worker()]);
await browser.close();
console.log(found.length ? found.sort().join("\n") : "No choice looks the same on phones.");
