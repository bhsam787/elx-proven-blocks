/**
 * Bundle → storefront payload (`proven.bundles`) and → discount Function
 * config (`$app:bundles/config`), plus `cleanBundle` (validation on save).
 * Pure: shared by the server, tests and the admin.
 */
import { defaultBundle, DEFAULT_DESIGN } from "./defaults";
import { toFnDeal } from "./deal";
import { BUNDLE_SCHEMA } from "./types";
import type {
  BoxStep,
  Bundle,
  BundleCopy,
  BundleDesign,
  BundleStyle,
  BundleItem,
  BundleKind,
  BundleTest,
  BxgyRule,
  CompiledBundle,
  CompiledBundles,
  Deal,
  FnBundle,
  FnConfig,
  Gift,
  ImageRef,
  Tier,
} from "./types";

/* ------------------------------------------------------------------ */
/* Function config */

const unique = (list: string[]) => [...new Set(list.filter(Boolean))];

function fnTiers(tiers: Tier[] | undefined): FnBundle["q"] {
  if (!tiers?.length) return undefined;
  return [...tiers]
    .sort((a, b) => a.qty - b.qty)
    .map((t) => {
      const out: NonNullable<FnBundle["q"]>[number] = { n: t.qty, d: toFnDeal(t.deal) };
      if (t.gift?.variantId) out.g = t.gift.variantId;
      if (t.freeShipping) out.s = true;
      return out;
    });
}

function fnBxgy(rule: BxgyRule | undefined, fallback: string[]): FnBundle["x"] {
  if (!rule) return undefined;
  const bp = rule.buy.productIds.length ? rule.buy.productIds : fallback;
  return {
    bp,
    bn: rule.buy.qty,
    gp: rule.get.productIds,
    gn: rule.get.qty,
    d: toFnDeal(rule.get.deal),
    r: Boolean(rule.repeat),
  };
}

/** The products a set needs (a product listed twice counts as one item with both quantities). */
function fnItems(items: BundleItem[] | undefined): NonNullable<FnBundle["i"]> {
  const need: Record<string, number> = {};
  for (const item of items ?? []) if (!item.optional) need[item.productId] = (need[item.productId] ?? 0) + item.qty;
  return unique((items ?? []).map((item) => item.productId))
    .filter((id) => need[id])
    .map((id) => ({ p: id, n: need[id] }));
}

/** Product ids of the target (collections: resolved ids). */
export function targetProductIds(bundle: Bundle, resolved?: string[]): string[] {
  const t = bundle.target;
  if (t.mode === "collections") return unique(resolved ?? t.resolvedProductIds ?? []);
  if (t.mode === "products") return unique(t.productIds);
  return [];
}

/** Product ids a bundle prices (the Function's `p`). */
function pricedProducts(bundle: Bundle, resolved?: string[]): string[] {
  switch (bundle.kind) {
    case "set":
      return unique((bundle.items ?? []).map((i) => i.productId));
    case "box":
      return unique((bundle.box?.steps ?? []).flatMap((s) => s.productIds));
    case "bxgy":
      return bundle.bxgy?.buy.productIds.length ? unique(bundle.bxgy.buy.productIds) : targetProductIds(bundle, resolved);
    default:
      return targetProductIds(bundle, resolved);
  }
}

function setDeal(bundle: Pick<Bundle, "deal" | "tiers">): Deal | undefined {
  return bundle.deal ?? bundle.tiers?.[0]?.deal;
}

/** The checkout message ("Buy more, save more"); falls back to "Bundle discount". */
export function bundleMessage(bundle: Bundle): string {
  // The merchant's own name for the discount, else a plain name for the offer (never the widget's
  // heading: "How many do you need?" reads wrong next to a saving at checkout).
  const own = (bundle.rules.discountName || "").replace(/\s+/g, " ").trim();
  if (own) return own.slice(0, 120);
  switch (bundle.kind) {
    case "bxgy": {
      const rule = bundle.bxgy;
      if (!rule) return "Bundle discount";
      const deal = rule.get.deal;
      const get = deal.type === "percent" ? (deal.value >= 100 ? "free" : `${Number(deal.value.toFixed(2))}% off`) : "discounted";
      return `Buy ${rule.buy.qty}, get ${rule.get.qty} ${get}`;
    }
    case "box":
      return "Box discount";
    case "set":
      return "Set discount";
    default:
      return "Bundle discount";
  }
}

export function compileFunction(code: string, bundle: Bundle, resolved?: string[]): FnBundle {
  const anyProduct =
    bundle.target.mode === "all" &&
    (bundle.kind === "tiers" || (bundle.kind === "bxgy" && !bundle.bxgy?.buy.productIds.length));
  const fn: FnBundle = {
    c: code,
    k: bundle.kind,
    w: Boolean(bundle.rules.onlyViaWidget),
    p: anyProduct ? [] : pricedProducts(bundle, resolved),
    m: bundleMessage(bundle),
  };
  if (anyProduct) fn.a = true;
  if (bundle.kind === "tiers") fn.q = fnTiers(bundle.tiers);
  if (bundle.kind === "box") fn.q = fnTiers(bundle.box?.tiers);
  if (bundle.kind === "set") {
    fn.i = fnItems(bundle.items);
    fn.d = toFnDeal(setDeal(bundle));
  }
  if (bundle.kind === "bxgy") fn.x = fnBxgy(bundle.bxgy, fn.p);
  if (bundle.rules.startsAt) fn.from = bundle.rules.startsAt;
  if (bundle.rules.endsAt) fn.to = bundle.rules.endsAt;

  const test = bundle.test;
  if (test?.status === "running" && test.variants.length) {
    const tv: NonNullable<FnBundle["tv"]> = {};
    for (const variant of test.variants) {
      const patch = variant.patch || {};
      // What this version's shoppers see: the main bundle with the changed parts.
      const own: Bundle = { ...bundle, ...patch, design: bundle.design, copy: bundle.copy };
      const o: Partial<Pick<FnBundle, "q" | "d" | "x" | "i">> = {};
      if (bundle.kind === "tiers" && patch.tiers) o.q = fnTiers(patch.tiers);
      if (bundle.kind === "box" && patch.box?.tiers) o.q = fnTiers(patch.box.tiers);
      if (bundle.kind === "set" && (patch.deal || patch.tiers)) o.d = toFnDeal(setDeal(own));
      if (bundle.kind === "set" && patch.items) o.i = fnItems(patch.items);
      if (bundle.kind === "bxgy" && patch.bxgy) o.x = fnBxgy(patch.bxgy, targetProductIds(bundle, resolved));
      if (Object.keys(o).length) tv[variant.id] = o;
      // Its own set items, box products or "buy" products count too.
      if (!anyProduct) fn.p = unique([...fn.p, ...pricedProducts(own, resolved)]);
    }
    if (Object.keys(tv).length) fn.tv = tv;
  }
  return fn;
}

/* ------------------------------------------------------------------ */
/* Storefront payload */

/** Every product a bundle shows besides the page product (items, add-ons, gifts, bxgy, box steps), also in its running test's versions. */
export function referencedProductIds(bundle: Bundle): string[] {
  const versions: Partial<Bundle>[] = [bundle, ...(bundle.test?.status === "running" ? bundle.test.variants.map((v) => v.patch) : [])];
  return unique(
    versions.flatMap((one) => [
      ...(one.items ?? []).map((item) => item.productId),
      ...(one.addons ?? []).map((item) => item.productId),
      ...(one.tiers ?? []).map((tier) => tier.gift?.productId ?? ""),
      ...(one.box?.tiers ?? []).map((tier) => tier.gift?.productId ?? ""),
      ...(one.box?.steps ?? []).flatMap((step) => step.productIds),
      ...(one.bxgy?.buy.productIds ?? []),
      ...(one.bxgy?.get.productIds ?? []),
    ]),
  );
}

export function compileStorefront(code: string, bundle: Bundle, handles?: Record<string, string>): CompiledBundle {
  const { test, translations, ...rest } = bundle;
  // A collection's products stay out of the page: `byProduct` already says where the bundle shows.
  const { mode, productIds, collectionIds } = bundle.target;
  const out: CompiledBundle = { ...rest, target: { mode, productIds, collectionIds }, code };
  if (handles) {
    const own: Record<string, string> = {};
    for (const id of referencedProductIds(bundle)) if (handles[id]) own[id] = handles[id];
    if (Object.keys(own).length) out.handles = own;
  }
  if (translations && Object.keys(translations).length) out.l = translations;
  if (test?.status === "running" && (test.variants.length || test.holdout > 0)) {
    out.t = {
      holdout: test.holdout,
      variants: test.variants.map((v) => ({ id: v.id, share: v.share, patch: v.patch })),
    };
  }
  return out;
}

/** Product pages a bundle shows on automatically. */
function pagesOf(bundle: Bundle, resolved?: string[]): string[] {
  switch (bundle.kind) {
    case "set":
      return unique([...targetProductIds(bundle, resolved), ...(bundle.items ?? []).map((i) => i.productId)]);
    case "bxgy":
      return unique([...targetProductIds(bundle, resolved), ...(bundle.bxgy?.buy.productIds ?? [])]);
    default:
      return targetProductIds(bundle, resolved);
  }
}

/** Where a bundle shows and which products its discount counts, to find bundles that get in each other's way. */
export interface BundleReach {
  /** Every product ("All products"). */
  all: boolean;
  pages: string[];
  priced: string[];
  /** Only items added with the bundle get its price. */
  viaWidget: boolean;
}

export function bundleReach(bundle: Bundle, resolved?: string[]): BundleReach {
  return {
    all: bundle.target.mode === "all",
    pages: pagesOf(bundle, resolved),
    priced: pricedProducts(bundle, resolved),
    viaWidget: Boolean(bundle.rules.onlyViaWidget),
  };
}

/**
 * Products two bundles share: both want the same product page (it shows one bundle), or both
 * discounts count for the same product however it's added. "all" = every product; [] = no overlap.
 */
export function sharedProducts(a: BundleReach, b: BundleReach): string[] | "all" {
  if (a.all && b.all) return "all";
  const both = (x: string[], y: string[]) => {
    const set = new Set(y);
    return x.filter((id) => set.has(id));
  };
  const shared = both(a.pages, b.pages);
  if (!a.viaWidget && !b.viaWidget) shared.push(...(a.all ? b.priced : b.all ? a.priced : both(a.priced, b.priced)));
  return unique(shared);
}

export interface CompileEntry {
  code: string;
  bundle: Bundle;
  /** Collection targets resolved to product ids. */
  resolved?: string[];
  /** product id -> handle for the products the bundle refers to (the block loads them by handle). */
  handles?: Record<string, string>;
}

/** All live bundles, in priority order (first = shown first on a product page). */
export function compileAll(entries: CompileEntry[]): CompiledBundles {
  const out: CompiledBundles = { v: BUNDLE_SCHEMA, bundles: {}, byProduct: {}, all: [] };
  for (const { code, bundle, resolved, handles } of entries) {
    out.bundles[code] = compileStorefront(code, bundle, handles);
    if (bundle.target.mode === "all") out.all.push(code);
    for (const id of pagesOf(bundle, resolved)) (out.byProduct[id] ??= []).push(code);
  }
  return out;
}

export function compileFunctionConfig(entries: CompileEntry[]): FnConfig {
  return { v: BUNDLE_SCHEMA, b: entries.map((e) => compileFunction(e.code, e.bundle, e.resolved)) };
}

/* ------------------------------------------------------------------ */
/* cleanBundle: validation and normalisation of anything the admin sends */

const KINDS: BundleKind[] = ["tiers", "set", "bxgy", "box"];
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const str = (v: unknown, max = 200) => (typeof v === "string" ? v.trim().slice(0, max) : typeof v === "number" ? String(v) : "");
const opt = (v: unknown, max = 200) => str(v, max) || undefined;
const bool = (v: unknown) => v === true || v === "true" || v === 1;
function num(v: unknown, min: number, max: number, fallback: number) {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}
const int = (v: unknown, min: number, max: number, fallback: number) => Math.round(num(v, min, max, fallback));
const oneOf = <T extends string>(v: unknown, list: readonly T[], fallback: T): T =>
  list.includes(v as T) ? (v as T) : fallback;

/** "gid://shopify/Product/123" or "123" → "123"; anything else → "". */
export function numericId(v: unknown): string {
  const s = str(v, 120);
  const m = /(\d+)$/.exec(s);
  return m ? m[1] : "";
}
const ids = (v: unknown, max = 250) => unique(arr(v).map(numericId)).slice(0, max);

function cleanId(v: unknown, prefix: string, used: Set<string>, i: number) {
  let id = str(v, 40).replace(/[^A-Za-z0-9_-]/g, "");
  if (!id || used.has(id)) {
    id = `${prefix}${i + 1}`;
    while (used.has(id)) id += "x";
  }
  used.add(id);
  return id;
}

function cleanImage(v: unknown): ImageRef | undefined {
  const o = obj(v);
  const url = str(o.url, 1000);
  if (!/^(https:)?\/\//.test(url) && !url.startsWith("/")) return undefined;
  const img: ImageRef = { url };
  const alt = opt(o.alt, 200);
  if (alt) img.alt = alt;
  if (o.width) img.width = int(o.width, 1, 10000, 0);
  if (o.height) img.height = int(o.height, 1, 10000, 0);
  return img;
}

export function cleanDeal(v: unknown): Deal {
  const o = obj(v);
  const type = oneOf(o.type, ["percent", "amount", "price", "none"] as const, "none");
  if (type === "none") return { type, value: 0 };
  if (type === "percent") return { type, value: Math.round(num(o.value, 0, 100, 0) * 100) / 100 };
  return { type, value: int(o.value, 0, 1e9, 0) };
}

function cleanGift(v: unknown): Gift | undefined {
  const o = obj(v);
  const productId = numericId(o.productId);
  const variantId = numericId(o.variantId);
  if (!productId || !variantId) return undefined;
  const gift: Gift = { productId, variantId };
  const title = opt(o.title, 200);
  if (title) gift.title = title;
  const image = cleanImage(o.image);
  if (image) gift.image = image;
  return gift;
}

function cleanTiers(v: unknown, prefix: string): Tier[] {
  const used = new Set<string>();
  const tiers = arr(v)
    .slice(0, 8)
    .map((raw, i) => {
      const o = obj(raw);
      const t: Tier = {
        id: cleanId(o.id, prefix, used, i),
        qty: int(o.qty, 1, 999, 1),
        deal: cleanDeal(o.deal),
        title: str(o.title, 120) || `${int(o.qty, 1, 999, 1)}`,
      };
      const subtitle = opt(o.subtitle, 200);
      if (subtitle) t.subtitle = subtitle;
      const badge = opt(o.badge, 40);
      if (badge) t.badge = badge;
      const image = cleanImage(o.image);
      if (image) t.image = image;
      if (bool(o.preselect)) t.preselect = true;
      const gift = cleanGift(o.gift);
      if (gift) t.gift = gift;
      if (bool(o.freeShipping)) t.freeShipping = true;
      return t;
    });
  // One quantity per tier, ascending; one preselected tier at most.
  const seen = new Set<number>();
  const out = tiers.filter((t) => (seen.has(t.qty) ? false : (seen.add(t.qty), true))).sort((a, b) => a.qty - b.qty);
  let picked = false;
  for (const t of out) {
    if (t.preselect && !picked) picked = true;
    else delete t.preselect;
  }
  return out;
}

function cleanItems(v: unknown, prefix: string): BundleItem[] {
  const used = new Set<string>();
  return arr(v)
    .slice(0, 20)
    .map((raw, i) => {
      const o = obj(raw);
      const item: BundleItem = { id: cleanId(o.id, prefix, used, i), productId: numericId(o.productId), qty: int(o.qty, 1, 99, 1) };
      const variants = ids(o.variantIds);
      if (variants.length) item.variantIds = variants;
      if (bool(o.optional)) item.optional = true;
      const title = opt(o.title, 200);
      if (title) item.title = title;
      const image = cleanImage(o.image);
      if (image) item.image = image;
      const handle = opt(o.handle, 255);
      if (handle) item.handle = handle;
      return item;
    })
    .filter((item) => item.productId);
}

function cleanBxgy(v: unknown): BxgyRule {
  const o = obj(v);
  const buy = obj(o.buy);
  const get = obj(o.get);
  return {
    buy: { productIds: ids(buy.productIds), qty: int(buy.qty, 1, 99, 1) },
    get: { productIds: ids(get.productIds), qty: int(get.qty, 1, 99, 1), deal: get.deal ? cleanDeal(get.deal) : { type: "percent", value: 100 } },
    repeat: o.repeat === undefined ? true : bool(o.repeat),
  };
}

function cleanSteps(v: unknown): BoxStep[] {
  const used = new Set<string>();
  return arr(v)
    .slice(0, 6)
    .map((raw, i) => {
      const o = obj(raw);
      return {
        id: cleanId(o.id, "s", used, i),
        title: str(o.title, 120),
        productIds: ids(o.productIds, 100),
        min: int(o.min, 0, 99, 0),
        max: int(o.max, 0, 99, 0),
      };
    });
}

const COLOR = /^(#[0-9a-fA-F]{3,8}|rgba?\([\d\s.,%]+\)|hsla?\([\d\s.,%deg]+\)|[a-zA-Z]{3,20})$/;
const color = (v: unknown) => {
  const s = str(v, 60);
  return s && COLOR.test(s) ? s : undefined;
};

function cleanDesign(v: unknown, kind: BundleKind): BundleDesign {
  const o = obj(v);
  const d: BundleDesign = {
    layout: oneOf(o.layout, ["cards", "list", "grid", "compact"] as const, DEFAULT_DESIGN.layout),
    savingAs: oneOf(o.savingAs, ["money", "percent"] as const, "money"),
    showUnitPrice: o.showUnitPrice === undefined ? DEFAULT_DESIGN.showUnitPrice : bool(o.showUnitPrice),
    showCompareAt: o.showCompareAt === undefined ? DEFAULT_DESIGN.showCompareAt : bool(o.showCompareAt),
    showImages: o.showImages === undefined ? DEFAULT_DESIGN.showImages : bool(o.showImages),
    showTotal: o.showTotal === undefined ? DEFAULT_DESIGN.showTotal : bool(o.showTotal),
    // A box always has its own button. "own" on a set or Buy X get Y only counts when the merchant chose it.
    addButton: kind === "box" ? "own" : kind !== "tiers" && !bool(o.ownPicked) ? "theme" : oneOf(o.addButton, ["theme", "own"] as const, "theme"),
  };
  if (d.addButton === "own" && (kind === "set" || kind === "bxgy")) d.ownPicked = true;
  for (const key of ["accent", "text", "background", "cardBackground", "selectedBackground", "border"] as const) {
    const c = color(o[key]);
    if (c) d[key] = c;
  }
  if (o.radius !== undefined && o.radius !== "") d.radius = int(o.radius, 0, 40, 12);
  const unitLabel = opt(o.unitLabel, 40);
  if (unitLabel) d.unitLabel = unitLabel;
  const buttonLabel = opt(o.buttonLabel, 60);
  if (buttonLabel) d.buttonLabel = buttonLabel;
  const css = typeof o.customCss === "string" ? o.customCss.slice(0, 20000) : "";
  // A stray "</style>" would end the storefront style tag.
  if (css.trim()) d.customCss = css.replace(/<\/?style/gi, "");
  const style = cleanStyle(o.style);
  if (style) d.style = style;
  return d;
}

const STYLE_PART = /^\.elx-bd__[a-z0-9-]+$/;
const STYLE_KEY = /^[a-zA-Z]{1,20}$/;
/** One part's style: short plain values only, phone overrides under `m`, desktop ones under `d`. */
function cleanStyleValues(v: unknown, phone = true): Record<string, unknown> | undefined {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj(v)).slice(0, 60)) {
    if (!STYLE_KEY.test(key)) continue;
    if ((key === "m" || key === "d") && phone) {
      const over = cleanStyleValues(value, false);
      if (over) out[key] = over;
    } else if (typeof value === "boolean" || (typeof value === "number" && Number.isFinite(value))) out[key] = value;
    else if (typeof value === "string" && value.length <= 80 && value.trim()) out[key] = value;
  }
  return Object.keys(out).length ? out : undefined;
}
function cleanStyle(v: unknown): BundleStyle | undefined {
  const o = obj(v);
  const root = cleanStyleValues(o.root);
  const parts: Record<string, Record<string, unknown>> = {};
  for (const [selector, value] of Object.entries(obj(o.parts)).slice(0, 80)) {
    const style = STYLE_PART.test(selector) ? cleanStyleValues(value) : undefined;
    if (style) parts[selector] = style;
  }
  if (!root && !Object.keys(parts).length) return undefined;
  return { ...(root ? { root } : {}), ...(Object.keys(parts).length ? { parts } : {}) };
}

function cleanCopy(v: unknown): BundleCopy {
  const o = obj(v);
  const c: BundleCopy = {};
  for (const key of ["heading", "subheading", "progress", "done", "button", "unit", "single", "full"] as const) {
    const s = opt(o[key], 240);
    if (s) c[key] = s;
  }
  return c;
}

function cleanDate(v: unknown): string | undefined {
  const s = str(v, 40);
  if (!s) return undefined;
  const t = Date.parse(s);
  return Number.isFinite(t) ? new Date(t).toISOString() : undefined;
}

function cleanTranslations(v: unknown): Bundle["translations"] {
  const out: NonNullable<Bundle["translations"]> = {};
  for (const [locale, raw] of Object.entries(obj(v)).slice(0, 30)) {
    if (!/^[a-zA-Z]{2,3}(-[a-zA-Z0-9]{2,8})?$/.test(locale)) continue;
    const o = obj(raw);
    const entry: NonNullable<Bundle["translations"]>[string] = {};
    const copy = cleanCopy(o.copy);
    if (Object.keys(copy).length) entry.copy = copy;
    const tiers: Record<string, Partial<Pick<Tier, "title" | "subtitle" | "badge">>> = {};
    for (const [id, t] of Object.entries(obj(o.tiers)).slice(0, 20)) {
      const to = obj(t);
      const tt: Partial<Pick<Tier, "title" | "subtitle" | "badge">> = {};
      const title = opt(to.title, 120);
      const subtitle = opt(to.subtitle, 200);
      const badge = opt(to.badge, 40);
      if (title) tt.title = title;
      if (subtitle) tt.subtitle = subtitle;
      if (badge) tt.badge = badge;
      if (Object.keys(tt).length) tiers[id.slice(0, 40)] = tt;
    }
    if (Object.keys(tiers).length) entry.tiers = tiers;
    if (Object.keys(entry).length) out[locale] = entry;
  }
  return Object.keys(out).length ? out : undefined;
}

function cleanTest(v: unknown, kind: BundleKind): BundleTest | undefined {
  const o = obj(v);
  if (!Object.keys(o).length) return undefined;
  const used = new Set<string>(["main"]);
  const variants = arr(o.variants)
    .slice(0, 3)
    .map((raw, i) => {
      const vo = obj(raw);
      const p = obj(vo.patch);
      const patch: BundleTest["variants"][number]["patch"] = {};
      if (p.tiers) patch.tiers = cleanTiers(p.tiers, "t");
      if (p.items) patch.items = cleanItems(p.items, "i");
      if (p.deal) patch.deal = cleanDeal(p.deal);
      if (p.bxgy && kind === "bxgy") patch.bxgy = cleanBxgy(p.bxgy);
      if (p.box && kind === "box") {
        const box = obj(p.box);
        patch.box = { steps: cleanSteps(box.steps), tiers: cleanTiers(box.tiers, "b") };
      }
      if (p.design) patch.design = cleanDesign(p.design, kind);
      if (p.copy) patch.copy = cleanCopy(p.copy);
      return {
        id: cleanId(vo.id, "v", used, i),
        name: str(vo.name, 60) || `Variant ${String.fromCharCode(66 + i)}`,
        share: int(vo.share, 0, 100, 50),
        patch,
      };
    });
  const test: BundleTest = {
    status: oneOf(o.status, ["off", "running", "ended"] as const, "off"),
    variants,
    holdout: int(o.holdout, 0, 50, 0),
  };
  const startedAt = cleanDate(o.startedAt);
  if (startedAt) test.startedAt = startedAt;
  if (test.status === "ended" && typeof o.winner === "string" && used.has(o.winner)) test.winner = o.winner;
  return test;
}

/** Normalises anything into a valid Bundle (unknown keys dropped, numbers clamped). */
export function cleanBundle(input: unknown): Bundle {
  const o = obj(input);
  const kind = oneOf(o.kind, KINDS, "tiers");
  const base = defaultBundle(kind);
  const target = obj(o.target);
  const rules = obj(o.rules);
  const combines = obj(rules.combinesWith);
  const bundle: Bundle = {
    v: BUNDLE_SCHEMA,
    kind,
    name: str(o.name, 80) || base.name,
    target: {
      mode: oneOf(target.mode, ["products", "collections", "all"] as const, "products"),
      productIds: ids(target.productIds),
      collectionIds: ids(target.collectionIds, 20),
    },
    rules: {
      onlyViaWidget: rules.onlyViaWidget === undefined ? base.rules.onlyViaWidget : bool(rules.onlyViaWidget),
      combinesWith: {
        order: combines.order === undefined ? base.rules.combinesWith.order : bool(combines.order),
        product: combines.product === undefined ? base.rules.combinesWith.product : bool(combines.product),
        shipping: combines.shipping === undefined ? base.rules.combinesWith.shipping : bool(combines.shipping),
      },
    },
    design: o.design ? cleanDesign(o.design, kind) : base.design,
    copy: o.copy ? cleanCopy(o.copy) : base.copy,
  };
  const resolved = ids(target.resolvedProductIds, 2000);
  if (bundle.target.mode === "collections" && resolved.length) bundle.target.resolvedProductIds = resolved;
  const startsAt = cleanDate(rules.startsAt);
  const endsAt = cleanDate(rules.endsAt);
  const discountName = opt(rules.discountName, 60);
  if (discountName) bundle.rules.discountName = discountName;
  if (startsAt) bundle.rules.startsAt = startsAt;
  if (endsAt && (!startsAt || Date.parse(endsAt) > Date.parse(startsAt))) bundle.rules.endsAt = endsAt;

  if (kind === "tiers") bundle.tiers = o.tiers ? cleanTiers(o.tiers, "t") : base.tiers;
  if (kind === "set") {
    bundle.items = cleanItems(o.items, "i");
    if (o.deal) bundle.deal = cleanDeal(o.deal);
    if (o.tiers) bundle.tiers = cleanTiers(o.tiers, "t");
    if (!bundle.deal && !bundle.tiers?.length) bundle.tiers = base.tiers;
  }
  if (kind === "bxgy") bundle.bxgy = o.bxgy ? cleanBxgy(o.bxgy) : base.bxgy;
  if (kind === "box") {
    const box = obj(o.box);
    bundle.box = {
      steps: box.steps ? cleanSteps(box.steps) : base.box!.steps,
      tiers: box.tiers ? cleanTiers(box.tiers, "b") : base.box!.tiers,
    };
  }
  if (o.addons) {
    const addons = cleanItems(o.addons, "a");
    if (addons.length) bundle.addons = addons;
  }
  const translations = cleanTranslations(o.translations);
  if (translations) bundle.translations = translations;
  const test = cleanTest(o.test, kind);
  if (test) bundle.test = test;
  const template = opt(o.template, 60);
  if (template) bundle.template = template;
  return bundle;
}

/** Problems that block publishing (empty = fine). */
export function checkBundle(bundle: Bundle): string[] {
  const errors: string[] = [];
  const t = bundle.target;
  if (t.mode === "products" && !t.productIds.length && bundle.kind === "tiers") errors.push("Pick at least one product.");
  if (t.mode === "collections" && !t.collectionIds.length) errors.push("Pick at least one collection.");
  if (bundle.kind === "tiers" && !(bundle.tiers ?? []).length) errors.push("Add at least one tier.");
  if (bundle.kind === "set" && (bundle.items ?? []).filter((i) => !i.optional).length < 2)
    errors.push("A set needs at least two required products.");
  if (bundle.kind === "box") {
    if (!(bundle.box?.steps ?? []).some((s) => s.productIds.length)) errors.push("Add products to the box.");
    if (!(bundle.box?.tiers ?? []).length) errors.push("Add at least one box size.");
  }
  if (bundle.kind === "bxgy" && !bundle.bxgy?.buy.productIds.length && t.mode === "products" && !t.productIds.length)
    errors.push("Pick the products to buy.");
  if (bundle.kind === "bxgy" && bundle.bxgy && (bundle.bxgy.get.deal.type === "none" || bundle.bxgy.get.deal.value <= 0))
    errors.push("Choose what they get (a % off, an amount off or free).");
  // Two packs or box sizes with the same quantity: the shopper can't tell them apart and only one is priced.
  const sameQty = (list: Tier[] | undefined, what: string) => {
    const seen = new Set<number>();
    for (const tier of list ?? []) {
      if (seen.has(tier.qty)) return errors.push(`Two ${what} have the same quantity (${tier.qty}).`);
      seen.add(tier.qty);
    }
  };
  if (bundle.kind === "tiers") {
    sameQty(bundle.tiers, "tiers");
    if ((bundle.tiers ?? []).length && !(bundle.tiers ?? []).some((tier) => tier.deal.type !== "none" || tier.gift || tier.freeShipping))
      errors.push("Give at least one tier a discount, a gift or free shipping.");
  }
  if (bundle.kind === "box" && bundle.box) {
    sameQty(bundle.box.tiers, "box sizes");
    for (const step of bundle.box.steps)
      if (step.max > 0 && step.min > step.max) errors.push(`“${step.title || "A step"}”: “at least” is more than “at most”.`);
    // Every step capped: the biggest box must still be reachable.
    if (bundle.box.steps.length && bundle.box.steps.every((step) => step.max > 0)) {
      const most = bundle.box.steps.reduce((sum, step) => sum + step.max, 0);
      const smallest = Math.min(...bundle.box.tiers.map((tier) => tier.qty));
      if (bundle.box.tiers.length && most < smallest) errors.push(`The steps allow at most ${most} items, less than the smallest box (${smallest}).`);
    }
  }
  if (bundle.rules.startsAt && bundle.rules.endsAt && bundle.rules.endsAt < bundle.rules.startsAt) errors.push("The end date is before the start date.");
  return errors;
}
