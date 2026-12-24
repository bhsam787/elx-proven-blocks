/**
 * Drawer behavior, shared by the storefront app and the admin preview:
 * open/close, focus trap, Esc, cart actions with optimistic UI, discount and
 * note, upsell/gift/add-on adds, rewards auto-gift, countdowns, carousels.
 *
 * Cart writes go through `CartOps` (the storefront AJAX API, or the preview's
 * in-memory cart), so the logic is the same in both.
 */
import type { Cart, CartDesign, CartLine, RewardsBlock } from "../../cart-core/src/types";
import { numericId } from "../../cart-core/src/compile";
import { chargedGifts } from "../../bundle-core/src/gifts";
import { forDevice } from "../../cart-core/src/phone";
import { attachCanvas, formatTime } from "./canvas";
import type { RenderContext } from "./context";
import { GIFT_PROP, giftOf, giftTiers, goalGifts, renderAdded, renderDrawer, renderPanel } from "./render";

export interface AddItem {
  id: number;
  quantity: number;
  properties?: Record<string, string>;
  selling_plan?: number;
}

export class CartError extends Error {
  status: number;
  constructor(message: string, status = 0) {
    super(message);
    this.status = status;
  }
}

export interface CartOps {
  change(key: string, quantity: number, sellingPlan?: number | null): Promise<Cart>;
  add(items: AddItem[]): Promise<Cart>;
  setDiscounts(codes: string[]): Promise<Cart>;
  setNote(note: string): Promise<Cart>;
  /** First available variant id of a product handle (rewards gifts without a variant). */
  variantOf?(handle: string): Promise<number | null>;
}

export interface DrawerOptions {
  /** Where the drawer HTML goes (a shadow root's container element). */
  mount: HTMLElement;
  design: CartDesign;
  cart: Cart;
  ctx: RenderContext;
  ops: CartOps;
  /** Admin preview: always open, no scroll lock, no navigation. */
  preview?: boolean;
  /** Adds product data (compare-at prices, selling plans) to a cart before it's shown. */
  enrich?(cart: Cart): Cart;
  onClose?(): void;
  /** Cart changed by the drawer (theme sync). */
  onCart?(cart: Cart): void;
  /** Analytics: "open", "checkout", "upsell_add", "gift_add", "addon_add", "discount_apply". */
  onEvent?(name: string, detail?: Record<string, unknown>): void;
  /** Navigation (checkout / cart); default sets location. */
  navigate?(url: string): void;
}

export interface DrawerController {
  readonly root: HTMLElement;
  readonly cart: Cart;
  readonly ctx: RenderContext;
  isOpen(): boolean;
  /**
   * Opens the drawer. With `added` (variant ids just added) and
   * behavior.addMode "popup" on desktop, opens the "Added to cart" pop-up.
   */
  open(trigger?: HTMLElement | null, options?: { added?: number[] }): void;
  close(): void;
  setCart(cart: Cart): void;
  /** Re-renders the panel (after ctx or product data changes: products, device…). */
  render(): void;
  /** Shows the "Added to cart" pop-up for these variant ids (null: back to the drawer). Previews use it. */
  setPopup(variantIds: number[] | null): void;
  /** Applies a discount code (shows the block's error text when it isn't valid). */
  applyCode(code: string): Promise<void>;
  destroy(): void;
}

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
/** What tells a control apart from the others, to find it again after a render. */
const FOCUS_ATTRS = ["data-elx-action", "data-key", "data-variant", "data-elx-variant", "data-source", "data-target", "data-dir", "data-code", "data-elx-code", "data-elx-handle"];
const DECLINED_KEY = "elx-cart-declined";
const RESERVE_KEY = "elx-cart-reserve";
const ADDON_KEY = "elx-cart-addon:";

/** localStorage, quietly (private mode). */
function local(key: string, value?: string): string | null {
  try {
    if (value !== undefined) localStorage.setItem(key, value);
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function session(key: string, value?: string): string | null {
  try {
    if (value !== undefined) sessionStorage.setItem(key, value);
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

/** The cart with a line's quantity changed (optimistic; the server answer replaces it). */
function withQuantity(cart: Cart, key: string, quantity: number): Cart {
  const items: CartLine[] = [];
  for (const line of cart.items) {
    if (line.key !== key) items.push(line);
    else if (quantity > 0)
      items.push({ ...line, quantity, line_price: line.price * quantity, final_line_price: line.final_price * quantity, original_line_price: line.original_price * quantity });
  }
  const before = cart.items.find((line) => line.key === key);
  const delta = before ? before.final_price * (quantity - before.quantity) : 0;
  return {
    ...cart,
    items,
    item_count: items.reduce((sum, line) => sum + line.quantity, 0),
    items_subtotal_price: cart.items_subtotal_price + delta,
    total_price: Math.max(0, cart.total_price + delta),
    original_total_price: cart.original_total_price + (before ? before.original_price * (quantity - before.quantity) : 0),
  };
}

export function attachDrawer(options: DrawerOptions): DrawerController {
  const { mount, ops, preview, design } = options;
  /** The cart as the store last answered. `cart` is what the drawer shows: with the changes still on their way. */
  let server = options.cart;
  /** The cart was empty on this page: only such a new cart gets pre-checked add-ons, never one the shopper already filled. */
  let newCart = !options.cart.item_count;
  /** Line key → the quantity asked for, until the store answers. */
  const wanted = new Map<string, number>();
  /** The order note as typed, until the store has it (`sentNote`: the text on its way). */
  let noteDraft: string | null = null;
  let sentNote: string | null = null;
  const shown = () => {
    let next = options.enrich?.(server) ?? server;
    if (noteDraft !== null) next = { ...next, note: noteDraft };
    wanted.forEach((quantity, key) => (next = withQuantity(next, key, quantity)));
    return next;
  };
  let cart = shown();
  const ctx = options.ctx;
  const state = (ctx.state ??= {});
  let opened = Boolean(preview);
  let trigger: HTMLElement | null = null;
  let pageOverflow = "";
  let queue: Promise<unknown> = Promise.resolve();
  let noteTimer = 0;
  let syncing = false;
  let tickCount = 0;
  let popup: number[] | null = null;
  let lastTotal = cart.total_price;
  const reducedMotion = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Per-visit reservation timer, kept for the session.
  if (design.body.concat(design.footer).some((block) => block.type === "countdown" && block.mode === "reserve")) {
    let start = Number(session(RESERVE_KEY));
    if (!start || preview) {
      start = Date.now();
      if (!preview) session(RESERVE_KEY, String(start));
    }
    const block = design.body.concat(design.footer).find((item) => item.type === "countdown" && item.mode === "reserve");
    if (block?.type === "countdown") state.reserveEnd = start + Math.max(1, block.minutes) * 60_000;
  }

  mount.innerHTML = renderDrawer(design, cart, ctx);
  const root = mount.querySelector<HTMLElement>(".elx")!;
  const panel = () => root.querySelector<HTMLElement>(".elx-panel")!;
  const drawer = () => root.querySelector<HTMLElement>(".elx-drawer")!;
  /** The dialog on screen: the "Added" pop-up, else the drawer. */
  const dialog = () => (popup && root.querySelector<HTMLElement>(".elx-added")) || drawer();
  const live = () => root.querySelector<HTMLElement>("[data-elx-live]");
  if (preview) root.classList.add("elx--preview", "is-open");

  const shadow = mount.getRootNode() as ShadowRoot | Document;
  const active = (): Element | null => (shadow as ShadowRoot).activeElement ?? document.activeElement;

  const announce = (message: string) => {
    const region = live();
    if (!region) return;
    region.textContent = "";
    setTimeout(() => (region.textContent = message), 50);
  };

  /** Re-renders the panel, keeping focus, scroll and carousel positions. */
  function render() {
    const focused = active() as HTMLElement | null;
    const held = Boolean(focused && root.contains(focused));
    const focusKey = !held
      ? ""
      : focused!.id
        ? `#${CSS.escape(focused!.id)}`
        : FOCUS_ATTRS.filter((name) => focused!.hasAttribute(name)).map((name) => `[${name}="${CSS.escape(focused!.getAttribute(name)!)}"]`).join("");
    const caret = focused instanceof HTMLInputElement || focused instanceof HTMLTextAreaElement ? [focused.selectionStart, focused.selectionEnd] : null;
    const body = root.querySelector<HTMLElement>(".elx-body");
    const scrollTop = body?.scrollTop ?? 0;
    const scrollers: Record<string, number> = {};
    root.querySelectorAll<HTMLElement>("[data-elx-scroller]").forEach((el) => (scrollers[el.dataset.elxScroller!] = el.scrollLeft));
    root.dataset.device = ctx.device;
    root.dataset.side = design.behavior.side === "left" ? "left" : "right";
    root.dataset.mobile = design.behavior.mobile;
    root.dataset.anim = design.behavior.animation;
    root.dataset.density = forDevice(design, ctx.device).tokens.density;
    panel().innerHTML = renderPanel(design, cart, ctx);
    if (popup) {
      const slot = root.querySelector<HTMLElement>("[data-elx-added]");
      if (slot) slot.innerHTML = renderAdded(design, cart, ctx, popup);
    }
    canvas.tick();
    rollTotals();
    const nextBody = root.querySelector<HTMLElement>(".elx-body");
    if (nextBody) nextBody.scrollTop = scrollTop;
    root.querySelectorAll<HTMLElement>("[data-elx-scroller]").forEach((el) => {
      if (scrollers[el.dataset.elxScroller!] !== undefined) el.scrollLeft = scrollers[el.dataset.elxScroller!];
    });
    updateArrows();
    if (held && opened && !focused!.isConnected) {
      const target = focusKey ? root.querySelector<HTMLElement>(focusKey) : null;
      // The control is gone (line removed): keep focus inside the dialog.
      (target && !(target as HTMLButtonElement).disabled ? target : dialog()).focus({ preventScroll: true });
      if (caret && (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)) {
        try {
          target.setSelectionRange(caret[0], caret[1]);
        } catch {
          // Not a text field.
        }
      }
    }
  }

  /** behavior.animateTotal: the checkout total counts to its new value. */
  function rollTotals() {
    const from = lastTotal;
    const to = cart.total_price;
    lastTotal = to;
    if (!design.behavior.animateTotal || from === to || reducedMotion()) return;
    // Read again on each step: the panel may be rendered anew meanwhile.
    const show = (value: number) =>
      root.querySelectorAll<HTMLElement>(`[data-elx-total="${to}"]`).forEach((slot) => (slot.textContent = ctx.money(value)));
    const start = performance.now();
    const step = (now: number) => {
      const p = Math.min(1, (now - start) / 450);
      const eased = 1 - Math.pow(1 - p, 3);
      show(Math.round(from + (to - from) * eased));
      if (p < 1) requestAnimationFrame(step);
    };
    show(from);
    requestAnimationFrame(step);
  }

  function updateArrows() {
    root.querySelectorAll<HTMLElement>("[data-elx-scroller]").forEach((scroller) => {
      const id = scroller.dataset.elxScroller!;
      const max = scroller.scrollWidth - scroller.clientWidth - 2;
      root.querySelectorAll<HTMLButtonElement>(`[data-elx-action="scroll"][data-target="${CSS.escape(id)}"]`).forEach((button) => {
        button.disabled = Number(button.dataset.dir) < 0 ? scroller.scrollLeft <= 2 : scroller.scrollLeft >= max;
      });
    });
  }

  function setCart(next: Cart, fromDrawer = false) {
    server = next;
    if (!next.item_count) newCart = true;
    cart = shown();
    render();
    if (fromDrawer) options.onCart?.(next);
    void syncRewards();
    addDefaultAddons();
  }

  /** Runs cart writes one at a time; `server` holds the last answer when the next one starts. */
  function run(task: () => Promise<Cart>): Promise<Cart> {
    const next = queue.then(task).then((answer) => (server = answer));
    queue = next.catch(() => undefined);
    return next;
  }

  const errorText = (error: unknown) => (error instanceof CartError && error.message ? error.message : ctx.ui("error"));

  async function changeLine(key: string, quantity: number) {
    delete state.giftGone;
    const line = cart.items.find((item) => item.key === key);
    if (!line) return;
    state.busy = { ...state.busy, [key]: true };
    delete state.lineErrors?.[key];
    wanted.set(key, quantity);
    cart = shown();
    render();
    // A newer change of the same line (removed meanwhile) keeps showing.
    const settled = () => {
      if (wanted.get(key) !== quantity) return;
      wanted.delete(key);
      delete state.busy?.[key];
    };
    try {
      const next = await run(() => ops.change(key, quantity));
      settled();
      const after = next.items.find((item) => item.key === key);
      if (quantity > 0 && after && after.quantity < quantity)
        state.lineErrors = { ...state.lineErrors, [key]: ctx.ui("limit").replace("{count}", String(after.quantity)) };
      // The shopper removed a rewards gift: never auto-add that tier's gift again for this cart.
      if (quantity === 0 && rewardGoalIds().has(giftOf(line))) declined(giftOf(line), true);
      setCart(next, true);
      announce(ctx.ui("updated"));
    } catch (error) {
      settled();
      state.lineErrors = { ...state.lineErrors, [key]: errorText(error) };
      // Back to the store's cart; other lines keep their own changes.
      setCart(server);
    }
  }

  /** `swap`: the gift lines of this goal or gift block are taken out first (one gift each). */
  async function addItems(items: AddItem[], busyKey: string, event?: string, detail?: Record<string, unknown>, swap?: string) {
    state.busy = { ...state.busy, [busyKey]: true };
    render();
    try {
      const next = await run(async () => {
        for (const line of swap ? server.items.filter((item) => item.properties?.[GIFT_PROP] === swap) : [])
          // Can't be taken out: the add still runs.
          server = await ops.change(line.key, 0).catch(() => server);
        return ops.add(items);
      });
      delete state.busy[busyKey];
      for (const item of items) state.added = { ...state.added, [item.id]: true };
      setCart(next, true);
      announce(ctx.ui("updated"));
      if (event) options.onEvent?.(event, detail);
      setTimeout(() => {
        for (const item of items) delete state.added?.[item.id];
        render();
      }, 2200);
    } catch (error) {
      delete state.busy[busyKey];
      cart = shown();
      render();
      announce(errorText(error));
    }
  }

  /** Declined tiers, per cart token (a new cart starts fresh); in memory in previews. */
  const declinedHere = new Set<string>();
  function declined(goalId: string, set?: boolean): boolean {
    const key = `${DECLINED_KEY}:${cart.token ?? ""}`;
    let list: string[] = [];
    try {
      list = preview ? [] : JSON.parse(local(key) || "[]");
    } catch {
      list = [];
    }
    if (set && goalId) {
      declinedHere.add(`${key}|${goalId}`);
      if (!preview && !list.includes(goalId)) local(key, JSON.stringify([...list, goalId]));
    }
    return declinedHere.has(`${key}|${goalId}`) || list.includes(goalId);
  }

  const rewardsBlock = () => [...design.body, ...design.footer].find((item): item is RewardsBlock => item.type === "rewards" && !item.hidden);
  const rewardGoalIds = () => new Set(rewardsBlock()?.goals.map((goal) => goal.id) ?? []);
  // Gift variants that failed to add (sold out…): not retried in this page view.
  const failedGifts = new Set<number>();

  /**
   * Keeps rewards gifts in step with the cart: removes gifts whose tier is no
   * longer unlocked (or no longer kept, stackGifts off), and with autoAdd adds
   * the first single-variant gift of each unlocked tier that has none, unless
   * the shopper removed it before. Gift lines don't count toward the goals, so
   * adding or removing them never flips a tier (no loops).
   */
  async function syncRewards() {
    // Quantity changes on their way: checked again when the last one is answered.
    if (syncing || wanted.size) return;
    const block = rewardsBlock();
    if (!block && (preview || !chargedGifts(cart.items).length)) return;
    syncing = true;
    let changed = false;
    const write = async (task: () => Promise<Cart>) => {
      await run(task);
      changed = true;
      cart = shown();
      options.onCart?.(server);
    };
    try {
      // A bundle's free gift whose offer is no longer complete: never charge for it.
      for (let round = 0; !preview && round < 6; round++) {
        const [gift] = chargedGifts(cart.items);
        if (!gift || wanted.size) break;
        await write(() => ops.change(gift.line.key, gift.keep));
        if (!gift.keep) state.giftGone = gift.line.product_title;
        const title = state.giftGone;
        if (title) announce(ctx.ui("giftGone").replace("{title}", () => title));
      }
      if (!block) return;
      const ids = new Set(block.goals.map((goal) => goal.id));
      for (let round = 0; round < 6 && !wanted.size; round++) {
        const tiers = giftTiers(block, cart, ctx);
        const keep = new Set(tiers.map((tier) => tier.id));
        const stale = cart.items.find((line) => ids.has(giftOf(line)) && !keep.has(giftOf(line)));
        if (stale) {
          await write(() => ops.change(stale.key, 0));
          continue;
        }
        if (!block.autoAdd) break;
        const products = ctx.products[block.id] ?? [];
        let added = false;
        for (const tier of tiers) {
          if (cart.items.some((line) => giftOf(line) === tier.id) || declined(tier.id)) continue;
          let variant: number | null = null;
          for (const ref of goalGifts(tier)) {
            const fixed = numericId(ref.variantId);
            const product = products.find((item) => item.handle === ref.handle);
            // Only single-variant gifts (or a fixed variant); others wait in the picker.
            const id = fixed ?? (product && product.variants.length === 1 && product.variants[0].available ? product.variants[0].id : null);
            if (id && !failedGifts.has(id)) {
              variant = id;
              break;
            }
          }
          const id = variant;
          if (!id) continue;
          try {
            await write(() => ops.add([{ id, quantity: 1, properties: { [GIFT_PROP]: tier.id } }]));
            options.onEvent?.("gift_add", { variant, goal: tier.id, auto: true });
            added = true;
          } catch {
            failedGifts.add(id);
          }
          break;
        }
        if (!added) break;
      }
    } catch {
      // Network or stock trouble: leave the cart as it is.
    } finally {
      syncing = false;
      if (changed) render();
    }
  }

  /** Add-ons the merchant pre-checked: added once to a new cart (unchecking sticks), when their product is loaded and shown. */
  function addDefaultAddons() {
    if (preview || !newCart || !cart.item_count) return;
    for (const block of [...design.body, ...design.footer]) {
      if (block.type !== "addon" || !block.defaultOn) continue;
      const product = ctx.addons[block.id];
      if (!product || !root.querySelector(`[data-elx-block="${CSS.escape(block.id)}"]`)) continue;
      const key = ADDON_KEY + block.id + (cart.token ?? "");
      // No storage: never added, or an unchecked one would come back.
      if (local(key) || !local(key, "1")) continue;
      const variant = product.variants.find((item) => item.id === numericId(block.product?.variantId)) ?? product.variants.find((item) => item.available);
      if (variant && !cart.items.some((line) => line.variant_id === variant.id)) void addItems([{ id: variant.id, quantity: 1 }], `v${variant.id}`);
    }
  }

  const activeCodes = (from: Cart) => (from.discount_codes ?? []).filter((item) => item.applicable).map((item) => item.code);

  async function applyCode(raw: string) {
    const code = raw.trim();
    const block = [...design.body, ...design.footer].find((item) => item.type === "discount");
    const blockId = block?.id ?? "discount";
    if (!code) return;
    if (activeCodes(cart).some((item) => item.toLowerCase() === code.toLowerCase())) {
      state.discountValue = "";
      render();
      return;
    }
    state.busy = { ...state.busy, [blockId]: true };
    state.discountError = "";
    render();
    try {
      let applied = false;
      const next = await run(async () => {
        // Read when it's this code's turn: another code may have been added just before.
        const existing = activeCodes(server);
        const answer = await ops.setDiscounts([...existing, code]);
        const found = (answer.discount_codes ?? []).find((item) => item.code.toLowerCase() === code.toLowerCase());
        applied = Boolean(found?.applicable);
        return found && !applied ? ops.setDiscounts(existing) : answer;
      });
      if (!applied) {
        state.discountError = block?.type === "discount" ? block.errorText : ctx.ui("error");
      } else {
        state.discountValue = "";
        options.onEvent?.("discount_apply", { code });
      }
      delete state.busy[blockId];
      setCart(next, true);
      if (!state.discountError) announce(ctx.ui("updated"));
    } catch (error) {
      delete state.busy[blockId];
      state.discountError = errorText(error);
      render();
    }
  }

  async function removeCode(code: string) {
    try {
      setCart(await run(() => ops.setDiscounts(activeCodes(server).filter((item) => item !== code))), true);
      announce(ctx.ui("updated"));
    } catch (error) {
      announce(errorText(error));
    }
  }

  function saveNote(now = false) {
    clearTimeout(noteTimer);
    const write = () => {
      const note = noteDraft;
      if (note === null || note === sentNote) return Promise.resolve();
      sentNote = note;
      return run(() => ops.setNote(note)).then(
        (next) => {
          if (noteDraft === note) noteDraft = null;
          if (sentNote === note) sentNote = null;
          cart = { ...cart, note: noteDraft ?? next.note };
          options.onCart?.(next);
        },
        // Not saved: the text stays, and goes again with the next blur, close or checkout.
        () => {
          if (sentNote === note) sentNote = null;
        },
      );
    };
    if (now) return write();
    noteTimer = window.setTimeout(write, 700);
    return Promise.resolve();
  }

  const navigate = (url: string) => (options.navigate ? options.navigate(url) : (window.location.href = url));

  async function checkout() {
    options.onEvent?.("checkout");
    if (preview) return;
    await saveNote(true);
    await queue;
    navigate(design.behavior.checkoutTarget === "cart" ? ctx.routes.cart : ctx.routes.checkout);
  }

  // -------------------------------------------------------------------------
  // Events (one delegated listener each)
  // -------------------------------------------------------------------------

  const onClick = (event: MouseEvent) => {
    const target = event.target as Element | null;
    if (!target || target.closest(".elx-cv")) return;
    const el = target.closest<HTMLElement>("[data-elx-action]");
    if (!el || !root.contains(el)) {
      if (preview && target.closest("a[href]")) event.preventDefault();
      return;
    }
    if ((el as HTMLButtonElement).disabled) return;
    const action = el.dataset.elxAction;
    const key = el.dataset.key ?? "";
    switch (action) {
      case "close":
        event.preventDefault();
        if (!preview) close();
        break;
      case "overlay":
        if (design.behavior.closeOnOverlay && !preview) close();
        break;
      case "inc":
      case "dec": {
        const line = cart.items.find((item) => item.key === key);
        if (line) void changeLine(key, Math.max(0, line.quantity + (action === "inc" ? 1 : -1)));
        break;
      }
      case "remove":
        void changeLine(key, 0);
        break;
      case "add": {
        const variant = Number(el.dataset.variant);
        if (variant) void addItems([{ id: variant, quantity: 1 }], `v${variant}`, "upsell_add", { variant, block: el.dataset.source });
        break;
      }
      case "gift": {
        const variant = Number(el.dataset.variant);
        const source = el.dataset.source ?? "";
        if (variant)
          void addItems([{ id: variant, quantity: 1, properties: { [GIFT_PROP]: source } }], `v${variant}`, "gift_add", { variant }, el.dataset.single === "1" ? source : undefined);
        break;
      }
      case "addon":
        if (el instanceof HTMLButtonElement) toggleAddon(el);
        break;
      case "discount-toggle":
        state.discountOpen = !(state.discountOpen || state.discountError);
        if (!state.discountOpen) state.discountError = "";
        render();
        if (state.discountOpen) root.querySelector<HTMLInputElement>("[data-elx-form=discount] input")?.focus();
        break;
      case "discount-remove":
        void removeCode(el.dataset.code ?? "");
        break;
      case "note-toggle":
        state.noteOpen = !state.noteOpen;
        render();
        if (state.noteOpen) root.querySelector<HTMLTextAreaElement>("[data-elx-note]")?.focus();
        break;
      case "checkout":
        event.preventDefault();
        void checkout();
        break;
      case "view-cart":
        if (preview) event.preventDefault();
        break;
      case "open-drawer":
        showDrawer();
        break;
      case "popover":
        state.popover = el.dataset.target ?? null;
        render();
        root.querySelector<HTMLElement>(".elx-pop__close")?.focus();
        break;
      case "popover-close":
        state.popover = null;
        render();
        break;
      case "scroll": {
        const scroller = root.querySelector<HTMLElement>(`[data-elx-scroller="${CSS.escape(el.dataset.target ?? "")}"]`);
        if (scroller) scroller.scrollBy({ left: Number(el.dataset.dir) * scroller.clientWidth * 0.8, behavior: "smooth" });
        break;
      }
    }
  };

  function toggleAddon(el: HTMLInputElement | HTMLButtonElement) {
    const variant = Number(el.dataset.variant);
    if (!variant) return;
    const on = el.dataset.on === "1";
    if (!on) void addItems([{ id: variant, quantity: 1 }], `v${variant}`, "addon_add", { variant });
    else {
      const line = cart.items.find((item) => item.variant_id === variant);
      if (line) void changeLine(line.key, 0);
    }
  }

  const onChange = (event: Event) => {
    const el = event.target as HTMLElement;
    if (el.closest(".elx-cv")) return;
    if (el instanceof HTMLSelectElement && el.dataset.elxVariant) {
      state.variants = { ...state.variants, [el.dataset.elxVariant]: Number(el.value) };
      render();
    } else if (el instanceof HTMLInputElement && el.dataset.elxAction === "addon") toggleAddon(el);
    else if (el instanceof HTMLInputElement && el.dataset.elxAction === "plan") {
      const key = el.dataset.key ?? "";
      const line = cart.items.find((item) => item.key === key);
      if (!line) return;
      state.busy = { ...state.busy, [key]: true };
      render();
      run(() => ops.change(key, line.quantity, el.checked ? Number(el.dataset.plan) : null)).then(
        (next) => {
          delete state.busy?.[key];
          setCart(next, true);
        },
        (error) => {
          delete state.busy?.[key];
          state.lineErrors = { ...state.lineErrors, [key]: errorText(error) };
          render();
        },
      );
    }
  };

  const onInput = (event: Event) => {
    const el = event.target as HTMLElement;
    if (el instanceof HTMLTextAreaElement && el.hasAttribute("data-elx-note")) {
      noteDraft = el.value;
      cart = { ...cart, note: noteDraft };
      if (!preview) void saveNote();
    } else if (el instanceof HTMLInputElement && el.closest("[data-elx-form=discount]")) {
      state.discountValue = el.value;
      if (state.discountError) {
        state.discountError = "";
        el.removeAttribute("aria-invalid");
        el.closest(".elx-b")?.querySelector(".elx-error")?.remove();
      }
    }
  };

  const onSubmit = (event: Event) => {
    const form = event.target as HTMLFormElement;
    if (form.dataset.elxForm !== "discount") return;
    event.preventDefault();
    const input = form.querySelector<HTMLInputElement>("input[name=code]");
    void applyCode(input?.value ?? "");
  };

  const onKey = (event: KeyboardEvent) => {
    if (!opened || preview) return;
    if (event.key === "Escape") {
      event.stopPropagation();
      if (state.popover) {
        state.popover = null;
        render();
      } else close();
      return;
    }
    if (event.key !== "Tab") return;
    const scope = root.querySelector<HTMLElement>(state.popover ? ".elx-pop" : popup ? ".elx-added" : ".elx-drawer") ?? drawer();
    const items = [...scope.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null || el === active());
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    const current = active();
    if (event.shiftKey && (current === first || current === scope || current === drawer())) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && current === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const onFocusOut = (event: FocusEvent) => {
    if ((event.target as HTMLElement).hasAttribute?.("data-elx-note")) void saveNote(true);
  };

  const onScroll = () => updateArrows();

  root.addEventListener("click", onClick);
  root.addEventListener("change", onChange);
  root.addEventListener("input", onInput);
  root.addEventListener("submit", onSubmit);
  root.addEventListener("keydown", onKey);
  root.addEventListener("focusout", onFocusOut);
  root.addEventListener("scroll", onScroll, true);
  const canvas = attachCanvas(root, {
    // Admin previews: canvas links never navigate.
    preventLinks: Boolean(preview),
    close: () => !preview && close(),
    checkout: () => void checkout(),
    cart: () => !preview && navigate(ctx.routes.cart),
    applyCode: (code) => applyCode(code),
    add: async (variantId, handle) => {
      const id = variantId ?? (handle ? await ops.variantOf?.(handle) : null);
      if (id) await addItems([{ id, quantity: 1 }], `v${id}`, "upsell_add", { variant: id });
    },
  });

  // Announcement rotation and countdowns.
  const timer = window.setInterval(() => {
    if (!opened) return;
    tickCount++;
    const now = Date.now();
    root.querySelectorAll<HTMLElement>("[data-elx-rotate]").forEach((strip) => {
      const every = Number(strip.dataset.elxRotate) || 4;
      if (tickCount % every) return;
      const items = [...strip.querySelectorAll<HTMLElement>(".elx-ann__item")];
      const index = items.findIndex((item) => item.classList.contains("is-active"));
      items.forEach((item, i) => {
        const on = i === (index + 1) % items.length;
        item.classList.toggle("is-active", on);
        if (on) item.removeAttribute("aria-hidden");
        else item.setAttribute("aria-hidden", "true");
      });
    });
    let ended = false;
    root.querySelectorAll<HTMLElement>(".elx-time").forEach((slot) => {
      const left = Number(slot.dataset.elxTime) - now;
      if (left <= 0) ended = true;
      else slot.textContent = formatTime(left);
    });
    if (ended) {
      state.now = now;
      render();
      state.now = undefined;
    }
  }, 1000);

  /** From the "added" pop-up to the full drawer. */
  function showDrawer() {
    popup = null;
    root.classList.remove("is-popup");
    const slot = root.querySelector<HTMLElement>("[data-elx-added]");
    if (slot) slot.innerHTML = "";
    if (!preview) drawer().focus({ preventScroll: true });
  }

  function open(from?: HTMLElement | null, openOptions?: { added?: number[] }) {
    const wantsPopup = Boolean(openOptions?.added?.length) && design.behavior.addMode === "popup" && ctx.device === "desktop";
    if (opened && !preview) {
      // Already open: a new add while the pop-up shows refreshes its lines.
      if (popup && wantsPopup) {
        popup = openOptions!.added!;
        render();
      }
      return;
    }
    trigger = from ?? null;
    opened = true;
    if (preview) return;
    popup = wantsPopup ? openOptions!.added! : null;
    root.classList.toggle("is-popup", Boolean(popup));
    pageOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    render();
    // Two frames, so the opening transition runs after the first paint.
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        if (!opened) return;
        root.classList.add("is-open");
        dialog().focus({ preventScroll: true });
      }),
    );
    options.onEvent?.(popup ? "open_popup" : "open");
  }

  function close() {
    if (!opened || preview) return;
    opened = false;
    void saveNote(true);
    state.popover = null;
    root.classList.remove("is-open");
    if (popup) {
      popup = null;
      // After the fade, so the pop-up doesn't flash into the drawer.
      setTimeout(() => {
        if (!opened) {
          root.classList.remove("is-popup");
          const slot = root.querySelector<HTMLElement>("[data-elx-added]");
          if (slot) slot.innerHTML = "";
        }
      }, 300);
    }
    document.documentElement.style.overflow = pageOverflow;
    options.onClose?.();
    trigger?.focus({ preventScroll: true });
    trigger = null;
  }

  void syncRewards();

  return {
    root,
    get cart() {
      return cart;
    },
    ctx,
    isOpen: () => opened,
    open,
    close,
    setCart: (next) => setCart(next),
    // Called after product data loads: gifts and pre-checked add-ons may become addable.
    render() {
      cart = shown();
      render();
      void syncRewards();
      addDefaultAddons();
    },
    applyCode: (code) => applyCode(code),
    setPopup(ids) {
      if (!ids) return showDrawer();
      popup = ids;
      root.classList.add("is-popup");
      render();
    },
    destroy() {
      clearInterval(timer);
      clearTimeout(noteTimer);
      canvas.detach();
      root.removeEventListener("click", onClick);
      root.removeEventListener("change", onChange);
      root.removeEventListener("input", onInput);
      root.removeEventListener("submit", onSubmit);
      root.removeEventListener("keydown", onKey);
      root.removeEventListener("focusout", onFocusOut);
      root.removeEventListener("scroll", onScroll, true);
      if (opened && !preview) document.documentElement.style.overflow = pageOverflow;
      mount.innerHTML = "";
    },
  };
}
