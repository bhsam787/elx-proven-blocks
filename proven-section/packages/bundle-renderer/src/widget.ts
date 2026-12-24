/**
 * ELX Bundles widget: render + behaviour for every kind (tiers, set, bxgy,
 * box) plus add-ons. Plain TS, light DOM (the storefront inherits the theme's
 * fonts), HTML strings morphed into place so re-renders never flicker.
 * The environment (`Env`) is the storefront (real cart, theme form) or the
 * admin preview (simulated add).
 */
import { ATTR_BUNDLE, ATTR_GIFT, ATTR_GROUP, ATTR_VARIANT, type BoxStep, type BundleItem, type Tier } from "../../bundle-core/src/types";
import { esc, luminance, morph, sized } from "./dom";
import { defaultVariant, fill, itemVariants, money, packPrice, percentText, price, type MoneyCtx, type Price, type Product, type Variant, type View } from "./model";
import { TEXT, type Texts } from "./text";

/** Copy the merchant never changed from our English default counts as empty, so the shop's own language is used. */
const untouched = (copy: string | undefined, fallback: string) => (copy === fallback ? undefined : copy);

export interface CartItem {
  /** Variant id (a number on the storefront; preview sample ids may be strings). */
  id: number | string;
  quantity: number;
  properties?: Record<string, string>;
}

export interface AddResult {
  ok: boolean;
  /** Shown under the button ("Added to your cart"). */
  message?: string;
  /** "View cart" link when no drawer opened. */
  link?: string;
}

export interface Env {
  preview: boolean;
  money: MoneyCtx;
  tx: Texts;
  /** Test variant id ("main" when none). */
  variant: string;
  /** Honest preselect allowed (the widget sits by the buy button, or has its own). */
  preselect: boolean;
  /** The page's own product form ("theme" add button); null = there is none, so the widget shows its own button. */
  theme?: ThemeLink | null;
  /** The theme's button isn't next to the widget: a link takes the shopper to it. */
  far?: boolean;
  add(items: CartItem[], summary: { total: number; units: number }): Promise<AddResult>;
  /** Loads products by id (box steps beyond what the page printed). */
  load?(ids: string[]): Promise<Record<string, Product>>;
  /** Units of the bxgy offer already in the cart (storefront). */
  inCart?(code: string, buyIds: string[]): Promise<{ buy: number; free: number } | null>;
  track?(type: "select" | "add", data: { value?: number; units?: number; tier?: string }): void;
  /** Admin preview: outline this part. */
  highlight?: string | null;
}

/** The theme's product form, as seen by the widget. */
export interface ThemeLink {
  /** Writes the quantity and the hidden line properties into the form. */
  sync(qty: number, properties: Record<string, string>): void;
  /** "Buy it now" only knows the page's product: hidden while the choice needs more lines. */
  express(show: boolean): void;
  /** Scrolls to the theme's Add to cart button. */
  go(): void;
}

interface State {
  tier: string;
  /** Variant per unit: tiers (chosen tier) and bxgy buy units. */
  units: string[];
  /** The page's (theme's) variant. */
  base: string;
  /** Set / Buy X get Y with the theme's button: the offer is chosen (else just this item). */
  offer: boolean;
  /** The theme's quantity field (set / Buy X get Y with the theme's button). */
  qty: number;
  setOn: Record<string, boolean>;
  setVar: Record<string, string>;
  addOn: Record<string, boolean>;
  addVar: Record<string, string>;
  getP: string;
  getVar: string[];
  /** Box: "step|variant" -> count. */
  picks: Record<string, number>;
  /** Box: "step|product" -> variant shown on the card. */
  cardVar: Record<string, string>;
  step: string;
  busy: boolean;
  note: { kind: "ok" | "err"; text: string; link?: string } | null;
  inCart: { buy: number; free: number } | null;
  loading: boolean;
}

const MINUS = "−";
const LOAD_BATCH = 24;
const uid = () => Math.random().toString(36).slice(2, 10);
const byQty = (a: Tier, b: Tier) => a.qty - b.qty;

export class BundleWidget {
  private s: State;
  private seq = 0;
  /** Products the page didn't print are loaded (the first render may be empty without them). */
  readonly ready: Promise<void>;

  constructor(
    private el: HTMLElement,
    private view: View,
    private product: Product | undefined,
    private products: Record<string, Product>,
    private env: Env,
  ) {
    this.s = {
      tier: "",
      units: [],
      base: String(product?.selected || defaultVariant(product)?.id || ""),
      offer: false,
      qty: 1,
      setOn: {},
      setVar: {},
      addOn: {},
      addVar: {},
      getP: "",
      getVar: [],
      picks: {},
      cardVar: {},
      step: view.box?.steps?.[0]?.id || "",
      busy: false,
      note: null,
      inCart: null,
      loading: false,
    };
    this.init();
    el.addEventListener("change", (e) => this.onChange(e));
    el.addEventListener("click", (e) => this.onClick(e));
    this.render();
    this.ready = this.after();
  }

  /** New bundle / products (admin preview): keeps the shopper's choices that still apply. */
  update(view: View, product: Product | undefined, products: Record<string, Product>, env?: Partial<Env>) {
    this.view = view;
    this.product = product;
    this.products = products;
    if (env) this.env = { ...this.env, ...env };
    if (!product?.variants.some((v) => v.id === this.s.base)) this.s.base = String(product?.selected || defaultVariant(product)?.id || "");
    if (!this.tiers().some((t) => t.id === this.s.tier)) this.s.tier = "";
    if (!view.box?.steps?.some((st) => st.id === this.s.step)) this.s.step = view.box?.steps?.[0]?.id || "";
    this.init();
    this.render();
    void this.after();
  }

  /** The theme's variant changed: units follow it. */
  setBase(variantId: string) {
    if (!variantId || variantId === this.s.base || !this.product?.variants.some((v) => v.id === variantId)) return;
    this.s.base = variantId;
    // Buy X get Y can start with another product: its sizes are the shopper's own picks.
    if (this.view.kind !== "bxgy" || this.buyProduct() === this.product) this.s.units = this.s.units.map(() => variantId);
    this.render();
  }

  /** The theme's quantity changed: pick the tier with that quantity, if any. */
  setQty(qty: number) {
    if (this.view.kind !== "tiers") {
      const next = Math.max(1, Math.floor(qty) || 1);
      if (!this.choice() || next === this.s.qty) return;
      this.s.qty = next;
      return this.render();
    }
    const tier = this.tiers().find((t) => t.qty === qty);
    if (tier && tier.id !== this.s.tier) this.pickTier(tier.id, false);
  }

  /** Theme button pressed: true when the widget must add the lines itself (mixed variants, gift, add-ons). */
  needsOwnAdd(): boolean {
    if (!this.usesTheme()) return false;
    if (this.view.kind !== "tiers") return this.offerOn() || this.addonItems().length > 0;
    const tier = this.tier();
    return Boolean(this.s.units.some((id) => id !== this.s.base) || this.giftOf(tier) || this.addonItems().length);
  }

  /** The theme's button added the chosen pack by itself. */
  themeAdded() {
    if (this.view.kind !== "tiers" || !this.usesTheme() || !this.tier()) return;
    const total = this.summary();
    this.env.track?.("add", { value: total.total, units: total.units, tier: this.s.tier || undefined });
  }

  /**
   * The theme's Add to cart button adds what's chosen here. A box always has its own button (the page's product
   * isn't what goes in it), and so has a Buy X get Y offer that doesn't start with the page's product.
   */
  usesTheme(): boolean {
    const { view, product, env } = this;
    if (view.kind === "box" || view.design.addButton !== "theme" || !product) return false;
    if (view.kind === "bxgy" && !this.buyIds().includes(product.id)) return false;
    return Boolean(env.theme || env.preview);
  }

  /** Set / Buy X get Y next to the theme's button: the shopper chooses between just this item and the offer. */
  private choice() {
    return this.view.kind !== "tiers" && this.usesTheme();
  }
  private offerReady(): boolean {
    if (this.view.kind === "set") return !this.setRows().some((r) => r.on && r.required && !r.variant?.available);
    const p = this.bxgyPrice();
    return Boolean(p.getUnits.length) && ![...p.buyUnits, ...p.getUnits].some((v) => !v.available);
  }
  private offerOn(): boolean {
    return !this.choice() || (this.s.offer && this.offerReady());
  }
  /** How many times the offer is added: the theme's quantity (once when the offer doesn't repeat). */
  private times(): number {
    if (!this.choice()) return 1;
    return this.view.kind === "bxgy" && !this.view.bxgy?.repeat ? 1 : this.s.qty;
  }

  add = async () => {
    if (this.s.busy) return;
    const items = this.items();
    if (!items.length) return;
    const total = this.summary();
    this.s.busy = true;
    this.s.note = null;
    this.render();
    try {
      const result = await this.env.add(items, total);
      // Buy X get Y: the merchant's "deal reached" words confirm the add (the offer is complete once added).
      const done = this.view.kind === "bxgy" && this.offerOn() && this.view.copy.done ? fill(this.view.copy.done, { buy: this.view.bxgy?.buy.qty || 1, get: this.view.bxgy?.get.qty || 1 }) : "";
      this.s.note = result.ok ? { kind: "ok", text: result.message || done || this.env.tx.added, link: result.link } : { kind: "err", text: result.message || this.env.tx.error };
      if (result.ok) {
        if (this.offerOn()) this.env.track?.("add", { value: total.total, units: total.units, tier: this.s.tier || undefined });
        if (this.view.kind === "box") this.s.picks = {};
        if (this.view.kind === "bxgy") void this.after();
      }
    } catch (error) {
      this.s.note = { kind: "err", text: (error as Error)?.message || this.env.tx.error };
    }
    this.s.busy = false;
    this.render();
    // The theme's button may be out of sight of the message.
    if (this.s.note?.kind === "err" && this.usesTheme()) this.el.querySelector(".elx-bd__note")?.scrollIntoView({ block: "nearest" });
  };

  /* ------------------------------------------------------------ setup */

  private tiers(): Tier[] {
    return (this.view.kind === "box" ? this.view.box?.tiers : this.view.tiers)?.filter((t) => t && t.qty > 0) || [];
  }
  private tier(): Tier | undefined {
    return this.tiers().find((t) => t.id === this.s.tier);
  }

  private init() {
    const { view, s } = this;
    if (view.kind === "tiers") {
      const list = this.tiers();
      if (!s.tier) {
        const sorted = [...list].sort(byQty);
        const pre = this.env.preselect ? list.find((t) => t.preselect) : undefined;
        s.tier = (pre || sorted[0] || list[0])?.id || "";
      }
      const qty = this.tier()?.qty || 1;
      if (s.units.length !== qty) s.units = Array.from({ length: qty }, (_, i) => s.units[i] || s.base);
    }
    for (const item of view.items || []) {
      if (!(item.id in s.setOn)) s.setOn[item.id] = true;
      const product = this.products[item.productId];
      if (!s.setVar[item.id] || !itemVariants(product, item).some((v) => v.id === s.setVar[item.id]))
        s.setVar[item.id] = defaultVariant(product, item)?.id || item.variantIds?.[0] || "";
    }
    for (const item of view.addons || []) {
      if (!(item.id in s.addOn)) s.addOn[item.id] = false;
      if (!s.addVar[item.id]) s.addVar[item.id] = defaultVariant(this.products[item.productId], item)?.id || item.variantIds?.[0] || "";
    }
    if (view.kind === "bxgy" && view.bxgy) {
      const buy = this.buyProduct();
      const bq = Math.max(1, view.bxgy.buy.qty || 1);
      const def = buy === this.product ? s.base : defaultVariant(buy)?.id || "";
      s.units = Array.from({ length: bq }, (_, i) => (this.variantOf(buy, s.units[i]) ? s.units[i] : def));
      const gets = this.getProducts();
      if (!gets.some((p) => p.id === s.getP)) s.getP = gets[0]?.id || "";
      const gq = Math.max(1, view.bxgy.get.qty || 1);
      const getP = this.products[s.getP] || (this.product?.id === s.getP ? this.product : undefined);
      const gdef = getP === this.product ? s.base : defaultVariant(getP)?.id || "";
      s.getVar = Array.from({ length: gq }, (_, i) => (getP?.variants.some((v) => v.id === s.getVar[i]) ? s.getVar[i] : gdef));
    }
  }

  /** Async follow-ups: load missing box products, read the cart for bxgy progress. */
  private async after() {
    const { view, env } = this;
    if (env.load) {
      const ids = [
        ...(view.box?.steps || []).flatMap((st) => st.productIds),
        ...(view.items || []).map((i) => i.productId),
        ...(view.addons || []).map((i) => i.productId),
        ...(view.bxgy?.get.productIds || []),
        ...(view.bxgy?.buy.productIds || []),
        ...(view.tiers || []).map((t) => t.gift?.productId || ""),
      ].map(String);
      const missing = [...new Set(ids)].filter((id) => id && id !== this.product?.id && !this.products[id]);
      if (missing.length) {
        this.s.loading = true;
        this.render();
        // In batches, the first step's products first: a big box fills up while the shopper looks at it.
        for (let i = 0; i < missing.length; i += LOAD_BATCH) {
          try {
            Object.assign(this.products, await env.load(missing.slice(i, i + LOAD_BATCH)));
          } catch {
            /* cards for products that didn't load are left out */
          }
          this.s.loading = i + LOAD_BATCH < missing.length;
          this.init();
          this.render();
        }
      }
    }
    if (view.kind === "bxgy" && env.inCart && this.isFree()) {
      this.s.inCart = await env.inCart(view.code, this.buyIds()).catch(() => null);
      this.render();
    }
  }

  /* ------------------------------------------------------------ events */

  private onChange(event: Event) {
    const t = event.target as HTMLInputElement | HTMLSelectElement;
    const d = t.dataset || {};
    const s = this.s;
    if (t.name?.startsWith("elx-tier")) return this.pickTier(t.value, true);
    if (t.name?.startsWith("elx-offer")) {
      s.offer = t.value === "1";
      s.note = null;
      const total = this.summary();
      this.env.track?.("select", { value: total.total, units: total.units });
      return this.render();
    }
    const single = !this.offerOn();
    // Choosing a size or product of the offer means the shopper wants the offer.
    if (d.unit || d.set || d.setv || d.getv || d.getp) s.offer = true;
    if (d.unit) s.units[Number(d.unit)] = t.value;
    else if (d.set) s.setOn[d.set] = single || (t as HTMLInputElement).checked;
    else if (d.setv) s.setVar[d.setv] = t.value;
    else if (d.addon) s.addOn[d.addon] = (t as HTMLInputElement).checked;
    else if (d.addonv) s.addVar[d.addonv] = t.value;
    else if (d.getv) s.getVar[Number(d.getv)] = t.value;
    else if (d.getp) {
      s.getP = t.value;
      s.getVar = [];
      this.init();
    } else if (d.cardv) s.cardVar[d.cardv] = t.value;
    else return;
    s.note = null;
    if (d.set || d.addon) this.env.track?.("select", { tier: s.tier || undefined, value: this.summary().total, units: this.summary().units });
    this.render();
  }

  private pickTier(id: string, fromShopper: boolean) {
    const s = this.s;
    if (!this.tiers().some((t) => t.id === id)) return;
    s.tier = id;
    s.note = null;
    s.units = [];
    this.init();
    if (fromShopper) {
      const total = this.summary();
      this.env.track?.("select", { tier: id, value: total.total, units: total.units });
    }
    this.render();
  }

  private onClick(event: Event) {
    const button = (event.target as Element).closest?.<HTMLElement>("[data-act]");
    if (!button || !this.el.contains(button) || (button as HTMLButtonElement).disabled) return;
    const { act, key } = button.dataset;
    if (act === "add") void this.add();
    else if (act === "go") this.env.theme?.go();
    else if (act === "step" && key) {
      this.s.step = key;
      this.render();
    } else if ((act === "inc" || act === "dec") && key) this.bump(key, act === "inc" ? 1 : -1);
    else if (act === "rm" && key) {
      delete this.s.picks[key];
      this.render();
    }
  }

  /* --------------------------------------------------------------- box */

  private boxCount(stepId?: string) {
    return Object.entries(this.s.picks).reduce((n, [key, c]) => (!stepId || key.startsWith(`${stepId}|`) ? n + c : n), 0);
  }
  private boxMax(): number {
    const qtys = this.tiers().map((t) => t.qty);
    return qtys.length ? Math.max(...qtys) : 0;
  }
  private bump(key: string, delta: number) {
    const [stepId, productId] = key.split("|");
    const step = this.view.box?.steps.find((st) => st.id === stepId);
    const product = this.products[productId];
    if (!step || !product) return;
    const variant = this.cardVariant(step, product);
    if (!variant) return;
    const pick = `${stepId}|${variant.id}`;
    if (delta > 0) {
      if (!variant.available || !this.canAdd(step)) return;
      this.s.picks[pick] = (this.s.picks[pick] || 0) + 1;
    } else {
      // Remove the shown variant first, else any variant of this product in this step.
      const keyToDrop = this.s.picks[pick] ? pick : Object.keys(this.s.picks).find((k) => k.startsWith(`${stepId}|`) && product.variants.some((v) => `${stepId}|${v.id}` === k));
      if (!keyToDrop) return;
      this.s.picks[keyToDrop] -= 1;
      if (this.s.picks[keyToDrop] <= 0) delete this.s.picks[keyToDrop];
    }
    this.s.note = null;
    this.env.track?.("select", { units: this.boxCount() });
    this.render();
  }
  private canAdd(step: BoxStep) {
    const max = this.boxMax();
    return !(max && this.boxCount() >= max) && !(step.max && this.boxCount(step.id) >= step.max);
  }
  private cardVariant(step: BoxStep, product: Product): Variant | undefined {
    const id = this.s.cardVar[`${step.id}|${product.id}`];
    return product.variants.find((v) => v.id === id) || defaultVariant(product);
  }
  private boxUnits(): { variant: Variant; product: Product; key: string; count: number }[] {
    const out: { variant: Variant; product: Product; key: string; count: number }[] = [];
    for (const [key, count] of Object.entries(this.s.picks)) {
      const [, variantId] = key.split("|");
      for (const product of Object.values(this.products)) {
        const variant = product.variants.find((v) => v.id === variantId);
        if (variant) {
          out.push({ variant, product, key, count });
          break;
        }
      }
    }
    return out;
  }
  /** "2/3", "at least 2", "up to 3" for a step's tab or title. */
  private stepCount(step: BoxStep, n: number) {
    if (step.max) return `${n}/${step.max}`;
    if (step.min && n < step.min) return fill(this.env.tx.at_least, { n: step.min });
    return String(n);
  }
  /** The box tier reached with `count` picks (highest tier whose qty ≤ count). */
  private boxTier(count: number): Tier | undefined {
    return [...this.tiers()].sort(byQty).filter((t) => t.qty <= count).pop();
  }

  /* -------------------------------------------------------------- bxgy */

  private buyIds(): string[] {
    const ids = this.view.bxgy?.buy.productIds || [];
    return ids.length ? ids.map(String) : this.product ? [this.product.id] : [];
  }
  private buyProduct(): Product | undefined {
    const ids = this.buyIds();
    if (this.product && ids.includes(this.product.id)) return this.product;
    // None of them loaded: no offer, rather than one with a product that doesn't count (the admin preview shows a sample).
    return ids.map((id) => this.products[id]).find(Boolean) || (this.env.preview ? this.product : undefined);
  }
  private getProducts(): Product[] {
    const ids = this.view.bxgy?.get.productIds || [];
    if (!ids.length) return this.buyProduct() ? [this.buyProduct()!] : [];
    return ids.map((id) => (this.product?.id === String(id) ? this.product : this.products[id])).filter(Boolean) as Product[];
  }
  private isFree() {
    const deal = this.view.bxgy?.get.deal;
    return Boolean(deal && ((deal.type === "percent" && Number(deal.value) >= 100) || (deal.type === "price" && Number(deal.value) <= 0)));
  }
  /** Buy units still needed for the next free group, given what's in the cart. */
  private needBuy(): number {
    const bq = Math.max(1, this.view.bxgy?.buy.qty || 1);
    const have = this.s.inCart ? Math.max(0, this.s.inCart.buy - this.s.inCart.free * bq) : 0;
    return have >= bq ? 0 : bq - have;
  }

  /* ------------------------------------------------------------ prices */

  private variantOf(product: Product | undefined, id: string): Variant | undefined {
    return product?.variants.find((v) => v.id === id);
  }
  private baseVariant(): Variant | undefined {
    return this.variantOf(this.product, this.s.base) || defaultVariant(this.product);
  }
  private tierPrice(tier: Tier): Price {
    const base = this.baseVariant();
    const chosen = tier.id === this.s.tier;
    const units = Array.from({ length: tier.qty }, (_, i) => (chosen && this.variantOf(this.product, this.s.units[i])) || base).filter(Boolean) as Variant[];
    return price(units, tier.deal, this.env.money, this.view.design.showCompareAt);
  }
  private giftOf(tier?: Tier) {
    const gift = tier?.gift;
    if (!gift?.variantId) return null;
    const product = this.products[gift.productId];
    const variant = product?.variants.find((v) => v.id === String(gift.variantId));
    if (variant && !variant.available) return null;
    return { ...gift, title: gift.title || product?.title || "", image: gift.image?.url || variant?.image || product?.image || "" };
  }
  private addonItems(): { item: BundleItem; product: Product; variant: Variant }[] {
    return (this.view.addons || [])
      .filter((item) => this.s.addOn[item.id])
      .map((item) => {
        const product = this.products[item.productId];
        return { item, product, variant: this.variantOf(product, this.s.addVar[item.id]) || defaultVariant(product, item) };
      })
      .filter((x) => x.product && x.variant?.available) as { item: BundleItem; product: Product; variant: Variant }[];
  }
  private addonUnits() {
    return this.addonItems().reduce((sum, x) => sum + Math.max(1, x.item.qty || 1), 0);
  }
  private addonTotal() {
    return this.addonItems().reduce((sum, x) => sum + x.variant.price * Math.max(1, x.item.qty || 1), 0);
  }

  /** Set rows: the page product first (added when the set doesn't list it), then the other items. */
  private setRows() {
    const items = this.view.items || [];
    const rows: { item: BundleItem; product?: Product; variant?: Variant; on: boolean; required: boolean; page: boolean; extra: boolean; follows: boolean }[] = [];
    if (this.product && !items.some((item) => String(item.productId) === this.product!.id)) {
      rows.push({
        item: { id: "__page", productId: this.product.id, qty: 1 },
        product: this.product,
        variant: this.baseVariant(),
        on: true,
        required: true,
        page: true,
        extra: true,
        follows: true,
      });
    }
    for (const item of items) {
      const product = item.productId === this.product?.id ? this.product : this.products[item.productId];
      // With the theme's button, the page's product follows the theme's own size and colour picker.
      const follows = product === this.product && this.usesTheme() && itemVariants(product, item).some((v) => v.id === this.s.base);
      const variant = (follows && this.baseVariant()) || this.variantOf(product, this.s.setVar[item.id]) || (product === this.product ? this.baseVariant() : defaultVariant(product, item));
      rows.push({ item, product, variant, on: !item.optional || (this.s.setOn[item.id] !== false && Boolean(variant?.available)), required: !item.optional, page: product === this.product, extra: false, follows });
    }
    // Each product's own page starts with that product ("This item").
    return rows.sort((a, b) => Number(b.page) - Number(a.page));
  }
  private setPrice() {
    const rows = this.setRows().filter((r) => r.on && r.variant);
    const deal = this.view.deal ?? this.view.tiers?.[0]?.deal;
    const units = (list: typeof rows) => list.flatMap((r) => Array.from({ length: Math.max(1, r.item.qty || 1) }, () => r.variant!));
    const inDeal = rows.filter((r) => !r.extra);
    // The deal covers the required items (like the Function); optional ones and the page product (when the set doesn't list it) are full price.
    const dealRows = inDeal.filter((r) => r.required);
    const rest = rows.filter((r) => !dealRows.includes(r));
    const main = price(units(dealRows), deal, this.env.money, this.view.design.showCompareAt);
    const plain = price(units(rest), undefined, this.env.money, this.view.design.showCompareAt);
    return { ...main, subtotal: main.subtotal + plain.subtotal, total: main.total + plain.total, compare: main.compare + plain.compare, units: main.units + plain.units, dealRows };
  }
  /** `full`: without counting what's already in the cart (a second, third… time the offer is added). */
  private bxgyPrice(full = false) {
    const bx = this.view.bxgy!;
    const buy = this.buyProduct();
    const need = full ? this.s.units.length : this.needBuy();
    const buyUnits = this.s.units.slice(0, need).map((id) => this.variantOf(buy, id) || defaultVariant(buy)).filter(Boolean) as Variant[];
    const getP = this.getProducts().find((p) => p.id === this.s.getP);
    const getUnits = this.s.getVar.map((id) => this.variantOf(getP, id) || defaultVariant(getP)).filter(Boolean) as Variant[];
    let whole = buyUnits;
    let off = getUnits;
    // Both sides can be either product: checkout discounts the cheapest ones (a free item is marked, so it stays the free one).
    const getIds = bx.get.productIds.map(String);
    if (buy && getP && !this.isFree() && this.buyIds().includes(getP.id) && (!getIds.length || getIds.includes(buy.id))) {
      const sorted = [...buyUnits, ...getUnits].sort((x, y) => x.price - y.price);
      off = sorted.slice(0, getUnits.length);
      whole = sorted.slice(getUnits.length);
    }
    const a = price(whole, undefined, this.env.money, this.view.design.showCompareAt);
    const b = price(off, bx.get.deal, this.env.money, this.view.design.showCompareAt);
    const subtotal = a.subtotal + b.subtotal;
    const total = a.total + b.total;
    return { subtotal, total, compare: a.compare + b.compare, saved: subtotal - total, percent: subtotal ? Math.floor(((subtotal - total) / subtotal) * 100 + 1e-6) : 0, units: a.units + b.units, buyUnits, getUnits, getP, buy };
  }
  private boxPrice() {
    const units = this.boxUnits().flatMap((u) => Array.from({ length: u.count }, () => u.variant));
    return packPrice(units, this.tiers(), this.env.money, this.view.design.showCompareAt);
  }

  /** Just this item, at its normal price. */
  private singlePrice(qty: number) {
    const base = this.baseVariant();
    return price(base ? Array.from({ length: qty }, () => base) : [], undefined, this.env.money, this.view.design.showCompareAt);
  }
  /** The offer's price for the theme's quantity: once `first`, then `more` for every further time. */
  private repeated(first: { total: number; units: number; compare: number; saved: number }, more: typeof first) {
    const n = this.times() - 1;
    return { total: first.total + more.total * n, units: first.units + more.units * n, compare: first.compare + more.compare * n, saved: first.saved + more.saved * n };
  }

  /** Total of what the button adds (bundle + ticked add-ons). */
  private summary(): { total: number; units: number; compare: number; saved: number } {
    let p: { total: number; units: number; compare: number; saved: number } = { total: 0, units: 0, compare: 0, saved: 0 };
    if (this.view.kind === "tiers") {
      const tier = this.tier();
      if (tier) p = this.tierPrice(tier);
    } else if (!this.offerOn()) p = this.singlePrice(this.s.qty);
    else if (this.view.kind === "set") p = this.repeated(this.setPrice(), this.setPrice());
    else if (this.view.kind === "bxgy" && this.view.bxgy) p = this.repeated(this.bxgyPrice(), this.bxgyPrice(true));
    else if (this.view.kind === "box") p = this.boxPrice();
    const extra = this.addonTotal();
    return { total: p.total + extra, units: p.units + this.addonUnits(), compare: p.compare + extra, saved: p.saved };
  }

  /* -------------------------------------------------------------- items */

  private attrs(group?: string, gift?: boolean): Record<string, string> {
    const out: Record<string, string> = { [ATTR_BUNDLE]: this.view.code, [ATTR_VARIANT]: this.env.variant || "main" };
    if (group) out[ATTR_GROUP] = group;
    if (gift) out[ATTR_GIFT] = "1";
    return out;
  }

  /** Cart lines for the current choice (same variant + properties merged). */
  items(): CartItem[] {
    const lines: CartItem[] = [];
    const push = (variantId: string | undefined, quantity: number, properties?: Record<string, string>) => {
      if (!variantId || quantity <= 0) return;
      const id = /^\d+$/.test(variantId) ? Number(variantId) : variantId;
      const same = lines.find((l) => l.id === id && JSON.stringify(l.properties || {}) === JSON.stringify(properties || {}));
      if (same) same.quantity += quantity;
      else lines.push(properties ? { id, quantity, properties } : { id, quantity });
    };
    const { view } = this;
    if (view.kind === "tiers") {
      const tier = this.tier();
      if (!tier) return [];
      this.s.units.forEach((id) => push(id || this.s.base, 1, this.attrs()));
      const gift = this.giftOf(tier);
      if (gift) push(gift.variantId, 1, this.attrs(undefined, true));
    } else if (!this.offerOn()) {
      push(this.s.base, this.s.qty);
    } else if (view.kind === "set") {
      for (let n = 0; n < this.times(); n++) {
        const group = uid();
        for (const row of this.setRows()) if (row.on && row.variant?.available) push(row.variant.id, Math.max(1, row.item.qty || 1), row.extra ? undefined : this.attrs(group));
      }
    } else if (view.kind === "bxgy" && view.bxgy) {
      for (let n = 0; n < this.times(); n++) {
        const group = uid();
        const p = this.bxgyPrice(n > 0);
        p.buyUnits.forEach((v) => push(v.id, 1, this.attrs(group)));
        p.getUnits.forEach((v) => push(v.id, 1, this.attrs(group, this.isFree())));
      }
    } else if (view.kind === "box") {
      const group = uid();
      this.boxUnits().forEach((u) => push(u.variant.id, u.count, this.attrs(group)));
    }
    for (const x of this.addonItems()) push(x.variant.id, Math.max(1, x.item.qty || 1));
    return lines;
  }

  /* ------------------------------------------------------------- render */

  render() {
    const html = this.html();
    const tpl = document.createElement("div");
    tpl.innerHTML = html;
    const active = (this.el.getRootNode() as Document | ShadowRoot).activeElement as HTMLElement | null;
    const focusKey = active && this.el.contains(active) ? active.getAttribute("data-f") : null;
    // Only the children change: the host keeps its own attributes (code, design variables).
    for (const { name, value } of [...this.el.attributes]) tpl.setAttribute(name, value);
    morph(this.el, tpl);
    if (focusKey && !active?.isConnected) this.el.querySelector<HTMLElement>(`[data-f="${focusKey}"]`)?.focus();
    this.syncTheme();
    this.paintHighlight();
  }

  private syncTheme() {
    if (!this.env.theme || !this.usesTheme()) return;
    // Sets and Buy X get Y write nothing into the theme's form: "just this item" is the theme's normal add,
    // and the offer (several lines) is added by the widget when the theme's button is pressed.
    if (this.view.kind === "tiers") this.env.theme.sync(this.tier()?.qty || 1, this.attrs());
    this.env.theme.express(!this.needsOwnAdd());
  }

  private paintHighlight() {
    this.el.querySelectorAll(".is-hl").forEach((x) => x.classList.remove("is-hl"));
    const part = this.env.highlight;
    if (!part) return;
    this.el.querySelectorAll(`[data-part="${CSS.escape(part)}"]`).forEach((x) => x.classList.add("is-hl"));
  }

  private pct(value: number) {
    return percentText(value, this.env.money.format);
  }
  private m(cents: number) {
    return esc(money(cents, this.env.money.format));
  }
  private t(key: keyof Texts, vars: Record<string, string | number> = {}) {
    return esc(fill(this.env.tx[key], vars));
  }

  private html(): string {
    const { view } = this;
    let body = "";
    let vars: Record<string, string | number> = {};
    if (view.kind === "tiers") [body, vars] = this.tiersHtml();
    else if (view.kind === "set") [body, vars] = this.setHtml();
    else if (view.kind === "bxgy") [body, vars] = this.bxgyHtml();
    else if (view.kind === "box") [body, vars] = this.boxHtml();
    if (!body) return "";
    const head =
      view.copy.heading || view.copy.subheading
        ? `<div class="elx-bd__head" data-part="heading" data-k="head">${view.copy.heading ? `<p class="elx-bd__title" id="elx-h-${esc(view.code)}-${this.uidSuffix()}">${esc(fill(view.copy.heading, vars))}</p>` : ""}${
            view.copy.subheading ? `<p class="elx-bd__subhead">${esc(fill(view.copy.subheading, vars))}</p>` : ""
          }</div>`
        : "";
    return `${head}${body}`;
  }
  private uidSuffix() {
    return (this.seq ||= Math.floor(Math.random() * 1e6));
  }
  private headingId() {
    return this.view.copy.heading ? `elx-h-${esc(this.view.code)}-${this.uidSuffix()}` : "";
  }

  private img(url: string | null | undefined, alt: string, size: number, cls = "elx-bd__img") {
    if (!url || !this.view.design.showImages) return "";
    return `<img class="${cls}" src="${esc(sized(url, size * 2))}" alt="${esc(alt)}" width="${size}" height="${size}" loading="lazy" decoding="async">`;
  }

  private select(list: Variant[], value: string, data: string, label: string) {
    if (list.length < 2) return "";
    const opts = list
      .map((v) => `<option value="${esc(v.id)}"${v.id === value ? " selected" : ""}${v.available ? "" : " disabled"}>${esc(v.title)}${v.available ? "" : ` · ${this.t("sold_out")}`}</option>`)
      .join("");
    return `<select class="elx-bd__select" ${data} aria-label="${esc(label)}">${opts}</select>`;
  }

  private priceHtml(p: { total: number; compare: number }, extra = "") {
    const was = this.view.design.showCompareAt !== false && p.compare > p.total ? `<s class="elx-bd__was"><span class="elx-bd__sr">${this.t("regular")} </span>${this.m(p.compare)}</s>` : "";
    return `<span class="elx-bd__price"><span class="elx-bd__now">${this.m(p.total)}</span>${was}${extra}</span>`;
  }

  private savingText(p: { saved: number; percent: number }) {
    if (p.saved <= 0) return "";
    return this.view.design.savingAs === "percent" ? this.t("save_pct", { n: this.pct(p.percent) }) : `${MINUS}${this.m(p.saved)}`;
  }

  private totalHtml(p: { total: number; compare: number; units: number }, unitPrice?: number) {
    if (!this.view.design.showTotal) return "";
    const unit = unitPrice !== undefined && this.view.design.showUnitPrice && p.units > 1 ? ` · ${this.m(unitPrice)} ${esc(untouched(this.view.design.unitLabel, TEXT.each) || this.env.tx.each)}` : "";
    const was = this.view.design.showCompareAt !== false && p.compare > p.total ? `<s class="elx-bd__was"><span class="elx-bd__sr">${this.t("regular")} </span>${this.m(p.compare)}</s>` : "";
    return `<div class="elx-bd__total" data-part="total" data-k="total"><span class="elx-bd__tl">${this.t("total")} <span class="elx-bd__muted">· ${
      p.units === 1 ? this.t("item") : this.t("items", { n: p.units })
    }${unit}</span></span><span class="elx-bd__tv">${was}<strong>${this.m(p.total)}</strong></span></div>`;
  }

  /** "Just this item" or the offer: what the theme's Add to cart button will add. */
  private choiceHtml(offerPrice: { total: number; compare: number; saved: number; percent: number }, name: string, sub: string, vars: Record<string, string | number>) {
    if (!this.choice()) return "";
    const ready = this.offerReady();
    const on = this.offerOn();
    const option = (value: "0" | "1", title: string, small: string, p: { total: number; compare: number }, extra = "", disabled = false) => {
      const picked = (value === "1") === on;
      return `<label class="elx-bd__opt${picked ? " is-on" : ""}${disabled ? " is-off" : ""}" data-k="o-${value}"><input class="elx-bd__in" type="radio" name="elx-offer-${esc(this.view.code)}-${this.uidSuffix()}" value="${value}" data-f="o${value}"${
        picked ? " checked" : ""
      }${disabled ? " disabled" : ""}><span class="elx-bd__dot" aria-hidden="true"></span><span class="elx-bd__body"><span class="elx-bd__name">${esc(title)}</span>${small ? `<span class="elx-bd__sub">${esc(small)}</span>` : ""}</span>${this.priceHtml(p, extra)}</label>`;
    };
    const { copy } = this.view;
    const save = this.savingText(offerPrice);
    return `<fieldset class="elx-bd__tiers elx-bd__choice" data-part="choice" data-k="choice"><legend class="elx-bd__sr">${this.t("your_choice")}</legend>${option(
      "0",
      fill(copy.single, vars) || this.env.tx.just_item,
      "",
      this.singlePrice(1),
    )}${option("1", fill(copy.full, vars) || name, ready ? sub : this.s.loading ? "" : this.env.tx.sold_out, offerPrice, save ? `<span class="elx-bd__save">${save}</span>` : "", !ready)}</fieldset>`;
  }

  private buttonHtml(label: string, total: number, disabled = false) {
    const { design } = this.view;
    const theme = this.usesTheme();
    const note = this.noteHtml();
    if (theme && this.env.theme)
      return `${this.env.far ? `<button type="button" class="elx-bd__go" data-act="go" data-k="go" data-f="go">${this.t("go_button")}</button>` : ""}${note}`;
    if (theme)
      return `<div class="elx-bd__themebtn" data-part="button" data-k="btn">${this.t("theme_button")}</div>${note}`;
    const text = design.showTotal ? label : `${label} · ${this.m(total)}`;
    return `<button type="button" class="elx-bd__btn${this.s.busy ? " is-busy" : ""}" data-act="add" data-part="button" data-k="btn" data-f="add"${
      disabled || this.s.busy ? " disabled" : ""
    }${this.s.busy ? ' aria-busy="true"' : ""}><span>${text}</span></button>${note}`;
  }

  private noteHtml() {
    const n = this.s.note;
    const inner = n ? `${esc(n.text)}${n.link ? ` <a href="${esc(n.link)}">${this.t("view_cart")}</a>` : ""}` : "";
    return `<p class="elx-bd__note${n ? ` is-${n.kind}` : ""}" role="status" aria-live="polite" data-k="note">${inner}</p>`;
  }

  private addonsHtml(): string {
    const list = (this.view.addons || []).filter((item) => this.products[item.productId]);
    if (!list.length) return "";
    const rows = list
      .map((item) => {
        const product = this.products[item.productId];
        const variants = itemVariants(product, item);
        const variant = variants.find((v) => v.id === this.s.addVar[item.id]) || defaultVariant(product, item);
        if (!variant) return "";
        const on = this.s.addOn[item.id];
        const qty = Math.max(1, item.qty || 1);
        const title = item.title || product.title;
        return `<div class="elx-bd__row${on ? " is-on" : ""}" data-part="${esc(item.id)}" data-k="a-${esc(item.id)}"><label class="elx-bd__check"><input class="elx-bd__in" type="checkbox" data-addon="${esc(
          item.id,
        )}"${on ? " checked" : ""}${variant.available ? "" : " disabled"}><span class="elx-bd__box" aria-hidden="true"></span><span class="elx-bd__sr">${esc(title)}</span></label>${this.img(
          variant.image || product.image || item.image?.url,
          "",
          44,
        )}<span class="elx-bd__body"><span class="elx-bd__name">${esc(title)}${qty > 1 ? ` <span class="elx-bd__muted">× ${qty}</span>` : ""}</span>${this.select(
          variants,
          variant.id,
          `data-addonv="${esc(item.id)}"`,
          title,
        )}</span><span class="elx-bd__price"><span class="elx-bd__now">+${this.m(variant.price * qty)}</span></span></div>`;
      })
      .join("");
    return `<div class="elx-bd__addons" data-part="addons" data-k="addons"><p class="elx-bd__label">${this.t("addons")}</p>${rows}</div>`;
  }

  /* tiers ------------------------------------------------------------- */

  private tiersHtml(): [string, Record<string, string | number>] {
    const { view, s } = this;
    const tiers = this.tiers();
    if (!tiers.length || !this.product || !this.baseVariant()) return ["", {}];
    const chosen = this.tier() || tiers[0];
    const chosenPrice = this.tierPrice(chosen);
    const layout = view.design.layout || "cards";
    const unitLabel = untouched(view.design.unitLabel, TEXT.each) || this.env.tx.each;
    const imgSize = layout === "cards" ? 56 : layout === "grid" ? 72 : 40;
    const cards = tiers
      .map((tier) => {
        const p = this.tierPrice(tier);
        const on = tier.id === chosen.id;
        const unit = p.total / Math.max(1, tier.qty);
        const vars = { qty: tier.qty, saved: money(p.saved, this.env.money.format), percent: this.pct(p.percent), unit: money(unit, this.env.money.format), total: money(p.total, this.env.money.format) };
        const title = fill(tier.title, vars) || String(tier.qty);
        const sub = fill(tier.subtitle, vars);
        const unitLine = view.design.showUnitPrice && tier.qty > 1 && !/\{unit\}/.test(tier.subtitle || "") ? `${this.m(unit)} ${esc(unitLabel)}` : "";
        const gift = this.giftOf(tier);
        const chips = [
          gift ? `<span class="elx-bd__chip is-gift">${this.t("gift", { title: gift.title })}</span>` : "",
          tier.freeShipping ? `<span class="elx-bd__chip">${this.t("free_ship")}</span>` : "",
        ].join("");
        // Savings as a percent show on every pack (the winning ladder did). Savings as money leave the smaller
        // packs once a bigger one is chosen (don't invite a downgrade); bigger packs can show the step up instead.
        const always = view.design.savingAs === "percent";
        let extra = "";
        if (tier.qty > chosen.qty && view.design.showUpgrade) extra = `<span class="elx-bd__up">${this.t("step_up", { total: money(p.total - chosenPrice.total, this.env.money.format), n: tier.qty })}</span>`;
        else if ((always || tier.qty >= chosen.qty) && p.saved > 0) extra = `<span class="elx-bd__save">${this.savingText(p)}</span>`;
        const image = tier.image?.url || (tier.qty === 1 || on ? this.baseVariant()?.image || this.product?.image : this.product?.image);
        return `<label class="elx-bd__opt${on ? " is-on" : ""}${tier.badge ? " has-badge" : ""}" data-part="${esc(tier.id)}" data-k="t-${esc(tier.id)}"><input class="elx-bd__in" type="radio" name="elx-tier-${esc(view.code)}-${this.uidSuffix()}" value="${esc(
          tier.id,
        )}"${on ? " checked" : ""}><span class="elx-bd__dot" aria-hidden="true"></span>${this.img(image, "", imgSize)}<span class="elx-bd__body"><span class="elx-bd__name">${esc(title)}</span>${
          tier.badge ? `<span class="elx-bd__badge">${esc(tier.badge)}</span>` : ""
        }${sub ? `<span class="elx-bd__sub">${esc(sub)}</span>` : ""}${unitLine ? `<span class="elx-bd__sub">${unitLine}</span>` : ""}${chips ? `<span class="elx-bd__chips">${chips}</span>` : ""}</span>${this.priceHtml(
          p,
          extra,
        )}</label>`;
      })
      .join("");
    const variants = this.product.variants;
    const units =
      chosen.qty > 1 && variants.length > 1
        ? `<div class="elx-bd__units" data-k="units"><p class="elx-bd__label">${this.t("choose")}</p><div class="elx-bd__ugrid">${s.units
            .map(
              (id, i) =>
                `<label class="elx-bd__field"><span class="elx-bd__flabel">${this.t("unit", { n: i + 1 })}</span>${this.select(
                  variants,
                  id,
                  `data-unit="${i}" data-f="u${i}"`,
                  fill(this.env.tx.unit, { n: i + 1 }),
                )}</label>`,
            )
            .join("")}</div></div>`
        : "";
    const hid = this.headingId();
    const group = `<fieldset class="elx-bd__tiers" data-k="tiers"${hid ? ` aria-labelledby="${hid}"` : ""}>${hid ? "" : `<legend class="elx-bd__sr">${esc(view.name || "Bundle")}</legend>`}${cards}</fieldset>`;
    const soldOut = s.units.some((id) => this.variantOf(this.product, id)?.available === false);
    const sum = this.summary();
    const addons = this.addonsHtml();
    const label = soldOut ? this.env.tx.sold_out : fill(view.design.buttonLabel || this.env.tx.add, { qty: chosen.qty, total: money(sum.total, this.env.money.format) });
    const body = `${group}${units}${addons}${this.totalHtml({ ...sum, units: sum.units }, chosenPrice.total / Math.max(1, chosen.qty))}${this.buttonHtml(
      esc(label),
      sum.total,
      soldOut,
    )}`;
    return [`<div class="elx-bd__w" data-kind="tiers" data-layout="${esc(layout)}" data-k="w">${body}</div>`, this.varsFor(chosenPrice, chosen.qty)];
  }

  private varsFor(p: Price | { saved: number; percent: number; total: number; units: number }, qty: number) {
    return {
      qty,
      saved: money(p.saved, this.env.money.format),
      percent: this.pct(p.percent),
      total: money(p.total, this.env.money.format),
      unit: money(p.total / Math.max(1, qty), this.env.money.format),
    };
  }

  /* set --------------------------------------------------------------- */

  private setHtml(): [string, Record<string, string | number>] {
    const rows = this.setRows();
    if (!rows.some((r) => r.product && !r.extra)) return ["", {}];
    const p = this.setPrice();
    const single = !this.offerOn();
    const rowsHtml = rows
      .map((r) => {
        if (!r.product || !r.variant) return "";
        const qty = Math.max(1, r.item.qty || 1);
        const title = r.item.title || r.product.title;
        const variants = itemVariants(r.product, r.item);
        // "Just this item": the other items aren't ticked; ticking one chooses the set.
        const ticked = r.on && (!single || r.page);
        const check = r.required && ticked
          ? `<span class="elx-bd__check is-fixed"><span class="elx-bd__box is-on" aria-hidden="true"></span></span>`
          : `<label class="elx-bd__check"><input class="elx-bd__in" type="checkbox" data-set="${esc(r.item.id)}" data-f="s-${esc(r.item.id)}"${ticked ? " checked" : ""}${
              r.variant.available ? "" : " disabled"
            }><span class="elx-bd__box" aria-hidden="true"></span><span class="elx-bd__sr">${esc(title)}</span></label>`;
        const unitPrices = { total: r.variant.price * qty, compare: Math.max(r.variant.price, r.variant.compare || 0) * qty };
        const select = r.follows ? "" : this.select(variants, r.variant.id, `data-setv="${esc(r.item.id)}" data-f="sv-${esc(r.item.id)}"`, title);
        return `<div class="elx-bd__row${r.on ? " is-on" : ""}" data-part="${esc(r.item.id)}" data-k="s-${esc(r.item.id)}">${check}${this.img(
          r.variant.image || r.product.image || r.item.image?.url,
          "",
          52,
        )}<span class="elx-bd__body"><span class="elx-bd__name">${r.page ? `<span class="elx-bd__tag">${this.t("this_item")}</span> ` : ""}${esc(title)}${
          qty > 1 ? ` <span class="elx-bd__muted">× ${qty}</span>` : ""
        }</span>${r.follows && r.variant.title !== "Default Title" ? `<span class="elx-bd__sub">${esc(r.variant.title)}</span>` : ""}${select}</span>${this.priceHtml(
          unitPrices,
        )}</div>`;
      })
      .join("");
    const sum = this.summary();
    const count = this.items().reduce((n, line) => n + line.quantity, 0);
    const save = this.savingText({ saved: p.saved * this.times(), percent: p.percent });
    const total = !this.offerOn()
      ? this.totalHtml(sum)
      : this.view.design.showTotal
      ? `<div class="elx-bd__total" data-part="total" data-k="total"><span class="elx-bd__tl">${this.t("total")}${
          save ? ` <span class="elx-bd__save">${save}</span>` : ""
        }</span><span class="elx-bd__tv">${sum.compare > sum.total && this.view.design.showCompareAt !== false ? `<s class="elx-bd__was"><span class="elx-bd__sr">${this.t("regular")} </span>${this.m(sum.compare)}</s>` : ""}<strong>${this.m(
          sum.total,
        )}</strong></span></div>`
      : "";
    const vars = this.varsFor(p, p.units);
    const choice = this.choiceHtml(p, this.env.tx.full_set, fill(this.env.tx.items, { n: p.units }), vars);
    // A product the store doesn't show (unpublished, still loading) can't be added: without it the set's price doesn't count.
    const missing = !this.env.preview && rows.some((r) => r.required && !r.variant);
    const unavailable = (missing && !this.s.loading) || rows.some((r) => r.required && r.variant && !r.variant.available);
    const label = unavailable ? this.env.tx.sold_out : fill(this.view.design.buttonLabel || this.env.tx.add_set, { n: count, qty: count, total: money(sum.total, this.env.money.format) });
    return [
      `<div class="elx-bd__w" data-kind="set" data-k="w"><div class="elx-bd__rows" data-k="rows">${rowsHtml}</div>${choice}${this.addonsHtml()}${total}${this.buttonHtml(esc(label), sum.total, unavailable || missing)}</div>`,
      vars,
    ];
  }

  /* bxgy -------------------------------------------------------------- */

  private bxgyHtml(): [string, Record<string, string | number>] {
    const bx = this.view.bxgy;
    if (!bx) return ["", {}];
    const p = this.bxgyPrice();
    if (!p.buy || !p.getP) return ["", {}];
    const bq = Math.max(1, bx.buy.qty || 1);
    const gq = Math.max(1, bx.get.qty || 1);
    const free = this.isFree();
    const getWord = free ? this.env.tx.free : bx.get.deal.type === "percent" ? fill(this.env.tx.off, { n: this.pct(bx.get.deal.value) }) : `${MINUS}${money(p.getUnits.length ? price(p.getUnits, undefined, this.env.money).subtotal - price(p.getUnits, bx.get.deal, this.env.money).total : 0, this.env.money.format)}`;
    const vars = { buy: bq, get: gq, ...this.varsFor(p, p.units) };
    const buyImg = this.variantOf(p.buy, this.s.units[0])?.image || p.buy.image;
    const getImg = this.variantOf(p.getP, this.s.getVar[0])?.image || p.getP.image;
    const offer = `<div class="elx-bd__offer" data-part="offer" data-k="offer"><div class="elx-bd__side">${this.img(buyImg, "", 64)}<span class="elx-bd__k">${this.t("buy", { n: bq })}</span></div><span class="elx-bd__plus" aria-hidden="true">+</span><div class="elx-bd__side is-get">${this.img(
      getImg,
      "",
      64,
    )}<span class="elx-bd__k">${this.t("get", { n: gq })} · ${esc(getWord)}</span></div></div>`;
    const need = this.needBuy();
    const inCart = this.s.inCart && this.s.inCart.buy > 0 && need < bq ? `<p class="elx-bd__chip is-info" data-k="incart">${this.t("in_cart", { n: bq - need })}</p>` : "";
    const buyVariants = p.buy.variants;
    const fields: string[] = [];
    // One item to buy: the theme's own picker already chooses its size or colour.
    if (buyVariants.length > 1 && !(this.choice() && bq === 1))
      for (let i = 0; i < need; i++)
        fields.push(
          `<label class="elx-bd__field"><span class="elx-bd__flabel">${this.t("unit", { n: i + 1 })}</span>${this.select(buyVariants, this.s.units[i], `data-unit="${i}" data-f="u${i}"`, fill(this.env.tx.unit, { n: i + 1 }))}</label>`,
        );
    const gets = this.getProducts();
    const getChoice =
      gets.length > 1
        ? `<label class="elx-bd__field is-wide"><span class="elx-bd__flabel">${this.t("your_free")}</span><select class="elx-bd__select" data-getp="1" data-f="gp">${gets
            .map((g) => `<option value="${esc(g.id)}"${g.id === this.s.getP ? " selected" : ""}>${esc(g.title)}</option>`)
            .join("")}</select></label>`
        : "";
    const getVariants = p.getP.variants;
    if (getVariants.length > 1)
      this.s.getVar.forEach((id, i) =>
        fields.push(
          `<label class="elx-bd__field"><span class="elx-bd__flabel">${free ? this.t("your_free") : `${this.t("unit", { n: need + i + 1 })} · ${esc(getWord)}`}</span>${this.select(getVariants, id, `data-getv="${i}" data-f="g${i}"`, `${getWord} ${i + 1}`)}</label>`,
        ),
      );
    const picker = getChoice || fields.length ? `<div class="elx-bd__units" data-k="units">${getChoice}<div class="elx-bd__ugrid">${fields.join("")}</div></div>` : "";
    const sum = this.summary();
    const save = this.savingText({ saved: p.saved * this.times(), percent: p.percent });
    const total = !this.offerOn()
      ? this.totalHtml(sum)
      : this.view.design.showTotal
      ? `<div class="elx-bd__total" data-part="total" data-k="total"><span class="elx-bd__tl">${this.t("total")} <span class="elx-bd__muted">· ${this.t("items", { n: sum.units - this.addonUnits() })}</span>${
          save ? ` <span class="elx-bd__save">${save}</span>` : ""
        }</span><span class="elx-bd__tv">${sum.compare > sum.total && this.view.design.showCompareAt !== false ? `<s class="elx-bd__was"><span class="elx-bd__sr">${this.t("regular")} </span>${this.m(sum.compare)}</s>` : ""}<strong>${this.m(sum.total)}</strong></span></div>`
      : "";
    const soldOut = [...p.buyUnits, ...p.getUnits].some((v) => !v.available);
    const label = soldOut ? this.env.tx.sold_out : fill(this.view.design.buttonLabel || this.env.tx.add_set, { n: p.units, qty: p.units, total: money(sum.total, this.env.money.format) });
    const choice = this.choiceHtml(p, `${fill(this.env.tx.buy, { n: bq })}, ${fill(this.env.tx.get, { n: gq })} · ${getWord}`, fill(this.env.tx.items, { n: p.units }), vars);
    const done = need === 0 && this.view.copy.done ? `<p class="elx-bd__done" data-k="done">${esc(fill(this.view.copy.done, vars))}</p>` : "";
    return [
      `<div class="elx-bd__w" data-kind="bxgy" data-k="w">${offer}${inCart}${done}${picker}${choice}${this.addonsHtml()}${total}${this.buttonHtml(esc(label), sum.total, soldOut)}</div>`,
      vars,
    ];
  }

  /* box --------------------------------------------------------------- */

  private boxHtml(): [string, Record<string, string | number>] {
    const box = this.view.box;
    if (!box?.steps?.length) return ["", {}];
    const tiers = [...this.tiers()].sort(byQty);
    const count = this.boxCount();
    const reached = this.boxTier(count);
    const next = tiers.find((t) => t.qty > count);
    const minQty = tiers[0]?.qty || 1;
    const stepsShort = box.steps.filter((st) => st.min && this.boxCount(st.id) < st.min);
    const ready = count >= minQty && !stepsShort.length && count > 0;
    const left = next ? next.qty - count : 0;
    const p = this.boxPrice();
    const vars = { left, ...this.varsFor(p, count) };
    const multi = box.steps.length > 1;
    const current = box.steps.find((st) => st.id === this.s.step) || box.steps[0];
    const tabs = multi
      ? `<div class="elx-bd__tabs" role="tablist" data-k="tabs">${box.steps
          .map((st, i) => {
            const n = this.boxCount(st.id);
            const on = st.id === current.id;
            return `<button type="button" role="tab" class="elx-bd__tab${on ? " is-on" : ""}" aria-selected="${on}" data-act="step" data-key="${esc(st.id)}" data-f="tab-${esc(st.id)}" data-part="${esc(
              st.id,
            )}"><span class="elx-bd__tnum">${i + 1}</span>${esc(st.title)}${n || st.min || st.max ? ` <span class="elx-bd__muted">(${this.stepCount(st, n)})</span>` : ""}</button>`;
          })
          .join("")}</div>`
      : current.title || current.min || current.max
        ? `<p class="elx-bd__label" data-part="${esc(current.id)}" data-k="steptitle">${esc(current.title)}${current.min || current.max ? ` <span class="elx-bd__muted">(${this.stepCount(current, this.boxCount(current.id))})</span>` : ""}</p>`
        : "";
    const ladder = tiers.length
      ? `<ol class="elx-bd__ladder" data-part="tiers" data-k="ladder">${tiers
          .map((t) => {
            const deal = [t.deal.type === "percent" && t.deal.value > 0 ? this.t("off", { n: this.pct(t.deal.value) }) : esc(fill(t.subtitle, {})), t.freeShipping ? this.t("free_ship") : ""].filter(Boolean).join(" · ");
            return `<li class="${reached?.id === t.id ? "is-on" : count >= t.qty ? "is-past" : ""}" data-part="${esc(t.id)}"><strong>${esc(fill(t.title, { qty: t.qty }))}</strong>${deal ? `<span>${deal}</span>` : ""}</li>`;
          })
          .join("")}</ol>`
      : "";
    const products = current.productIds.map((id) => this.products[id]).filter(Boolean) as Product[];
    const loading = this.s.loading && products.length < current.productIds.length;
    const cards = products
      .map((product) => {
        const key = `${current.id}|${product.id}`;
        const variant = this.cardVariant(current, product);
        if (!variant) return "";
        const n = Object.entries(this.s.picks).reduce((sum, [k, c]) => (k.startsWith(`${current.id}|`) && product.variants.some((v) => `${current.id}|${v.id}` === k) ? sum + c : sum), 0);
        const can = variant.available && this.canAdd(current);
        const name = esc(product.title);
        const control = n
          ? `<div class="elx-bd__qty"><button type="button" class="elx-bd__qbtn" data-act="dec" data-key="${esc(key)}" data-f="dec-${esc(key)}" aria-label="${this.t("less")}: ${name}">${MINUS}</button><span class="elx-bd__qn" aria-live="polite">${n}</span><button type="button" class="elx-bd__qbtn" data-act="inc" data-key="${esc(
              key,
            )}" data-f="inc-${esc(key)}" aria-label="${this.t("more")}: ${name}"${can ? "" : " disabled"}>+</button></div>`
          : `<button type="button" class="elx-bd__cadd" data-act="inc" data-key="${esc(key)}" data-f="inc-${esc(key)}" aria-label="${this.t("add_one")}: ${name}"${can ? "" : " disabled"}>${
              variant.available ? this.t("add_one") : this.t("sold_out")
            }</button>`;
        return `<div class="elx-bd__card${n ? " is-on" : ""}" data-k="c-${esc(key)}">${this.img(variant.image || product.image, "", 120, "elx-bd__cimg")}<span class="elx-bd__ctitle">${name}</span><span class="elx-bd__cprice">${this.m(
          variant.price,
        )}</span>${this.select(product.variants, variant.id, `data-cardv="${esc(key)}" data-f="cv-${esc(key)}"`, product.title)}${control}</div>`;
      })
      .join("");
    const skeleton = loading ? Array.from({ length: Math.min(4, current.productIds.length - products.length) }, (_, i) => `<div class="elx-bd__card is-skel" data-k="sk-${i}" aria-hidden="true"></div>`).join("") : "";
    const grid = `<div class="elx-bd__grid" data-k="grid-${esc(current.id)}"${multi ? ' role="tabpanel"' : ""}${loading ? ` aria-busy="true"` : ""}>${cards}${skeleton}</div>`;
    const max = this.boxMax() || Math.max(minQty, count, 1);
    const target = next?.qty || max;
    // Not ready: the button itself says how many to pick (evidence B4). Ready: the done copy, plus the next step up.
    const nextDeal = next && next.deal.type === "percent" && next.deal.value > 0 ? ` (${fill(this.env.tx.off, { n: this.pct(next.deal.value) })})` : "";
    const progressText = !count ? this.env.tx.empty_box : !ready ? "" : `${fill(untouched(this.view.copy.done, TEXT.ready) || this.env.tx.ready, vars)}${next ? ` · ${fill(untouched(this.view.copy.progress, TEXT.pick) || this.env.tx.pick, vars)}${nextDeal}` : ""}`;
    const contents = this.boxUnits()
      .map(
        (u) =>
          `<li data-k="p-${esc(u.key)}"><span>${u.count} × ${esc(u.product.title)}${u.variant.title && u.variant.title !== "Default Title" ? ` <span class="elx-bd__muted">${esc(u.variant.title)}</span>` : ""}</span><button type="button" class="elx-bd__x" data-act="rm" data-key="${esc(
            u.key,
          )}" aria-label="${this.t("remove")}: ${esc(u.product.title)}">×</button></li>`,
      )
      .join("");
    const save = this.savingText(p);
    const sum = this.summary();
    // Not ready because a step is short: name that step ("Pick 1 more · Tees"), so the shopper knows where.
    const short = stepsShort[0];
    const label = ready
      ? fill(this.view.design.buttonLabel || this.env.tx.add_box, { n: count, qty: count, total: money(sum.total, this.env.money.format) })
      : count >= minQty && short
        ? `${fill(untouched(this.view.copy.progress, TEXT.pick) || this.env.tx.pick, { ...vars, left: short.min - this.boxCount(short.id) })}${short.title && multi ? ` · ${short.title}` : ""}`
        : fill(untouched(this.view.copy.progress, TEXT.pick) || this.env.tx.pick, { ...vars, left: minQty - count > 0 ? minQty - count : left || 1 });
    const summary = `<div class="elx-bd__sum${ready ? " is-ready" : ""}" data-part="total" data-k="sum"><div class="elx-bd__prog"><span class="elx-bd__bar" style="--p:${Math.min(100, Math.round((count / Math.max(1, target)) * 100))}%"><span></span></span><span class="elx-bd__ptext" aria-live="polite">${esc(
      progressText,
    )}</span></div>${contents ? `<ul class="elx-bd__contents" aria-label="${this.t("in_box")}">${contents}</ul>` : ""}<div class="elx-bd__total" data-k="total"><span class="elx-bd__tl">${this.t("total")} <span class="elx-bd__muted">· ${
      count === 1 ? this.t("item") : this.t("items", { n: count })
    }</span>${save ? ` <span class="elx-bd__save">${save}</span>` : ""}</span><span class="elx-bd__tv">${sum.compare > sum.total && this.view.design.showCompareAt !== false ? `<s class="elx-bd__was"><span class="elx-bd__sr">${this.t("regular")} </span>${this.m(sum.compare)}</s>` : ""}<strong>${this.m(
      sum.total,
    )}</strong></span></div>${this.buttonHtml(esc(label), sum.total, !ready).replace('class="elx-bd__btn', `class="elx-bd__btn${ready ? " is-ready" : ""}`)}</div>`;
    return [`<div class="elx-bd__w" data-kind="box" data-k="w">${ladder}${tabs}${grid}${this.addonsHtml()}${summary}</div>`, vars];
  }
}

/** CSS custom properties for a design (set on the widget root). */
export function designVars(design: View["design"], themeText: string | null): Record<string, string> {
  const out: Record<string, string> = {};
  const set = (name: string, value: string | number | undefined | null) => {
    if (value !== undefined && value !== null && value !== "") out[name] = String(value);
  };
  set("--elx-text", design.text);
  set("--elx-bg", design.background);
  set("--elx-card", design.cardBackground);
  set("--elx-sel", design.selectedBackground);
  set("--elx-line", design.border);
  if (design.radius !== undefined && design.radius !== null) set("--elx-r", `${Math.max(0, Number(design.radius) || 0)}px`);
  const accent = design.accent || design.text || themeText || "#1a1a1a";
  set("--elx-accent", accent);
  const lum = luminance(accent);
  set("--elx-on", lum !== null && lum > 0.45 ? "#111" : "#fff");
  const bgLum = luminance(design.background || design.cardBackground);
  if (bgLum !== null && bgLum < 0.25) set("--elx-save", "#5fd39a");
  return out;
}
