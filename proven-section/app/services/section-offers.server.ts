import type { AdminApiContext } from "@shopify/shopify-app-react-router/server";
import prisma from "../db.server";
import type { FnOffer } from "../../packages/bundle-core/src/types";
import type { Settings } from "../widgets/registry";
import { compileWidgets } from "./widgets.server";
import { activePlan } from "./plan-state.server";

/**
 * Section offers: store sections that promise money off, priced by the app's
 * own discount (the "ELX Bundles" automatic discount and its Function,
 * extensions/elx-bundle-discount, config FnConfig.o). Built from the
 * published settings of every widget of these types:
 *  - free-gift-progress: 100% off one unit of the gift product (a line the
 *    section added, property _gift) while the rest of the cart reaches the goal;
 *  - second-item-offer: % off the second unit / % off both / an amount off per
 *    pair, in carts that saw the section (cart attribute _elx_s, set by it).
 * The sync itself is in bundles.server.ts (syncSectionOffers / syncBundles),
 * so bundles and sections share one config.
 */

export const OFFER_TYPES = ["free-gift-progress", "second-item-offer"] as const;
export const isOfferType = (type: string) => (OFFER_TYPES as readonly string[]).includes(type);

/** Products a second-item offer's tag can cover (Shopify search, one page). */
const TAG_PRODUCTS_MAX = 250;

export interface OfferSource {
  code: string;
  type: string;
  s: Settings;
}

const OFFER_PRODUCTS = `#graphql
  query ElxOfferProducts($query: String!) {
    products(first: 250, query: $query) {
      nodes { id handle }
      pageInfo { hasNextPage }
    }
  }
`;

type ProductPage = { products: { nodes: { id: string; handle: string }[]; pageInfo: { hasNextPage: boolean } } };

async function searchProducts(admin: AdminApiContext, query: string): Promise<ProductPage["products"]> {
  const response = await admin.graphql(OFFER_PRODUCTS, { variables: { query } });
  const body = (await response.json()) as { data?: ProductPage; errors?: { message: string }[] };
  if (body.errors?.length) throw new Error(body.errors.map((e) => e.message).join("; "));
  return body.data?.products ?? { nodes: [], pageInfo: { hasNextPage: false } };
}

const tail = (value: string) => value.slice(value.lastIndexOf("/") + 1);
/** A value inside Shopify search quotes. */
const quoted = (value: string) => `'${value.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`;
const num = (value: unknown) => {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : 0;
};
const pct = (value: number) => String(Math.round(value * 100) / 100);

/** FnOffer[] from published widget settings (newest first); unknown products are left out with a warning. */
export async function buildSectionOffers(admin: AdminApiContext, sources: OfferSource[]): Promise<{ offers: FnOffer[]; warnings: string[] }> {
  const warnings: string[] = [];
  const gifts = sources.filter((w) => w.type === "free-gift-progress" && num(w.s.threshold) > 0 && String(w.s.gift_product ?? "").trim());
  const seconds = sources.filter((w) => w.type === "second-item-offer" && num(w.s.value) > 0);
  if (!gifts.length && !seconds.length) return { offers: [], warnings };

  // Gift handles → product ids (one search for all of them).
  const handleIds: Record<string, string> = {};
  const handles = [...new Set(gifts.map((w) => String(w.s.gift_product).trim()))].slice(0, 50);
  if (handles.length) {
    const page = await searchProducts(admin, handles.map((h) => `handle:${quoted(h)}`).join(" OR "));
    for (const node of page.nodes) handleIds[node.handle] = tail(node.id);
  }

  // Tags → product ids (one search per tag).
  const tagIds: Record<string, string[]> = {};
  for (const tag of [...new Set(seconds.map((w) => String(w.s.only_tag ?? "").trim().toLowerCase()).filter(Boolean))].slice(0, 10)) {
    const page = await searchProducts(admin, `tag:${quoted(tag)}`);
    tagIds[tag] = page.nodes.map((n) => tail(n.id)).slice(0, TAG_PRODUCTS_MAX);
    if (page.pageInfo.hasNextPage)
      warnings.push(`More than ${TAG_PRODUCTS_MAX} products have the tag “${tag}”: the second-item discount covers the first ${TAG_PRODUCTS_MAX}.`);
  }

  const offers: FnOffer[] = [];
  for (const w of sources) {
    if (w.type === "free-gift-progress" && gifts.includes(w)) {
      const handle = String(w.s.gift_product).trim();
      const id = handleIds[handle];
      if (!id) {
        warnings.push(`Free gift ${w.code}: the gift product “${handle}” wasn't found, so the gift isn't free at checkout.`);
        continue;
      }
      offers.push({ k: "gift", c: w.code, t: Math.round(num(w.s.threshold) * 100), p: id, m: "Free gift" });
    } else if (w.type === "second-item-offer" && seconds.includes(w)) {
      const type = w.s.offer_type === "percent_both" ? "b" : w.s.offer_type === "amount" ? "a" : "s";
      const value = num(w.s.value);
      const tag = String(w.s.only_tag ?? "").trim().toLowerCase();
      const scope = tag ? tagIds[tag] : undefined;
      if (tag && !scope?.length) {
        warnings.push(`Second-item offer ${w.code}: no product has the tag “${tag}”, so no discount applies.`);
        continue;
      }
      const message =
        type === "s"
          ? `${pct(Math.min(value, 100))}% off your second item`
          : type === "b"
            ? `${pct(Math.min(value, 90))}% off when you buy 2`
            : "Buy 2 and save";
      offers.push({ k: "second", c: w.code, ty: type, v: type === "a" ? Math.round(value * 100) : value, ...(scope ? { p: scope } : {}), m: message });
    }
  }
  return { offers, warnings };
}

/** The published offer widgets of a shop (newest first), compiled like the storefront metafield. */
export async function offerSourcesOf(shopId: string): Promise<OfferSource[]> {
  if (!(await activePlan(shopId)).limits.offerDiscounts) return [];
  const widgets = await prisma.widget.findMany({
    where: { shopId, type: { in: [...OFFER_TYPES] } },
    orderBy: { updatedAt: "desc" },
  });
  if (!widgets.length) return [];
  const compiled = compileWidgets(widgets).widgets;
  return widgets.flatMap((w) => (compiled[w.code] ? [{ code: w.code, type: w.type, s: compiled[w.code].s }] : []));
}
