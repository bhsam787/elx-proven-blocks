/** Product data from the three sources (block JSON, /products/<handle>.js, admin preview) in one shape. */
import type { Product, Variant } from "./model";

type AjaxVariant = { id: number; title: string; price: number; compare_at_price?: number | null; available: boolean; options?: string[]; featured_image?: { src?: string } | null };
type AjaxProduct = {
  id: number;
  handle: string;
  title: string;
  url?: string;
  featured_image?: string | null;
  options?: ({ name: string; values: string[] } | string)[];
  variants: AjaxVariant[];
};

/** /products/<handle>.js */
export function fromAjax(p: AjaxProduct): Product {
  return {
    id: String(p.id),
    handle: p.handle,
    title: p.title,
    url: p.url,
    image: p.featured_image || null,
    options: (p.options || []).filter((o): o is { name: string; values: string[] } => typeof o === "object"),
    variants: (p.variants || []).map(
      (v): Variant => ({
        id: String(v.id),
        title: v.title,
        price: Number(v.price) || 0,
        compare: v.compare_at_price ? Number(v.compare_at_price) : null,
        available: v.available !== false,
        options: v.options,
        image: v.featured_image?.src || null,
      }),
    ),
  };
}

/** Block JSON (already in our shape; ids may be numbers). */
export function fromBlock(p: Product | null | undefined): Product | undefined {
  if (!p || !Array.isArray(p.variants)) return undefined;
  return {
    ...p,
    id: String(p.id),
    selected: p.selected ? String(p.selected) : null,
    variants: p.variants.map((v) => ({ ...v, id: String(v.id), price: Number(v.price) || 0, compare: v.compare ? Number(v.compare) : null, available: v.available !== false })),
  };
}
