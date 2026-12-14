/**
 * Shopify AJAX Cart API (storefront). Uses the page's original `fetch`
 * (saved by the loader before it wraps fetch), so the drawer's own requests
 * never look like theme requests to the takeover.
 */
import type { CardProduct, Cart } from "../../cart-core/src/types";
import { CartError, type AddItem, type CartOps } from "./behavior";

declare global {
  interface Window {
    __elxCartFetch?: typeof fetch;
  }
}

export interface ProductJs {
  id: number;
  handle: string;
  title: string;
  url?: string;
  featured_image?: string | null;
  images?: string[];
  price: number;
  compare_at_price: number | null;
  available: boolean;
  variants: {
    id: number;
    title: string;
    price: number;
    compare_at_price: number | null;
    available: boolean;
    featured_image?: { src: string } | null;
    selling_plan_allocations?: { selling_plan_id: number; price: number }[];
  }[];
  selling_plan_groups?: { selling_plans: { id: number; name: string }[] }[];
  requires_selling_plan?: boolean;
}

const withSlash = (path: string) => (path.endsWith("/") ? path : `${path}/`);

export function toCard(product: ProductJs): CardProduct {
  const image = product.featured_image ?? product.images?.[0] ?? null;
  return {
    id: product.id,
    handle: product.handle,
    title: product.title,
    url: product.url ?? `/products/${product.handle}`,
    image: image && image.startsWith("//") ? `https:${image}` : image,
    price: product.price,
    compare_at_price: product.compare_at_price,
    available: product.available,
    variants: product.variants.map((variant) => ({
      id: variant.id,
      title: variant.title,
      price: variant.price,
      compare_at_price: variant.compare_at_price,
      available: variant.available,
    })),
  };
}

export interface CartApi extends CartOps {
  get(): Promise<Cart>;
  /** Section HTML from the last write (theme bubble re-render). */
  sections: Record<string, string | null>;
  product(handle: string): Promise<ProductJs | null>;
  recommendations(productId: number, limit: number, intent: "related" | "complementary"): Promise<CardProduct[]>;
  collection(handle: string, limit: number): Promise<CardProduct[]>;
}

/**
 * @param root Shopify.routes.root ("/" or "/de/").
 * @param sectionIds Theme sections to re-render with each write (cart bubble…).
 */
export function createCartApi(root: string, sectionIds: () => string[]): CartApi {
  const base = withSlash(root || "/");
  // A hung request must not block the drawer's queue for good.
  const timeout = () => (typeof AbortSignal !== "undefined" && "timeout" in AbortSignal ? AbortSignal.timeout(15000) : undefined);
  const request = (input: string, init: RequestInit = {}) =>
    (window.__elxCartFetch ?? window.fetch.bind(window))(input, { ...init, signal: init.signal ?? timeout() });
  const products = new Map<string, Promise<ProductJs | null>>();

  async function json<T>(response: Response): Promise<T> {
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new CartError(body.description || body.message || "", response.status);
    return body as T;
  }

  const get = () => request(`${base}cart.js`, { headers: { Accept: "application/json" } }).then((response) => json<Cart>(response));

  async function write(path: string, body: Record<string, unknown>): Promise<Cart> {
    const sections = sectionIds();
    const response = await request(`${base}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(sections.length ? { ...body, sections: sections.join(","), sections_url: location.pathname } : body),
    });
    const result = await json<Cart & { sections?: Record<string, string | null> }>(response);
    api.sections = result.sections ?? {};
    // add.js answers with the added items only.
    return path === "cart/add.js" ? get() : result;
  }

  const api: CartApi = {
    sections: {},
    get,
    change: (key, quantity, sellingPlan) =>
      write("cart/change.js", { id: key, quantity, ...(sellingPlan !== undefined && { selling_plan: sellingPlan }) }),
    add: (items: AddItem[]) => write("cart/add.js", { items }),
    setDiscounts: (codes) => write("cart/update.js", { discount: codes.join(",") }),
    setNote: (note) => write("cart/update.js", { note }),
    async variantOf(handle) {
      const product = await api.product(handle);
      return product?.variants.find((variant) => variant.available)?.id ?? null;
    },
    product(handle) {
      if (!handle) return Promise.resolve(null);
      let pending = products.get(handle);
      if (!pending) {
        pending = request(`${base}products/${encodeURIComponent(handle)}.js`, { headers: { Accept: "application/json" } })
          .then((response) => (response.ok ? (response.json() as Promise<ProductJs>) : null))
          .catch(() => null);
        products.set(handle, pending);
      }
      return pending;
    },
    async recommendations(productId, limit, intent) {
      try {
        const response = await request(`${base}recommendations/products.json?product_id=${productId}&limit=${limit}&intent=${intent}`, { headers: { Accept: "application/json" } });
        if (!response.ok) return [];
        const body = (await response.json()) as { products?: ProductJs[] };
        const list = (body.products ?? []).map(toCard);
        // Complementary needs the merchant's Search & Discovery setup; without it, show related products.
        return list.length || intent !== "complementary" ? list : api.recommendations(productId, limit, "related");
      } catch {
        return [];
      }
    },
    async collection(handle, limit) {
      try {
        const response = await request(`${base}collections/${encodeURIComponent(handle)}/products.json?limit=${limit}`, { headers: { Accept: "application/json" } });
        if (!response.ok) return [];
        const body = (await response.json()) as { products?: { handle: string }[] };
        // products.json has shop-currency prices: read each product's .js for the shopper's currency.
        const list = await Promise.all((body.products ?? []).map((item) => api.product(item.handle)));
        return list.filter((item): item is ProductJs => Boolean(item)).map(toCard);
      } catch {
        return [];
      }
    },
  };
  return api;
}
