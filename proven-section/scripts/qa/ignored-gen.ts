/**
 * Step 1 of measuring "options that do nothing" per design (see ignored-measure.mjs).
 * For every section with designs, renders each design (Original + 3) and, per
 * candidate option (select / checkbox / range / color), the same design with that
 * option changed. Writes the HTML files and a jobs.json into OUT.
 *
 *   npx vite-node --config <empty vite config> scripts/qa/ignored-gen.ts <out-dir> [type…]
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { previewDocument, sampleContext } from "../../app/preview/renderer.server.js";
import { stageFor } from "../../app/services/preview.server";
import { defaultSettings, WIDGET_DEFS, type Settings } from "../../app/widgets/registry";
import { applyTemplate, designsFor } from "../../app/widgets/templates";

const OUT = process.argv[2];
const ONLY = process.argv.slice(3);
if (!OUT) throw new Error("usage: ignored-gen.ts <out-dir> [type…]");
mkdirSync(OUT, { recursive: true });
const ASSETS = pathToFileURL(join(process.cwd(), "public")).href + "/";

/** Behaviour and timing options: they change what happens over time or on click, not the first paint. */
const SKIP = /^(look)$|hover|anim|motion|speed|autoplay|delay|interval|duration|open|sticky|trigger|frequency|cookie|seconds|minutes|hours|days|time|show_on|hide_on|mobile|desktop|phone|loop|mute|reveal|scroll|repeat|once|test|transition|effect|pause|swipe|zoom|count_up|counter_anim/;

type Def = { type: string; id?: string; options?: { value: string }[]; min?: number; max?: number; default?: unknown };

function variants(def: Def, current: unknown): unknown[] {
  switch (def.type) {
    case "checkbox":
      return [!current];
    case "select": {
      const others = (def.options ?? []).map((o) => o.value).filter((v) => v !== current);
      return [...new Set([others[0], others[others.length - 1]])].filter((v) => v !== undefined);
    }
    case "range": {
      const value = Number(current ?? def.default ?? def.min ?? 0);
      const far = Math.abs(value - (def.min ?? 0)) > Math.abs((def.max ?? 0) - value) ? def.min : def.max;
      return far === undefined || far === value ? [] : [far];
    }
    case "color":
      return [String(current).toLowerCase() === "#e4007c" ? "#00a37a" : "#e4007c"];
    default:
      return [];
  }
}

const jobs: { type: string; look: string; base: string; variants: { id: string; value: unknown; file: string }[] }[] = [];
let files = 0;
const run = async () => {
  for (const [type, widget] of Object.entries(WIDGET_DEFS)) {
    if (ONLY.length && !ONLY.includes(type)) continue;
    const defaults = defaultSettings(type);
    const designs = designsFor(type, defaults);
    if (!designs.length) continue;
    const defs = (widget.settings as Def[]).filter((def) => def.id && !SKIP.test(def.id) && ["select", "checkbox", "range", "color"].includes(def.type));
    // One item of a numbered list stands for all of them ("icon_1" for icon_1…icon_12).
    const candidates = defs.filter((def) => !/_([2-9]|1[0-2])$/.test(def.id!));
    for (const design of designs) {
      const base = applyTemplate(defaults, design, designs) as Settings;
      const look = String(base.look ?? "classic");
      const render = async (settings: Settings, name: string) => {
        const file = join(OUT, `${type}__${look}__${name}.html`);
        writeFileSync(
          file,
          await previewDocument(type, { settings, context: sampleContext(), stage: stageFor(type), highlight: true, interactive: false, assetBase: ASSETS }),
        );
        files++;
        return file;
      };
      const job = { type, look, base: await render(base, "base"), variants: [] as { id: string; value: unknown; file: string }[] };
      for (const def of candidates) {
        for (const [index, value] of variants(def, base[def.id!]).entries()) {
          job.variants.push({ id: def.id!, value, file: await render({ ...base, [def.id!]: value }, `${def.id}-${index}`) });
        }
      }
      jobs.push(job);
    }
  }
  writeFileSync(join(OUT, "jobs.json"), JSON.stringify(jobs));
  console.log(`${jobs.length} designs, ${files} renders → ${OUT}`);
};
run();
