/**
 * Step 1 of "arrangement choices that look the same on phones" (see phone-layouts-measure.mjs).
 * For every section with an Arrangement (`layout`) or FAQ "Questions in" (`columns`) choice,
 * renders each design with every value of that choice. Skips designs that hide the choice
 * (ignoredSettings). Writes HTML files and jobs.json into OUT.
 *
 *   npx vite-node --config <empty vite config> scripts/qa/phone-layouts-gen.ts <out-dir> [type…]
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { previewDocument, sampleContext } from "../../app/preview/renderer.server.js";
import { stageFor } from "../../app/services/preview.server";
import { ignoredSettings } from "../../app/widgets/ignoredSettings";
import { defaultSettings, WIDGET_DEFS, type Settings } from "../../app/widgets/registry";
import { applyTemplate, designsFor } from "../../app/widgets/templates";

const OUT = process.argv[2];
const ONLY = process.argv.slice(3);
if (!OUT) throw new Error("usage: phone-layouts-gen.ts <out-dir> [type…]");
mkdirSync(OUT, { recursive: true });
const ASSETS = pathToFileURL(join(process.cwd(), "public")).href + "/";
const CHOICES = new Set(["layout", "columns"]);

type Def = { type: string; id?: string; options?: { value: string }[] };
const jobs: { type: string; look: string; id: string; renders: { value: string; file: string }[] }[] = [];

const run = async () => {
  for (const [type, widget] of Object.entries(WIDGET_DEFS)) {
    if (ONLY.length && !ONLY.includes(type)) continue;
    const defs = (widget.settings as Def[]).filter((def) => def.type === "select" && def.id && CHOICES.has(def.id) && (def.options?.length ?? 0) > 1);
    if (!defs.length) continue;
    const defaults = defaultSettings(type);
    const designs = designsFor(type, defaults);
    const bases = designs.length ? designs.map((design) => applyTemplate(defaults, design, designs) as Settings) : [defaults];
    for (const base of bases) {
      const look = String(base.look ?? "classic");
      const hidden = ignoredSettings(type, look);
      for (const def of defs) {
        if (hidden.includes(def.id!)) continue;
        const job = { type, look, id: def.id!, renders: [] as { value: string; file: string }[] };
        for (const { value } of def.options!) {
          const file = join(OUT, `${type}__${look}__${def.id}-${value}.html`);
          writeFileSync(
            file,
            await previewDocument(type, { settings: { ...base, [def.id!]: value }, context: sampleContext(), stage: stageFor(type), highlight: true, interactive: false, assetBase: ASSETS }),
          );
          job.renders.push({ value, file });
        }
        jobs.push(job);
      }
    }
  }
  writeFileSync(join(OUT, "jobs.json"), JSON.stringify(jobs));
  console.log(`${jobs.length} choices → ${OUT}`);
};
run();
