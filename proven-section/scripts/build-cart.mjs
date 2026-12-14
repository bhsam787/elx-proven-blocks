// Bundles the ELX cart drawer (packages/cart-renderer) into the theme app
// extension's assets: the tiny loader (elx-cart.js) and the full drawer
// (elx-cart-app.js). Run by `npm run dev`, `build` and `deploy`.
import { build } from "esbuild";
import { gzipSync } from "node:zlib";
import { readFileSync } from "node:fs";

const outdir = "extensions/proven-sections/assets";
const entryPoints = {
  "elx-cart": "packages/cart-renderer/src/storefront.ts",
  "elx-cart-app": "packages/cart-renderer/src/cart-app.ts",
};

await build({
  entryPoints,
  bundle: true,
  minify: true,
  format: "iife",
  target: ["es2020", "safari14"],
  legalComments: "none",
  outdir,
  logLevel: "warning",
});

for (const name of Object.keys(entryPoints)) {
  const file = readFileSync(`${outdir}/${name}.js`);
  console.log(`${name}.js: ${(file.length / 1024).toFixed(1)} KB, ${(gzipSync(file).length / 1024).toFixed(1)} KB gzipped`);
}
