/**
 * Admin preview: the real drawer (same renderer and behavior as the
 * storefront) in a shadow root on `host`, always open, with an in-memory
 * cart. In select mode a click reports the block/part instead of acting.
 */
import type { Block, CardProduct, Cart, CartDesign, Zone } from "../../cart-core/src/types";
import { applyTranslations, t, translationsFor } from "../../cart-core/src/translations";
import { attachDrawer, CartError, type CartOps, type DrawerController } from "./behavior";
import type { RenderContext } from "./context";
import { formatMoney } from "./money";
import { goalGifts } from "./render";
import { lineFor, recalc, refToCard, SAMPLE_PAYMENT_ICONS, sampleAddon, sampleCart, sampleCatalog, sampleProducts, type SampleOptions } from "./sample";
import { drawerCss } from "./styles";

export interface PreviewSelection {
  /** "header", a zone, or "drawer" (background). */
  zone: Zone | "header" | "drawer";
  blockId: string | null;
  part?: string;
  /** Canvas layer id. */
  layer?: string;
}

export interface PreviewOptions extends SampleOptions {
  cart?: Cart;
  device: "desktop" | "phone";
  interactive: boolean;
  selectMode?: boolean;
  onSelect?(selection: PreviewSelection): void;
  /** "My store" products for upsell/gift blocks without picked products. */
  products?: CardProduct[];
  moneyFormat?: string;
  /** Preview a translation (e.g. "de"). */
  locale?: string;
  /**
   * false (default): only the drawer, open and static, filling the host
   * (desktop at behavior.width, centred; phone at 390 px in its mobile look).
   * true: a faux store page behind the overlay.
   */
  shell?: boolean;
  /** Codes the preview accepts (10% off). Default ["WELCOME10"]. */
  validCodes?: string[];
  /**
   * true: only the zones' blocks, in normal flow at the host's width (no header,
   * overlay, fixed height or scrolling), so the host takes the blocks' real height.
   * For block thumbnails (the editor's block picker). Default false.
   */
  fragment?: boolean;
}

export interface PreviewHandle {
  update(design: CartDesign): void;
  setCart(cart: Cart): void;
  setDevice(device: "desktop" | "phone"): void;
  setSelectMode(on: boolean): void;
  /** Outlines a block (and part) as selected; null clears. */
  select(blockId: string | null, part?: string): void;
  /** "drawer", or the desktop "Added to cart" pop-up (behavior.addMode "popup") for the cart's first line. */
  setView(view: "drawer" | "popup"): void;
  /** The cart as the shopper changed it in the preview. */
  getCart(): Cart;
  destroy(): void;
}

const PREVIEW_HOST_CSS = `
:host{position:relative;overflow:hidden;contain:layout paint;font-family:-apple-system,BlinkMacSystemFont,"San Francisco","Segoe UI",Roboto,"Helvetica Neue",sans-serif}
.elx-page{position:absolute;inset:0;background:#fff;font:14px/1.4 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;color:#303030;overflow:hidden}
.elx-page__bar{display:flex;align-items:center;justify-content:space-between;height:56px;padding:0 24px;border-bottom:1px solid #eee;font-weight:700;letter-spacing:.08em}
.elx-page__body{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);gap:32px;padding:32px 24px}
.elx-page__img{aspect-ratio:1;border-radius:8px;background:#f1f1f1 center/cover}
.elx-page__line{height:14px;margin:0 0 12px;border-radius:4px;background:#efefef}
.elx-page__line.is-title{height:26px;width:70%}
.elx-page__line.is-btn{height:44px;margin-top:24px;background:#303030}
.elx-page[data-device=phone] .elx-page__body{grid-template-columns:1fr;padding:16px}
.elx--fragment{position:relative!important;inset:auto!important;left:auto!important;width:100%!important;transform:none!important}
.elx--fragment .elx-overlay,.elx--fragment .elx-header,.elx--fragment .elx-body:empty{display:none!important}
.elx--fragment .elx-drawer{position:relative!important;inset:auto!important;width:100%!important;height:auto!important;transform:none!important;box-shadow:none!important;border-radius:0!important}
.elx--fragment .elx-panel{height:auto}
.elx--fragment .elx-body{flex:none;overflow:visible;padding-bottom:var(--elx-pad)}
.elx--fragment .elx-body.is-empty{min-height:0}
.elx-b.is-revealed{position:relative;opacity:.75}
.elx-b.is-revealed::before{content:"Hidden for this cart · shown so you can edit it";display:block;margin:0 0 4px;padding:2px 8px;border-radius:6px;background:#eaf4ff;color:#005bd3;font:600 11px/1.6 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;width:max-content;max-width:100%}
.elx--fragment .elx-footer{max-height:none;overflow:visible;border-top:0}
`;

function pageHtml(device: string, image: string): string {
  return `<div class="elx-page" data-device="${device}" aria-hidden="true"><div class="elx-page__bar"><span>NORTHWIND</span><span>☰</span></div><div class="elx-page__body"><div class="elx-page__img" style="background-image:url('${image}')"></div><div><div class="elx-page__line is-title"></div><div class="elx-page__line" style="width:30%"></div><div class="elx-page__line"></div><div class="elx-page__line" style="width:85%"></div><div class="elx-page__line is-btn"></div></div></div></div>`;
}

const allBlocks = (design: CartDesign): Block[] => [...design.body, ...design.footer, ...design.empty];

/** Products for upsell/gift blocks and add-on products (picked refs, else My store, else Northwind). */
function previewProducts(design: CartDesign, options: PreviewOptions) {
  const pool = options.products?.length ? options.products : sampleProducts(options);
  const products: Record<string, CardProduct[]> = {};
  const addons: Record<string, CardProduct | undefined> = {};
  for (const block of allBlocks(design)) {
    if (block.type === "upsell") products[block.id] = block.source === "products" && block.products.length ? block.products.map(refToCard) : pool;
    else if (block.type === "gift") products[block.id] = block.products.length ? block.products.map(refToCard) : pool.slice(-2);
    else if (block.type === "addon") addons[block.id] = block.product ? refToCard(block.product) : sampleAddon(options);
    else if (block.type === "rewards") {
      // Every tier's gifts, once each (the picker and auto-add look them up by handle).
      const seen = new Map<string, CardProduct>();
      block.goals.forEach((goal, index) => goalGifts(goal).forEach((ref, at) => seen.has(ref.handle) || seen.set(ref.handle, refToCard(ref, 50 + index * 10 + at))));
      products[block.id] = [...seen.values()];
    }
  }
  return { products, addons };
}

export function mountPreview(host: HTMLElement, design: CartDesign, options: PreviewOptions): PreviewHandle {
  const shadow = host.shadowRoot ?? host.attachShadow({ mode: "open" });
  shadow.innerHTML = "";
  const style = document.createElement("style");
  const page = document.createElement("div");
  const mount = document.createElement("div");
  shadow.append(style, page, mount);

  let current = design;
  let device = options.device;
  let selectMode = Boolean(options.selectMode);
  let view: "drawer" | "popup" = "drawer";
  const applyView = () => {
    const first = controller.cart.items[0];
    controller.setPopup(view === "popup" && first ? [first.variant_id] : null);
  };
  const validCodes = (options.validCodes ?? ["WELCOME10"]).map((code) => code.toLowerCase());
  const catalog = new Map<number, CardProduct>();
  const remember = (list: (CardProduct | undefined)[]) => list.forEach((product) => product?.variants.forEach((variant) => catalog.set(variant.id, product)));
  remember(sampleCatalog(options));
  remember(options.products ?? []);

  let cart: Cart = options.cart ?? sampleCart("full", options);
  const percent = (next: Cart) => ((next.discount_codes ?? []).some((code) => code.applicable) ? 0.1 : 0);
  const settle = (next: Cart): Promise<Cart> => {
    cart = recalc(next, percent(next));
    return new Promise((resolve) => setTimeout(() => resolve(cart), 180));
  };

  const ops: CartOps = {
    change(key, quantity, plan) {
      if (!options.interactive) return Promise.resolve(cart);
      const items = cart.items
        .filter((line) => line.key !== key || quantity > 0)
        .map((line) => (line.key === key ? { ...line, quantity, selling_plan_allocation: plan ? { selling_plan: { id: plan, name: "Delivered every 4 weeks" } } : plan === null ? null : line.selling_plan_allocation } : line));
      return settle({ ...cart, items });
    },
    add(adds) {
      if (!options.interactive) return Promise.resolve(cart);
      const items = [...cart.items];
      for (const add of adds) {
        const product = catalog.get(add.id);
        if (!product) return Promise.reject(new CartError("This product isn't in the preview."));
        const same = items.findIndex((line) => line.variant_id === add.id && JSON.stringify(line.properties ?? {}) === JSON.stringify(add.properties ?? {}));
        if (same >= 0) items[same] = { ...items[same], quantity: items[same].quantity + add.quantity };
        else items.push(lineFor(product, add.id, add.quantity, add.properties));
      }
      return settle({ ...cart, items });
    },
    setDiscounts(codes) {
      return settle({ ...cart, discount_codes: codes.map((code) => ({ code, applicable: validCodes.includes(code.toLowerCase()) })) });
    },
    setNote(note) {
      cart = { ...cart, note };
      return Promise.resolve(cart);
    },
    variantOf: (handle) => Promise.resolve([...catalog.values()].find((product) => product.handle === handle)?.variants[0]?.id ?? null),
  };

  const translated = (next: CartDesign) => applyTranslations(next, translationsFor(next, options.locale));
  const map = () => translationsFor(current, options.locale);
  const moneyFormat = options.moneyFormat ?? "€{{amount}}";
  const built = previewProducts(current, options);
  remember(Object.values(built.products).flat());
  remember(Object.values(built.addons));
  const ctx: RenderContext = {
    money: (cents) => formatMoney(cents, moneyFormat),
    rate: 1,
    locale: options.locale,
    ui: (word) => t(word, options.locale, map()),
    routes: { root: "/", cart: "/cart", checkout: "/checkout" },
    device,
    products: built.products,
    addons: built.addons,
    paymentIcons: SAMPLE_PAYMENT_ICONS,
    // Sample inventory: the hoodie (M) is low on stock, so low-stock flags show.
    stock: { "10102": 3 },
    express: true,
    preview: true,
    state: {},
  };

  const paint = () => {
    style.textContent = PREVIEW_HOST_CSS + drawerCss(current);
    page.innerHTML = !options.shell ? "" : pageHtml(device, `${(options.assetBase ?? "/samples/_t/").replace(/\/?$/, "/")}product-1.jpg`);
  };
  paint();

  let controller: DrawerController = attachDrawer({ mount, design: translated(current), cart, ctx, ops, preview: true });
  controller.root.classList.toggle("elx--select", selectMode);
  controller.root.classList.toggle("elx--bare", !options.shell);
  controller.root.classList.toggle("elx--fragment", Boolean(options.fragment));

  let selected: { blockId: string | null; part?: string } = { blockId: null };
  const markSelected = () => {
    controller.root.querySelectorAll(".is-selected").forEach((el) => el.classList.remove("is-selected"));
    if (!selected.blockId) return;
    const block = controller.root.querySelector<HTMLElement>(`[data-elx-block="${CSS.escape(selected.blockId)}"]`);
    if (!block) return;
    const target = selected.part ? block.querySelector<HTMLElement>(`[data-elx-part="${CSS.escape(selected.part)}"],[data-elx-layer="${CSS.escape(selected.part)}"]`) ?? block : block;
    target.classList.add("is-selected");
  };
  // Re-mark after every render (the panel's HTML is replaced).
  const observer = new MutationObserver(() => {
    if (selected.blockId && !controller.root.querySelector(".is-selected")) markSelected();
  });
  observer.observe(mount, { childList: true, subtree: true });

  const onPick = (event: Event) => {
    if (!selectMode) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.type !== "click") return;
    const target = event.target as Element;
    const blockEl = target.closest<HTMLElement>("[data-elx-block]");
    const partEl = target.closest<HTMLElement>("[data-elx-part],[data-elx-layer]");
    if (!blockEl) {
      options.onSelect?.({ zone: "drawer", blockId: null });
      return;
    }
    const blockId = blockEl.dataset.elxBlock!;
    const zone = (blockEl.dataset.elxZone ?? "body") as PreviewSelection["zone"];
    const inside = partEl && blockEl.contains(partEl) ? partEl : null;
    options.onSelect?.({
      zone,
      blockId: blockId === "header" ? null : blockId,
      part: inside?.dataset.elxPart,
      layer: inside?.dataset.elxLayer,
    });
  };
  for (const type of ["click", "mousedown", "pointerdown", "submit", "change", "focusin"]) shadow.addEventListener(type, onPick, true);

  return {
    update(next) {
      current = next;
      const rebuilt = previewProducts(next, options);
      remember(Object.values(rebuilt.products).flat());
      remember(Object.values(rebuilt.addons));
      ctx.products = rebuilt.products;
      ctx.addons = rebuilt.addons;
      paint();
      // A new reservation countdown or rotation needs fresh state: remount.
      const prevCart = controller.cart;
      controller.destroy();
      controller = attachDrawer({ mount, design: translated(next), cart: prevCart, ctx, ops, preview: true });
      controller.root.classList.toggle("elx--select", selectMode);
      controller.root.classList.toggle("elx--bare", !options.shell);
      controller.root.classList.toggle("elx--fragment", Boolean(options.fragment));
      if (view === "popup") applyView();
      markSelected();
    },
    setCart(next) {
      cart = next;
      controller.setCart(next);
    },
    setDevice(next) {
      device = next;
      ctx.device = next;
      paint();
      controller.render();
    },
    setSelectMode(on) {
      selectMode = on;
      controller.root.classList.toggle("elx--select", on);
    },
    select(blockId, part) {
      selected = { blockId, part };
      // The edited block always shows, even when its rules (device, cart value, hidden) hide it for this cart.
      const reveal = blockId ?? undefined;
      if (ctx.reveal !== reveal) {
        ctx.reveal = reveal;
        controller.render();
      }
      markSelected();
    },
    setView(next) {
      view = next;
      applyView();
    },
    getCart: () => controller.cart,
    destroy() {
      observer.disconnect();
      for (const type of ["click", "mousedown", "pointerdown", "submit", "change", "focusin"]) shadow.removeEventListener(type, onPick, true);
      controller.destroy();
      shadow.innerHTML = "";
    },
  };
}
