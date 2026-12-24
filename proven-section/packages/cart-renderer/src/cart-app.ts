/**
 * The full storefront drawer, bundled as elx-cart-app.js and loaded by the
 * loader (storefront.ts) when the page is idle or on first use.
 */
import type {
  Block,
  CardProduct,
  Cart,
  CartDesign,
  CartLine,
} from "../../cart-core/src/types";
import type { CompiledCart } from "../../cart-core/src/compile";
import { applyTranslations, t } from "../../cart-core/src/translations";
import { attachDrawer, type DrawerController } from "./behavior";
import { createCartApi, toCard, type ProductJs } from "./cartApi";
import type { RenderContext } from "./context";
import { formatMoney } from "./money";
import { goalGifts } from "./render";
import { drawerCss } from "./styles";

/** What the app embed prints (blocks/cart-drawer.liquid). */
export interface EmbedData {
  design: CompiledCart;
  /** The shopper's language (proven.cart_t_<locale>). */
  t: Record<string, string> | null;
  cart: Cart;
  money: string;
  locale: string;
  routes: { root: string; cart: string };
  app: string;
  selector?: string;
  designMode: boolean;
  notice?: string;
  pay: string[];
  /** Inventory left per variant id of the page-load cart (low-stock flags). */
  stock?: Record<string, number>;
  /** Market handle and presentment currency (rewards thresholds per market). */
  market?: string;
  currency?: string;
}

export interface CartAppHandle {
  open(trigger: HTMLElement | null, added?: number[]): void;
  close(): void;
  refresh(): Promise<void>;
}

export interface CartApp {
  mount(data: EmbedData): CartAppHandle;
}

const PHONE = "(max-width: 749px)";
const SOURCE = "elx-cart";

const allBlocks = (design: CartDesign): Block[] => [
  ...design.body,
  ...design.footer,
  ...design.empty,
];

/** Theme sections that show the cart count (re-rendered with each write). */
function bubbleSections(): string[] {
  const ids = [
    ...document.querySelectorAll<HTMLElement>(
      "cart-items-component[data-section-id]",
    ),
  ].map((el) => el.dataset.sectionId!);
  if (document.getElementById("cart-icon-bubble")) ids.push("cart-icon-bubble");
  return [...new Set(ids)].slice(0, 5);
}

/** Tells the theme the cart changed (count bubble, Horizon cart components). Same as PS.addToCart. */
function syncTheme(cart: Cart, sections: Record<string, string | null>) {
  const bubbleHtml = sections["cart-icon-bubble"];
  const bubble = document.getElementById("cart-icon-bubble");
  if (bubble && bubbleHtml) {
    const fresh = new DOMParser()
      .parseFromString(bubbleHtml, "text/html")
      .querySelector(".shopify-section");
    if (fresh) bubble.innerHTML = fresh.innerHTML;
  }
  const detail = {
    resource: cart,
    sourceId: SOURCE,
    data: { source: SOURCE, itemCount: cart.item_count, sections },
  };
  for (const name of ["cart:refresh", "cart:update", "cart:updated"])
    document.documentElement.dispatchEvent(
      new CustomEvent(name, { bubbles: true, detail }),
    );
  const event = new Event("shopify:cart:lines-update", {
    bubbles: true,
    cancelable: true,
  }) as Event & Record<string, unknown>;
  event.action = "update";
  event.lines = [];
  event.promise = Promise.resolve({
    cart: { totalQuantity: cart.item_count },
    detail: {
      source: SOURCE,
      sourceId: SOURCE,
      itemCount: cart.item_count,
      items: cart.items,
      sections,
    },
  });
  document.documentElement.dispatchEvent(event);
}

/** Express checkout buttons: cloned from the embed's <template> into the host (light DOM, slotted). */
function expressButtons(host: HTMLElement): boolean {
  const template = document.getElementById(
    "elx-cart-express",
  ) as HTMLTemplateElement | null;
  if (!template?.content.childNodes.length) return false;
  const holder = document.createElement("div");
  holder.slot = "express";
  holder.className =
    "additional-checkout-buttons additional-checkout-buttons--vertical";
  holder.appendChild(template.content.cloneNode(true));
  // Cloned scripts don't run: recreate them.
  holder.querySelectorAll("script").forEach((old) => {
    const script = document.createElement("script");
    for (const attr of old.attributes)
      script.setAttribute(attr.name, attr.value);
    script.textContent = old.textContent;
    old.replaceWith(script);
  });
  host.appendChild(holder);
  return true;
}

/** A cookie value; one that isn't valid URL encoding is read as it is. */
function decoded(value = ""): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function publish(name: string, detail?: Record<string, unknown>) {
  try {
    (
      window as unknown as {
        Shopify?: { analytics?: { publish?: (n: string, d: unknown) => void } };
      }
    ).Shopify?.analytics?.publish?.("elx_cart", { action: name, ...detail });
  } catch {
    // Analytics are optional.
  }
}

const app: CartApp = {
  mount(data) {
    const design = applyTranslations(
      data.design as unknown as CartDesign,
      data.t,
    );
    const root = window.Shopify?.routes?.root || data.routes.root || "/";
    const api = createCartApi(root, bubbleSections);
    const phone = window.matchMedia(PHONE);
    const rate = Number(window.Shopify?.currency?.rate) || 1;

    const host = document.createElement("elx-cart-drawer");
    host.id = "elx-cart-drawer";
    host.style.setProperty("display", "block", "important");
    host.inert = true;
    const shadow = host.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = drawerCss(design);
    const mount = document.createElement("div");
    shadow.append(style, mount);
    document.body.appendChild(host);
    const express =
      allBlocks(design).some((block) => block.type === "express") &&
      expressButtons(host);

    const ctx: RenderContext = {
      money: (cents) => formatMoney(cents, data.money),
      rate,
      locale: data.locale,
      market: data.market,
      currency: data.currency || window.Shopify?.currency?.active,
      ui: (word) => t(word, data.locale, data.t),
      routes: {
        root,
        cart: data.routes.cart || `${root}cart`,
        checkout: `${root.endsWith("/") ? root : `${root}/`}checkout`,
      },
      device: phone.matches ? "phone" : "desktop",
      products: {},
      addons: {},
      paymentIcons: data.pay ?? [],
      stock: data.stock,
      express,
      state: {},
    };
    // A discount link (?discount=CODE, or Shopify's /discount/CODE cookie): applied to the
    // cart once per visit (only checkout reads the cookie), with the code row open.
    const URL_CODE_KEY = "elx-cart-url-code";
    const cookieCode = document.cookie.match(
      /(?:^|;\s*)discount_code=([^;]+)/,
    )?.[1];
    const linkCode = (
      new URLSearchParams(location.search).get("discount") ||
      decoded(cookieCode)
    ).trim();
    let pendingCode = "";
    let linkApply: Promise<void> | null = null;
    // Bumped on each drawer cart write: a /cart.js read that started before it is stale.
    let writes = 0;
    if (linkCode) {
      ctx.state.discountOpen = true;
      try {
        if (sessionStorage.getItem(URL_CODE_KEY) !== linkCode)
          pendingCode = linkCode;
      } catch {
        pendingCode = linkCode;
      }
    }
    const applyLinkCode = async (cart: Cart) => {
      if (!pendingCode || !cart.item_count) return;
      const code = pendingCode;
      pendingCode = "";
      try {
        sessionStorage.setItem(URL_CODE_KEY, code);
      } catch {
        // Private mode: applied once per page.
      }
      if (
        (cart.discount_codes ?? []).some(
          (item) =>
            item.code.toLowerCase() === code.toLowerCase() && item.applicable,
        )
      )
        return;
      linkApply = controller.applyCode(code).finally(() => (linkApply = null));
      await linkApply;
    };

    // ---- Product data for lines (compare-at, selling plans), upsells, gifts, add-ons.
    const items = allBlocks(design).find((block) => block.type === "items");
    const needsLineData =
      items?.type === "items" &&
      (items.showCompareAt || items.subscribe?.enabled);
    const productCache = new Map<string, ProductJs | null>();

    function enrich(cart: Cart): Cart {
      if (!needsLineData) return cart;
      return {
        ...cart,
        items: cart.items.map((line) => {
          const product = productCache.get(
            (line as CartLine & { handle?: string }).handle ?? "",
          );
          if (!product) return line;
          const variant = product.variants.find(
            (item) => item.id === line.variant_id,
          );
          const names = new Map<number, string>();
          product.selling_plan_groups?.forEach((group) =>
            group.selling_plans.forEach((plan) =>
              names.set(plan.id, plan.name),
            ),
          );
          return {
            ...line,
            compare_at_price: variant?.compare_at_price ?? null,
            selling_plans: (variant?.selling_plan_allocations ?? []).map(
              (allocation) => ({
                id: allocation.selling_plan_id,
                name: names.get(allocation.selling_plan_id) ?? "",
                price: allocation.price,
              }),
            ),
          };
        }),
      };
    }

    async function loadLineData(cart: Cart) {
      if (!needsLineData) return false;
      const missing = [
        ...new Set(
          cart.items
            .map((line) => (line as CartLine & { handle?: string }).handle)
            .filter(
              (handle): handle is string =>
                Boolean(handle) && !productCache.has(handle!),
            ),
        ),
      ];
      if (!missing.length) return false;
      await Promise.all(
        missing.map(async (handle) =>
          productCache.set(handle, await api.product(handle)),
        ),
      );
      return true;
    }

    let recsFor = "";
    async function loadProducts(cart: Cart) {
      const firstProduct = cart.items[0]?.product_id ?? 0;
      const key = String(firstProduct);
      if (key === recsFor) return false;
      recsFor = key;
      const products: Record<string, CardProduct[]> = {};
      const addons: Record<string, CardProduct | undefined> = {};
      await Promise.all(
        // An empty cart only shows the empty blocks: the others load with the first item.
        (firstProduct ? allBlocks(design) : design.empty).map(async (block) => {
          // One failing request (rate limit, missing product) leaves only its own block empty.
          try {
            if (block.type === "upsell") {
              const limit = Math.min(
                12,
                block.limit + (block.hideInCart ? cart.items.length : 0),
              );
              if (block.source === "products")
                products[block.id] = await refs(
                  block.products.map((ref) => ref.handle),
                );
              else if (block.source === "collection" && block.collection)
                products[block.id] = await api.collection(
                  block.collection.handle,
                  limit,
                );
              else if (firstProduct)
                products[block.id] = await api.recommendations(
                  firstProduct,
                  limit,
                  block.intent ?? "related",
                );
            } else if (block.type === "gift")
              products[block.id] = await refs(
                block.products.map((ref) => ref.handle),
              );
            else if (block.type === "rewards")
              // Every tier's gifts (picker + auto-add), each product once.
              products[block.id] = await refs([
                ...new Set(
                  block.goals.flatMap((goal) =>
                    goalGifts(goal).map((ref) => ref.handle),
                  ),
                ),
              ]);
            else if (block.type === "addon" && block.product)
              addons[block.id] = (await refs([block.product.handle]))[0];
          } catch (error) {
            console.warn("[elx-cart] products for", block.type, error);
          }
        }),
      );
      // The cart changed meanwhile: a newer request fills the blocks.
      if (key !== recsFor) return false;
      ctx.products = { ...ctx.products, ...products };
      ctx.addons = { ...ctx.addons, ...addons };
      return true;
    }

    async function refs(handles: string[]): Promise<CardProduct[]> {
      const list = await Promise.all(
        handles.map((handle) => api.product(handle)),
      );
      return list
        .filter((item): item is ProductJs => Boolean(item))
        .map(toCard);
    }

    const onCart = (cart: Cart) => {
      writes += 1;
      syncTheme(cart, api.sections);
      void afterCart(cart);
    };
    async function afterCart(cart: Cart) {
      void applyLinkCode(cart);
      const [lines, products] = await Promise.all([
        loadLineData(cart),
        loadProducts(cart),
      ]);
      if (lines || products) controller.render();
    }

    const controller: DrawerController = attachDrawer({
      mount,
      design,
      cart: data.cart,
      enrich,
      ctx,
      ops: api,
      onCart,
      onClose() {
        host.inert = true;
        if (!document.querySelector("dialog[open]")) {
          document.documentElement.removeAttribute("scroll-lock");
          document.body.classList.remove("overflow-hidden");
        }
      },
      onEvent: publish,
    });
    phone.addEventListener("change", () => {
      ctx.device = phone.matches ? "phone" : "desktop";
      controller.render();
    });

    // Fresh cart first (shown at once), then product data for lines and upsells.
    let refreshes = 0;
    const refresh = async (onFresh?: () => void) => {
      const own = ++refreshes;
      try {
        if (linkApply) await linkApply;
        let cart: Cart;
        let seen: number;
        let tries = 0;
        // A drawer change was answered meanwhile: this read may be older, read again.
        do {
          seen = writes;
          cart = await api.get();
        } while (seen !== writes && ++tries < 3);
        // Of several refreshes at once, the newest one counts.
        if (seen === writes && own === refreshes) controller.setCart(cart);
        onFresh?.();
        const [lines, products] = await Promise.all([
          loadLineData(cart),
          loadProducts(cart),
        ]).catch(() => [false, false]);
        if (lines || products) controller.render();
        await applyLinkCode(cart);
      } catch (error) {
        console.warn("[elx-cart] refresh failed", error);
        // Keep showing the last cart.
      }
    };
    void refresh();

    return {
      open(trigger, added) {
        host.inert = false;
        if (added) {
          // A theme add: show fresh lines first (the pop-up lists them),
          // but never keep the shopper waiting on a slow network.
          let shown = false;
          const show = () => {
            if (shown) return;
            shown = true;
            controller.open(trigger, { added });
          };
          void refresh(show).finally(show);
          window.setTimeout(show, 2000);
        } else controller.open(trigger);
      },
      close: () => controller.close(),
      refresh,
    };
  },
};

window.__elxCartApp = app;
