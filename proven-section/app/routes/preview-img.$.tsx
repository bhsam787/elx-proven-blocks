import fs from "node:fs/promises";
import path from "node:path";
import type { LoaderFunctionArgs } from "react-router";

/**
 * Sample photos for the admin previews, with a browser cache (the static
 * /samples/ files are served "no-cache", so every preview re-checked every
 * photo through the tunnel). /preview-img/t/<file> is the small copy made by
 * scripts/samples/make-thumbs.py (falls back to the original), /preview-img/f/<file> the original.
 */
const ROOT = path.resolve(process.cwd(), "public/samples");
const TYPES: Record<string, string> = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".svg": "image/svg+xml" };

export const loader = async ({ params }: LoaderFunctionArgs) => {
  const [size, ...rest] = (params["*"] ?? "").split("/");
  const rel = path.normalize(rest.join("/"));
  const type = TYPES[path.extname(rel).toLowerCase()];
  if (!type || rel.startsWith("..") || path.isAbsolute(rel) || (size !== "t" && size !== "f")) {
    return new Response("Not found", { status: 404 });
  }
  const candidates = size === "t" ? [path.join(ROOT, "_t", rel), path.join(ROOT, rel)] : [path.join(ROOT, rel)];
  for (const file of candidates) {
    if (!file.startsWith(ROOT + path.sep)) continue;
    try {
      const body = await fs.readFile(file);
      return new Response(body, {
        headers: { "Content-Type": type, "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800" },
      });
    } catch {
      // try the next candidate
    }
  }
  return new Response("Not found", { status: 404 });
};
