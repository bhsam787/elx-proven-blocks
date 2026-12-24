// Where the theme extension's files and the settings forms (defs) are on the server.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
// Built server code lives elsewhere: look from the cwd too.
const firstDir = (candidates) => candidates.find((dir) => fs.existsSync(dir)) ?? candidates[1];
export const EXTENSION_DIR = firstDir([
  path.resolve(here, "../../extensions/proven-sections"),
  path.resolve(process.cwd(), "extensions/proven-sections"),
]);
const DEFS_DIR = firstDir([path.resolve(here, "../widgets/defs"), path.resolve(process.cwd(), "app/widgets/defs")]);
/**
 * Development only: extra folders with section types that aren't in the
 * extension yet (PS_EXTRA_DIRS="/a:/b", each with defs/<type>.json and
 * assets/ps-<type>.js|css). Lets a new type render in previews and QA
 * before it ships.
 */
const EXTRA_DIRS = (process.env.PS_EXTRA_DIRS ?? "").split(path.delimiter).filter((dir) => dir && fs.existsSync(dir));

export const defsDirs = [DEFS_DIR, ...EXTRA_DIRS.map((dir) => path.join(dir, "defs"))];
export const snippetDirs = [path.join(EXTENSION_DIR, "snippets"), ...EXTRA_DIRS.map((dir) => path.join(dir, "snippets"))];
/**
 * The sections' own files as we write them (packages/sections). What the store gets is the
 * minified copy scripts/build-sections.mjs puts in the extension's assets; QA_BUILT=1 uses that one.
 */
const SOURCE_DIR = firstDir([path.resolve(here, "../../packages/sections"), path.resolve(process.cwd(), "packages/sections")]);
const assetDirs = [...(process.env.QA_BUILT ? [] : [SOURCE_DIR]), path.join(EXTENSION_DIR, "assets"), ...EXTRA_DIRS.map((dir) => path.join(dir, "assets"))];

export const findFile = (dirs, name) => dirs.map((dir) => path.join(dir, name)).find((file) => fs.existsSync(file)) ?? null;
/** An extension asset's path, or null. */
export const assetFile = (name) => findFile(assetDirs, name);
/** An extension asset's text ("" when there is none). */
export function readAsset(name) {
  const file = assetFile(name);
  return file ? fs.readFileSync(file, "utf8") : "";
}
