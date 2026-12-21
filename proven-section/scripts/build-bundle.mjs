// Bundles the ELX Bundles storefront widget (packages/bundle-renderer) into the
// theme app extension's assets: elx-bundle.js (CSS inside). Run by `npm run dev`,
// `build` and `deploy`.
import { build } from "esbuild";
import { gzipSync } from "node:zlib";
import { readFileSync } from "node:fs";

const out = "extensions/proven-sections/assets/elx-bundle.js";

await build({
  entryPoints: ["packages/bundle-renderer/src/storefront.ts"],
  bundle: true,
  minify: true,
  format: "iife",
  target: ["es2019", "safari14"],
  legalComments: "none",
  outfile: out,
  logLevel: "warning",
});

const file = readFileSync(out);
console.log(`elx-bundle.js: ${(file.length / 1024).toFixed(1)} KB, ${(gzipSync(file).length / 1024).toFixed(1)} KB gzipped`);
