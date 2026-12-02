// QA: axe-core accessibility audit of every rendered block (run render-blocks
// first). Reports serious/critical violations inside our sections.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { chromium } from "playwright";
const require = createRequire(import.meta.url);
const axeSource = fs.readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(here, "out");
const files = fs.readdirSync(out).filter((f) => /^[a-z-]+\.html$/.test(f));
const browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
let total = 0;
for (const file of files) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await page.goto(`file://${path.join(out, file)}`);
  await page.waitForTimeout(300);
  await page.addScriptTag({ content: axeSource });
  const result = await page.evaluate(async () => {
    const r = await window.axe.run(document.querySelector(".ps") ?? document, {
      resultTypes: ["violations"],
    });
    return r.violations
      .filter((v) => ["serious", "critical"].includes(v.impact))
      .map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.slice(0, 2).map((n) => n.target.join(" ")), help: v.help }));
  });
  total += result.length;
  console.log(result.length ? `✗ ${file}` : `✓ ${file}`);
  for (const v of result) console.log(`   ${v.impact} ${v.id}: ${v.help} → ${v.nodes.join(" | ")}`);
  await page.close();
}
await browser.close();
console.log(total ? `${total} violation(s)` : "no serious violations");
