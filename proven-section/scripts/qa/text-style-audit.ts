/**
 * QA: do the Design tab's text settings reach the text? For every section and layout,
 * each text part (what the editor lists, `partKind` = "text") gets one setting the way
 * the editor paints it (designCss → scopeCss "PREVIEW"), and every visible piece of text
 * inside that part is checked for the computed value. Lists parts where some text
 * doesn't follow (an inner element with its own value wins).
 *
 *   npx vite-node --config <empty vite config> scripts/qa/text-style-audit.ts <out-dir> [lh|size|ls|font] [type…]
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";
import { scopeCss } from "../../app/css/scope";
import { previewDocument, sampleContext } from "../../app/preview/renderer.server.js";
import { stageFor } from "../../app/services/preview.server";
import { designCss, partKind } from "../../app/widgets/design";
import { defaultSettings, WIDGET_DEFS, type Settings } from "../../app/widgets/registry";
import { applyTemplate, designsFor } from "../../app/widgets/templates";

const OUT = process.argv[2];
const KEY = (process.argv[3] || "lh") as "lh" | "size" | "ls" | "vis" | "start";
const ONLY = process.argv.slice(4);
if (!OUT) throw new Error("usage: text-style-audit.ts <out-dir> [lh|size|ls|vis|start] [type…]");
mkdirSync(OUT, { recursive: true });
const ASSETS = pathToFileURL(join(process.cwd(), "public")).href + "/";
const VALUE = { lh: 2.4, size: 31, ls: 0.3, vis: 0, start: 0 }[KEY];

const run = async () => {
  const browser = await chromium.launch({ channel: "msedge" });
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" })).newPage();
  const bad: string[] = [];
  let parts = 0;
  for (const type of Object.keys(WIDGET_DEFS)) {
    if (ONLY.length && !ONLY.includes(type)) continue;
    const defaults = defaultSettings(type);
    const designs = designsFor(type, defaults);
    const bases = designs.length ? designs.map((design) => applyTemplate(defaults, design, designs) as Settings) : [defaults];
    for (const base of bases) {
      const look = String(base.look ?? "classic");
      const file = join(OUT, `${type}__${look}.html`);
      writeFileSync(file, await previewDocument(type, { settings: base, context: sampleContext(), stage: stageFor(type), highlight: true, interactive: false, assetBase: ASSETS }));
      await page.goto(pathToFileURL(file).href);
      await page.waitForTimeout(150);
      const selectors: string[] = await page.evaluate(() => {
        const root = document.querySelector(".ps-highlight");
        const found = new Set<string>();
        root?.querySelectorAll("[class]").forEach((el) => el.classList.forEach((c) => /^ps-[a-z0-9-]+__[a-z0-9-]+$/.test(c) && found.add("." + c)));
        return [...found];
      });
      for (const selector of selectors.filter((s) => partKind(s) === "text" || (KEY === "start" && partKind(s) === "button"))) {
        if (KEY === "start") {
          // What the editor does: measure the part's real size / line height / letter spacing (its first
          // visible text), then move each slider away from that start and check something visibly moves.
          const footprint = (css: string) =>
            page.evaluate(
              ({ css, selector }) => {
                const style = document.createElement("style");
                style.textContent = css;
                document.head.append(style);
                const scope = document.querySelector('[data-ps-widget="PREVIEW"]') ?? document;
                const out: number[] = [(scope as HTMLElement).getBoundingClientRect?.().height ?? 0];
                scope.querySelectorAll(selector).forEach((el) => {
                  const range = document.createRange();
                  range.selectNodeContents(el);
                  for (const r of range.getClientRects()) out.push(r.top, r.left, r.width, r.height);
                  const box = (el as HTMLElement).getBoundingClientRect();
                  out.push(box.width, box.height);
                  const parent = el.parentElement?.getBoundingClientRect();
                  if (parent) out.push(parent.width, parent.height);
                });
                style.remove();
                return out.map((n) => Math.round(n)).join(",");
              },
              { css, selector },
            );
          const start = await page.evaluate((selector) => {
            const scope = document.querySelector('[data-ps-widget="PREVIEW"]') ?? document;
            for (const el of scope.querySelectorAll(selector)) {
              const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
              for (let node = walker.nextNode(); node; node = walker.nextNode()) {
                const holder = node.parentElement as HTMLElement | null;
                if (!node.textContent?.trim() || !holder?.getClientRects().length) continue;
                const cs = getComputedStyle(holder);
                const size = parseFloat(cs.fontSize);
                return {
                  size,
                  lh: cs.lineHeight === "normal" ? 1.2 : parseFloat(cs.lineHeight) / size,
                  ls: cs.letterSpacing === "normal" ? 0 : parseFloat(cs.letterSpacing) / size,
                };
              }
            }
            return null;
          }, selector);
          if (!start) continue; // hidden in this layout: nothing to style here
          parts++;
          const before = await footprint("");
          const tries: [string, Record<string, number>][] = [
            ["lh", { lh: start.lh > 1.9 ? start.lh - 0.5 : start.lh + 0.5 }],
            ["size", { size: Math.round(start.size) + 8 }],
            ["ls", { ls: start.ls > 0.2 ? start.ls - 0.1 : start.ls + 0.1 }],
          ];
          for (const [key, style] of tries) {
            const after = await footprint(scopeCss(designCss({ parts: { [selector]: style } }), "PREVIEW"));
            if (after === before) bad.push(`${type} [${look}] ${selector} ${key} (start ${key === "size" ? Math.round(start.size) + "px" : (start as Record<string, number>)[key].toFixed(2)})`);
          }
          continue;
        }
        if (KEY === "vis") {
          // Visible effect: does the part's text get taller between line height 1 and 2.4?
          const heights: number[] = [];
          for (const lh of [1, 2.4]) {
            const css = scopeCss(designCss({ parts: { [selector]: { lh } } }), "PREVIEW");
            heights.push(
              await page.evaluate(
                ({ css, selector }) => {
                  const style = document.createElement("style");
                  style.textContent = css;
                  document.head.append(style);
                  const scope = document.querySelector('[data-ps-widget="PREVIEW"]') ?? document;
                  // Anything that moves: the part's box, where its text sits, and its parent's box.
                  let total = (scope as HTMLElement).getBoundingClientRect?.().height ?? 0;
                  scope.querySelectorAll(selector).forEach((el) => {
                    const range = document.createRange();
                    range.selectNodeContents(el);
                    for (const r of range.getClientRects()) total += r.top * 7 + r.height;
                    total += (el as HTMLElement).getBoundingClientRect().height * 3;
                    total += (el.parentElement?.getBoundingClientRect().height ?? 0) * 5;
                  });
                  style.remove();
                  return total;
                },
                { css, selector },
              ),
            );
          }
          parts++;
          if (heights[0] > 0 && Math.abs(heights[1] - heights[0]) < 1) bad.push(`${type} [${look}] ${selector}: ${heights[0].toFixed(0)}px both`);
          continue;
        }
        const css = scopeCss(designCss({ parts: { [selector]: { [KEY]: VALUE } } }), "PREVIEW");
        const misses: string[] = await page.evaluate(
          ({ css, selector, key, value }) => {
            const style = document.createElement("style");
            style.textContent = css;
            document.head.append(style);
            const out: string[] = [];
            const scope = document.querySelector('[data-ps-widget="PREVIEW"]') ?? document;
            scope.querySelectorAll(selector).forEach((el) => {
              if (!(el as HTMLElement).offsetParent && getComputedStyle(el).position !== "fixed") return;
              const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
              for (let node = walker.nextNode(); node; node = walker.nextNode()) {
                if (!node.textContent?.trim()) continue;
                const holder = node.parentElement!;
                const cs = getComputedStyle(holder);
                const size = parseFloat(cs.fontSize);
                const ok =
                  key === "lh" ? Math.abs(parseFloat(cs.lineHeight) - size * value) < 1 || (cs.lineHeight === "normal" && false)
                  : key === "size" ? Math.abs(size - value) < 0.5
                  : Math.abs(parseFloat(cs.letterSpacing) - size * value) < 0.5;
                if (!ok) out.push(`${holder.tagName.toLowerCase()}.${[...holder.classList].join(".")} (${key === "lh" ? cs.lineHeight : key === "size" ? cs.fontSize : cs.letterSpacing})`);
              }
            });
            style.remove();
            return [...new Set(out)];
          },
          { css, selector, key: KEY, value: VALUE },
        );
        parts++;
        if (misses.length) bad.push(`${type} [${look}] ${selector}: ${misses.slice(0, 3).join(", ")}`);
      }
    }
  }
  await browser.close();
  console.log(`${parts} text parts checked for ${KEY}; ${bad.length} don't fully follow:`);
  console.log(bad.join("\n"));
};
run();
