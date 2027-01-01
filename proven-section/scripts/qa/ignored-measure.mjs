/**
 * Step 2: screenshots every render from ignored-gen.ts and finds, per section and
 * design, the options whose change makes no visible difference (at 1280px and 390px).
 * An option is hidden for a design only when it DOES change something in another
 * design of the same section (so it isn't an interaction-only option). Options that
 * change nothing in any design are listed as "dead" for a person to look at.
 * Writes app/widgets/ignoredSettings.ts.
 *
 *   node scripts/qa/ignored-measure.mjs <out-dir>
 */
import process from "node:process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";

const OUT = process.argv[2];
const jobs = JSON.parse(readFileSync(join(OUT, "jobs.json"), "utf8"));
const browser = await chromium.launch({ channel: "msedge" });

async function shooter(width) {
  const context = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: "reduce" });
  const page = await context.newPage();
  return async (file) => {
    await page.goto(pathToFileURL(file).href);
    await page.waitForFunction(() => [...document.images].every((img) => img.complete), null, { timeout: 4000 }).catch(() => {});
    await page.waitForTimeout(250);
    const target = await page.$(".ps-highlight");
    if (!target) return null;
    const box = await target.boundingBox();
    if (!box || box.height < 2) return "empty";
    return (await target.screenshot({ animations: "disabled", timeout: 8000 }).catch(() => null))?.toString("base64") ?? null;
  };
}

/** changed[type][id] = Set of looks where the option changes the picture; same[type][id] = looks where it doesn't. */
const changed = {};
const same = {};
const unstable = [];
const note = (map, type, id, look) => ((map[type] ??= {})[id] ??= new Set()).add(look);

let done = 0;
const queue = [...jobs];
async function worker() {
  const wide = await shooter(1280);
  const narrow = await shooter(390);
  for (let job = queue.shift(); job; job = queue.shift()) {
    const base = await wide(job.base);
    const again = await wide(job.base);
    if (!base || base === "empty" || base !== again) {
      unstable.push(`${job.type}/${job.look}`);
      continue;
    }
    const baseNarrow = await narrow(job.base);
    const byId = {};
    for (const variant of job.variants) {
      if (byId[variant.id]) continue; // already changes the picture with another value
      const shot = await wide(variant.file);
      let differs = shot !== base;
      if (!differs) differs = (await narrow(variant.file)) !== baseNarrow;
      if (differs) byId[variant.id] = true;
    }
    for (const variant of job.variants) note(byId[variant.id] ? changed : same, job.type, variant.id, job.look);
    if (++done % 20 === 0) console.log(`${done}/${jobs.length}`);
  }
}
await Promise.all([worker(), worker(), worker(), worker()]);
await browser.close();

const ignored = {};
const NEVER_HIDE = /^(margin_top|margin_bottom|x_\d+|y_\d+|close_hour|open_hour|lightbox|fallback|hint|intent|show_other|auto_points|limit|collapse_after|select_size)$/;
const HIDE_ONLY = /^(layout|columns|align|alignment|style|item_style|card_style|text_position|label_position|label_width|row2_style|full_width|dividers|borders|zebra|show_border|show_arrows|show_ends|fade_edges|mode|marker|ratio|size|theme_bar|icon_style)$/;
const dead = [];
for (const [type, ids] of Object.entries(same)) {
  for (const [id, looks] of Object.entries(ids)) {
    const works = changed[type]?.[id];
    if (!works?.size) {
      dead.push(`${type}.${id}`);
      continue;
    }
    // Never hidden: outside spacing (the crop can't see margins), positions and
    // behaviour that a still screenshot can't show (hours, clicks, fallbacks, limits).
    // Only structural options are hidden. Colours, radius, icons, images and data
    // options often need another setting or content first (a background, "Step
    // marker: Icon", an image, a quiz click), which this check doesn't try.
    if (NEVER_HIDE.test(id) || !HIDE_ONLY.test(id)) continue;
    for (const look of looks) ((ignored[type] ??= {})[look] ??= []).push(id);
  }
}

// Checked by hand in the real editor (QA 2026-12-20), mostly in animated layouts the
// screenshot check skips as unstable. Merged into the measured list.
const MANUAL = {
  "atc-cheer": { stamp: ["position"], bubble: ["position"] },
  "before-after": { panel: ["aspect"] },
  "benefit-checklist": { numbered: ["layout"], panel: ["layout"] },
  "bento-gallery": { film: ["pattern", "row_height", "header_align"], masonry: ["pattern", "row_height"], spotlight: ["pattern"] },
  "bestseller-badge": { ribbon: ["layout"] },
  "addon-extras": { rail: ["layout"] },
  "blog-posts": { list: ["ratio", "card_style"], numbered: ["ratio", "card_style"], cover: ["card_style", "layout"] },
  "complete-the-look": { board: ["layout"], bundle: ["layout"], editorial: ["layout"] },
  "delivery-promise": { ticket: ["layout"] },
  faq: { chat: ["item_style"], tiles: ["item_style"] },
  "feature-callouts": { diagram: ["layout"], overlay: ["layout"], row: ["layout"] },
  "hero-slideshow": { split: ["content_box"], overlap: ["position_1", "content_box"], caption: ["position_1"] },
  "how-it-works": { zigzag: ["layout"], arrows: ["layout"], panels: ["layout"] },
  ingredients: { index: ["layout"], mosaic: ["layout"], badges: ["layout", "media_style"] },
  "limited-edition": { bar: ["layout"] },
  "product-spotlight": { overlay: ["option_style", "image_ratio", "card_style"], centered: ["image_side"], compact: ["image_side"] },
  "promo-banner": { ticket: ["image_side"], poster: ["image_side"], headline: ["image_side"] },
  "purchase-counter": { stat: ["layout"] },
  "sale-tiles": { tickets: ["layout"], ladder: ["layout"] },
  "split-hero": { versus: ["text_position"], arch: ["text_position"] },
  "stats-counter": { spotlight: ["layout", "dividers"], milestones: ["layout", "dividers"], ledger: ["align", "layout"] },
  "store-rating": { scorecard: ["side"], split: ["side"], capsule: ["side"] },
  "text-marquee": { ribbon: ["row2_style"], chips: ["row2_style"], capsule: ["row2_style"] },
  "video-spotlight": { overlay: ["layout"], cinema: ["layout"], reel: ["aspect"] },
  "whats-inside": { zigzag: ["layout"], unboxing: ["show_border"], packing: ["layout"] },
  "video-reels": { list: ["layout"], spotlight: ["layout"] },
  "why-loved": { bento: ["ratio", "layout"], split: ["layout", "ratio"], swipe: ["ratio", "layout"] },
};
for (const [type, looks] of Object.entries(MANUAL))
  for (const [look, ids] of Object.entries(looks)) {
    const list = ((ignored[type] ??= {})[look] ??= []);
    for (const id of ids) if (!list.includes(id)) list.push(id);
  }

const body = Object.entries(ignored)
  .sort(([a], [b]) => a.localeCompare(b))
  .map(
    ([type, looks]) =>
      `  ${JSON.stringify(type)}: {\n${Object.entries(looks)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([look, ids]) => `    ${JSON.stringify(look)}: ${JSON.stringify(ids.sort())},`)
        .join("\n")}\n  },`,
  )
  .join("\n");
writeFileSync(
  "app/widgets/ignoredSettings.ts",
  `/**
 * Options that change nothing while a design (the "look" setting) is picked, so the
 * editor hides them for that design. Generated by scripts/qa/ignored-gen.ts +
 * ignored-measure.mjs: each option was changed in each design and the preview
 * compared at 1280px and 390px. An option is listed for a design only when it works
 * in another design of the same section. Numbered list fields are measured on item 1
 * and apply to every item ("icon_1" hides icon_1…icon_12). Re-run after changing a
 * section's CSS or settings.
 */
const IGNORED: Record<string, Record<string, string[]>> = {
${body}
};

/** Setting ids to hide in the editor for this section and design. */
export function ignoredSettings(type: string, look: unknown): string[] {
  const ids = IGNORED[type]?.[String(look || "classic")] ?? [];
  return ids.flatMap((id) => {
    const stem = /^(.*)_1$/.exec(id)?.[1];
    return stem ? Array.from({ length: 12 }, (_, i) => \`\${stem}_\${i + 1}\`) : [id];
  });
}
`,
);
console.log(`unstable (skipped): ${unstable.length}`, unstable.join(" "));
console.log(`dead everywhere (${dead.length}):`, dead.join(" "));
console.log("wrote app/widgets/ignoredSettings.ts");
