// The first paint of a section: runs the same html() the browser runs
// (assets/ps-<type>.js on assets/ps-core.js) while publishing, so the block can
// print the finished section. Contract: docs/SECTION_CONTRACT.md.
import fs from "node:fs";
import vm from "node:vm";
import { assetFile, readAsset } from "./files.server.js";

// html() must give the same result here and in the browser, whenever it runs.
const FROZEN = `
  Date = class { constructor() { throw new Error("html() can't use the date: do that in mount()"); } static now() { return new Date(); } };
  Math.random = () => { throw new Error("html() can't use random numbers: do that in mount()"); };`;
const scripts = new Map();
const compiled = (name) => {
  const file = assetFile(name);
  if (!file) return null;
  const { mtimeMs } = fs.statSync(file);
  const known = scripts.get(name);
  if (known?.mtimeMs === mtimeMs) return known.script;
  const script = new vm.Script(readAsset(name), { filename: name });
  scripts.set(name, { mtimeMs, script });
  return script;
};

/** @type {Map<string, { box: vm.Context, core: vm.Script, own: vm.Script }>} */
const rooms = new Map();
/** The type's renderer in a room of its own: no page, no Node, nothing shared with other types. */
function roomFor(type) {
  const core = compiled("ps-core.js");
  const own = compiled(`ps-${type}.js`);
  if (!core || !own) return null;
  const known = rooms.get(type);
  if (known?.core === core && known.own === own) return known.box;
  const box = vm.createContext({ console });
  vm.runInContext(`var window = globalThis; ${FROZEN}`, box);
  core.runInContext(box, { timeout: 500 });
  vm.runInContext("var PSQ = [];", box);
  own.runInContext(box, { timeout: 500 });
  rooms.set(type, { box, core, own });
  return box;
}
const run = (type, input, code) => {
  const box = roomFor(type);
  if (!box) return null;
  box.input = JSON.stringify(input);
  return vm.runInContext(code, box, { timeout: 500 });
};

/**
 * What the block prints for these settings (`h` in the metafield): the root's
 * attributes, ">" and the markup, with tokens the block fills in. Null when it
 * can't be prepared; the browser then draws the section itself.
 * @param {string} type
 * @param {Record<string, unknown>} settings
 * @returns {string | null}
 */
export function prepareHtml(type, settings) {
  try {
    return run(type, { type, id: "ps-[[id]]", block: "[[id]]", s: settings, ctx: {} }, "PS.prepare(PSQ[0][1], JSON.parse(input))");
  } catch (error) {
    console.error(`Preparing ${type} failed (it is published without its first paint)`, error);
    return null;
  }
}

/**
 * A section's (or a Custom data row's) published copy with its prepared HTML:
 * `h` for the main language, `hl` per translated language.
 * @template {{ s: Record<string, unknown>, l?: Record<string, Record<string, unknown>> }} T
 * @param {string} type
 * @param {T} copy
 * @returns {T & { h?: string, hl?: Record<string, string> }}
 */
export function withHtml(type, copy) {
  const h = prepareHtml(type, copy.s);
  if (!h) return copy;
  const hl = Object.fromEntries(Object.entries(copy.l ?? {}).flatMap(([locale, s]) => {
    const html = prepareHtml(type, s);
    return html ? [[locale, html]] : [];
  }));
  return { ...copy, h, ...(Object.keys(hl).length ? { hl } : {}) };
}

/** The type's own root class with its default look, e.g. "ps-bar" (null: it has no script). */
export function rootClass(type, settings) {
  try {
    return run(type, { type, s: settings, ctx: {} }, "PSQ[0][1].cls(JSON.parse(input), PS)?.trim().split(/\\s+/)[0]") || null;
  } catch {
    return null;
  }
}
