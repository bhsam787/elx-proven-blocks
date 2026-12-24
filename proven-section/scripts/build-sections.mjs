// Minifies the storefront sections (packages/sections/ps-*.js|css) into the theme
// app extension's assets. Shopify serves those files as they are, so the small ones
// are what shoppers download. Run by `npm run dev`, `build` and `deploy`; while the
// app runs in development, vite.config.js runs it again after every change.
import { transform } from "esbuild";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const SOURCES = path.join(root, "packages/sections");
const OUT = path.join(root, "extensions/proven-sections/assets");
const isSource = (name) => /^ps-[\w-]+\.(js|css)$/.test(name);

export async function buildSection(name) {
  if (!isSource(name)) return "";
  const source = readFileSync(path.join(SOURCES, name), "utf8");
  // esnext: only smaller, never rewritten for older browsers.
  const { code } = await transform(source, { loader: name.endsWith(".css") ? "css" : "js", minify: true, target: "esnext", legalComments: "none", sourcefile: name });
  const file = path.join(OUT, name);
  let known = "";
  try {
    known = readFileSync(file, "utf8");
  } catch {
    // New section.
  }
  // Unchanged files are left alone: `shopify app dev` uploads whatever is written.
  if (known !== code) writeFileSync(file, code);
  return code;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const names = readdirSync(SOURCES).filter(isSource);
  const built = await Promise.all(names.map(buildSection));
  const kb = (ending) => (names.reduce((sum, name, i) => sum + (name.endsWith(ending) ? gzipSync(built[i]).length : 0), 0) / 1024).toFixed(0);
  console.log(`Sections: ${names.length} files, ${kb(".js")} KB of JS and ${kb(".css")} KB of CSS gzipped (a page loads only its own sections)`);
  const old = readdirSync(OUT).filter((name) => isSource(name) && !names.includes(name));
  if (old.length) console.warn(`No source any more, delete them: ${old.join(", ")}`);
}
