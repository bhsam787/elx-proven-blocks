/**
 * QA: can every icon and image be picked in the Design tab and resized there? For every
 * section and layout, each visible icon (svg) and image (img) is traced to the part the
 * editor would open when it is clicked (nearest element with a `ps-x__y` class). That
 * part then gets the Design tab's size fields the way the editor paints them
 * (designCss → scopeCss "PREVIEW"), and the icon/image must change size.
 *
 *   npx vite-node --config <empty vite config> scripts/qa/media-size-audit.ts <out-dir> [type…]
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";
import { scopeCss } from "../../app/css/scope";
import { previewDocument, sampleContext } from "../../app/preview/renderer.server.js";
import { stageFor } from "../../app/services/preview.server";
import { designCss, partFields, partKind, type StyleKey } from "../../app/widgets/design";
import { defaultSettings, WIDGET_DEFS, type Settings } from "../../app/widgets/registry";
import { applyTemplate, designsFor } from "../../app/widgets/templates";

const OUT = process.argv[2];
const ONLY = process.argv.slice(3);
if (!OUT) throw new Error("usage: media-size-audit.ts <out-dir> [type…]");
mkdirSync(OUT, { recursive: true });
const ASSETS = pathToFileURL(join(process.cwd(), "public")).href + "/";

type Found = { part: string | null; what: "icon" | "image"; idx: number };

const run = async () => {
  const browser = await chromium.launch({ channel: "msedge" });
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" })).newPage();
  const noPart: string[] = [];
  const noSize: string[] = [];
  const noFields: string[] = [];
  let checked = 0;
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
      const found: Found[] = await page.evaluate(() => {
        const scope = document.querySelector('[data-ps-widget="PREVIEW"]');
        if (!scope) return [];
        const out: { part: string | null; what: "icon" | "image"; idx: number }[] = [];
        const els = [...scope.querySelectorAll("svg, img")].filter((el) => {
          if (el.closest("svg") !== el && el.tagName.toLowerCase() !== "img") return false; // nested svg
          const r = el.getBoundingClientRect();
          return r.width >= 6 && r.height >= 6 && getComputedStyle(el).visibility !== "hidden";
        });
        els.forEach((el, idx) => {
          (el as HTMLElement).dataset.qaMedia = String(idx);
          // The part a click opens (app.widgets.$id.tsx ownPartOf): an icon drawn with the shared
          // ps-icon / ps-icon-badge classes is its own part "<part> .ps-icon(-badge)".
          let node: Element | null = el;
          let part: string | null = null;
          let icon: { node: Element; cls: string } | null = null;
          while (node && node !== scope.parentElement) {
            const name = [...node.classList].find((c) => /^ps-[a-z0-9-]+__[a-z0-9-]+$/.test(c));
            if (name) {
              const mediaPart = /__(media|img|image|thumb|photo|poster|avatar|logo|art|icon|ico|mark|seal|stars|face|initials|dot|check|tick|swatch|flag)$/.test(name);
              part = icon && !(icon.node.parentElement === node && mediaPart) ? `.${name} .${icon.cls}` : "." + name;
              break;
            }
            const cls = node.classList.contains("ps-icon-badge") ? "ps-icon-badge" : node.classList.contains("ps-icon") && !node.parentElement?.closest(".ps-icon-badge") ? "ps-icon" : null;
            if (cls && !icon) icon = { node, cls };
            node = node.parentElement;
          }
          out.push({ part, what: el.tagName.toLowerCase() === "img" ? "image" : "icon", idx });
        });
        return out;
      });
      const byPart = new Map<string, Found[]>();
      for (const item of found) {
        if (!item.part) { noPart.push(`${type}/${look}: ${item.what} #${item.idx} has no part`); continue; }
        byPart.set(item.part, [...(byPart.get(item.part) ?? []), item]);
      }
      if (process.env.SHOW) console.log(type, look, [...byPart.keys()].join(" | "));
      for (const [part, items] of byPart) {
        checked++;
        const kind = partKind(part);
        const fields = partFields(part, kind);
        // What the editor offers (DesignPanel `has`): Icon size where icons are, Photo height for photos
        // outside media parts, a media part's own Width / Height for its photo.
        const groups: { what: "icon" | "image"; keys: StyleKey[] }[] = [];
        if (items.some((i) => i.what === "icon")) groups.push({ what: "icon", keys: ["isz"] });
        if (items.some((i) => i.what === "image")) groups.push({ what: "image", keys: kind === "media" ? (["w", "h"] as StyleKey[]).filter((k) => fields.has(k)) : ["imgh"] });
        let moved = true;
        const failed: string[] = [];
        for (const group of groups) {
          const ids = items.filter((i) => i.what === group.what).map((i) => i.idx);
          if (!group.keys.length) { noFields.push(`${type}/${look}: ${part} (${kind}, ${group.what}) shows no size field`); continue; }
          const read = (css: string) => page.evaluate(({ css, ids }) => {
            const tag = document.createElement("style");
            tag.textContent = css;
            document.head.append(tag);
            const out = ids.map((id: number) => {
              const r = document.querySelector(`[data-qa-media="${id}"]`)!.getBoundingClientRect();
              return `${Math.round(r.width)}x${Math.round(r.height)}`;
            }).join(",");
            tag.remove();
            return out;
          }, { css, ids });
          const before = await read("");
          let ok = false;
          for (const value of [88, 14]) {
            const style = Object.fromEntries(group.keys.map((key) => [key, value]));
            if ((await read(scopeCss(designCss({ root: {}, parts: { [part]: style } }), "PREVIEW"))) !== before) ok = true;
          }
          if (!ok) { moved = false; failed.push(`${group.what} [${group.keys}] ${before}`); }
        }
        const before = failed.join("; ");
        if (!moved) noSize.push(`${type}/${look}: ${part} (${kind}, ${items.length} ${items[0].what}) doesn't resize: ${before}`);
      }
    }
  }
  await browser.close();
  const report = { checked, noPart, noFields, noSize };
  writeFileSync(join(OUT, "media-size-audit.json"), JSON.stringify(report, null, 1));
  console.log(`parts with media: ${checked}; media without a part: ${noPart.length}; parts without size field: ${noFields.length}; size does nothing: ${noSize.length}`);
};
run();
