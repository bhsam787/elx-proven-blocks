/**
 * The one pricing engine (Function, widget, admin cart simulator).
 * CONTRACT: keep the `evaluate` signature.
 *
 * Bundled into the discount Function (Javy/QuickJS, 11M-instruction limit).
 * QuickJS is slow at callbacks (map/filter/sort comparators), iterators and
 * Map/Set, so this file uses indexed loops, arrays and plain objects only.
 * Measured with `shopify app function run`: see test/README in the extension.
 *
 * Rules
 * - Only bundles live at `now` (from <= now < to).
 * - A line counts for a bundle when its product is in `p` (or `a` = any
 *   product) and, for `w` bundles, it carries `_elx_b` = the bundle code.
 * - Gift lines (`_elx_gift`) never count as bought units; they get 100% off
 *   (1 unit per qualifying pool) while their bundle's gift tier is met.
 * - set / box: each `_elx_g` group is priced on its own (two boxes = two
 *   prices); lines without a group form one pool.
 * - Each unit gets at most one bundle discount: bundles are applied best
 *   saving first, each on the units still free.
 * - Fixed amounts / exact prices in the config are shop-currency minor units;
 *   `rate` converts them to the cart's presentment currency.
 * - Units are taken most expensive first for fixed / price deals and "buy"
 *   sides; bxgy "get" units are the gift-flagged ones, then the cheapest
 *   (like Shopify's native BXGY).
 */
import type { EvalDiscount, EvalLine, FnBundle, FnConfig, FnDeal } from "./types";

type Tier = NonNullable<FnBundle["q"]>[number];
type Bxgy = NonNullable<FnBundle["x"]>;

/** `qty` units of line number `i`. */
interface Unit {
  i: number;
  qty: number;
}

interface Segment {
  units: Unit[];
  /** Percent off those units, or a fixed total (presentment minor units). */
  percent?: number;
  amount?: number;
  saving: number;
}

/** Effective config of one bundle for this cart (test variant applied). */
interface Live {
  b: FnBundle;
  q: Tier[];
  d?: FnDeal;
  x?: Bxgy;
  /** Line numbers this bundle can use (eligible, plus bxgy get-side lines). */
  idx: number[];
  /** ok[i]: line i counts as a bought unit (eligible, not a gift). */
  ok: boolean[];
  /** Set items that must all be there (the test variant's own ones when it changed them). */
  items?: FnBundle["i"];
  /** bxgy: lines whose product is on the buy / get list; undefined = no list, any product. */
  buys?: boolean[];
  gets?: boolean[];
  segs: Segment[];
  saving: number;
  dirty: boolean;
}

const ATTR_B = "_elx_b";
const ATTR_V = "_elx_v";
const ATTR_G = "_elx_g";
const ATTR_GIFT = "_elx_gift";
const MAX_GROUPS = 100;
/**
 * At most this many bundles (those that match the cart, in config order =
 * priority) are priced per cart. The Function runs JS at roughly 1,000
 * instructions per loop step against an 11M budget, so this cap keeps big
 * carts from failing (a failed Function gives no discount at all). Same cap
 * in the widget and the simulator, so prices always agree.
 */
export const MAX_LIVE_BUNDLES = 8;

let L: EvalLine[] = [];

function isGift(line: EvalLine) {
  const v = line.attrs[ATTR_GIFT];
  return v !== undefined && v !== "" && v !== "0" && v !== "false";
}

function inDates(b: FnBundle, now: number) {
  if (b.from) {
    const t = Date.parse(b.from);
    if (t === t && now < t) return false;
  }
  if (b.to) {
    const t = Date.parse(b.to);
    if (t === t && now >= t) return false;
  }
  return true;
}

/** Lines of these products (walked once per bundle: a list can hold 250 ids). */
function linesOf(ids: string[] | undefined): boolean[] | undefined {
  if (!ids || !ids.length) return undefined;
  const out: boolean[] = [];
  for (let k = 0; k < ids.length; k++) {
    const list = BY_PRODUCT[ids[k]];
    if (list) for (let j = 0; j < list.length; j++) out[list[j]] = true;
  }
  return out;
}

/** Ascending by n (insertion sort: tiny lists). */
function sortTiers(q: Tier[] | undefined): Tier[] {
  const out: Tier[] = [];
  if (!q) return out;
  for (let k = 0; k < q.length; k++) {
    const t = q[k];
    if (!t || !(t.n > 0)) continue;
    let j = out.length;
    out.push(t);
    while (j > 0 && out[j - 1].n > t.n) {
      out[j] = out[j - 1];
      j--;
    }
    out[j] = t;
  }
  return out;
}

function units(list: Unit[]) {
  let n = 0;
  for (let k = 0; k < list.length; k++) n += list[k].qty;
  return n;
}

function value(list: Unit[]) {
  let n = 0;
  for (let k = 0; k < list.length; k++) n += list[k].qty * L[list[k].i].unitPrice;
  return n;
}

/** Most expensive first, stable (insertion sort on a copy). */
function byPriceDesc(list: Unit[]): Unit[] {
  const out: Unit[] = [];
  for (let k = 0; k < list.length; k++) {
    const u = list[k];
    const p = L[u.i].unitPrice;
    let j = out.length;
    out.push(u);
    while (j > 0 && L[out[j - 1].i].unitPrice < p) {
      out[j] = out[j - 1];
      j--;
    }
    out[j] = u;
  }
  return out;
}

/** Takes `n` units from `list` in order: [taken, rest]. */
function take(list: Unit[], n: number): [Unit[], Unit[]] {
  const taken: Unit[] = [];
  const rest: Unit[] = [];
  let left = n;
  for (let k = 0; k < list.length; k++) {
    const u = list[k];
    if (left <= 0) {
      rest.push(u);
      continue;
    }
    const q = u.qty < left ? u.qty : left;
    taken.push({ i: u.i, qty: q });
    if (u.qty > q) rest.push({ i: u.i, qty: u.qty - q });
    left -= q;
  }
  return [taken, rest];
}

/** Saving of `deal` on `list`, as `groups` bundles (amount / price are per bundle). */
function dealSegment(deal: FnDeal | undefined, list: Unit[], groups: number, rate: number): Segment | null {
  if (!deal || !list.length) return null;
  const subtotal = value(list);
  const v = Number(deal.v) || 0;
  if (subtotal <= 0 || (v <= 0 && deal.t !== "x")) return null;
  if (deal.t === "p") {
    const percent = v > 100 ? 100 : v;
    return { units: list, percent, saving: Math.round((subtotal * percent) / 100) };
  }
  let saving = 0;
  if (deal.t === "a") saving = Math.round(v * rate) * groups;
  else if (deal.t === "x") saving = subtotal - Math.round(v * rate) * groups;
  else return null;
  if (saving > subtotal) saving = subtotal;
  if (saving <= 0) return null;
  return { units: list, amount: saving, saving };
}

/** The highest tier reached with `n` units. */
function reached(q: Tier[], n: number): Tier | null {
  let top: Tier | null = null;
  for (let k = 0; k < q.length; k++) if (q[k].n <= n) top = q[k];
  return top;
}

/**
 * Tier pricing of one pool. Percent tiers discount every unit; fixed / price
 * tiers discount full packs, and the leftover units fall to a lower tier.
 */
function tierSegments(q: Tier[], pool: Unit[], rate: number, out: Segment[], depth: number) {
  const n = units(pool);
  const t = reached(q, n);
  if (!t || depth > 8) return;
  if (t.d.t === "p" || t.d.t === "n") {
    const seg = dealSegment(t.d, pool, 1, rate);
    if (seg) out.push(seg);
    return;
  }
  let groups = Math.floor(n / t.n);
  if (groups > MAX_GROUPS) groups = MAX_GROUPS;
  const split = take(byPriceDesc(pool), groups * t.n);
  const seg = dealSegment(t.d, split[0], groups, rate);
  if (seg) out.push(seg);
  if (split[1].length) tierSegments(q, split[1], rate, out, depth + 1);
}

/** Free units of the bundle's eligible lines, per `_elx_g` group (set / box) or as one pool. */
function pools(lv: Live, free: number[], grouped: boolean): Unit[][] {
  const keys: string[] = [];
  const map: Record<string, Unit[]> = {};
  for (let k = 0; k < lv.idx.length; k++) {
    const i = lv.idx[k];
    const qty = free[i];
    const line = L[i];
    if (qty <= 0 || !lv.ok[i]) continue;
    const key = grouped ? "g" + (line.attrs[ATTR_G] || "") : "g";
    let list = map[key];
    if (!list) {
      list = map[key] = [];
      keys.push(key);
    }
    list.push({ i, qty });
  }
  const out: Unit[][] = [];
  for (let k = 0; k < keys.length; k++) out.push(map[keys[k]]);
  return out;
}

function setSegments(lv: Live, pool: Unit[], rate: number, out: Segment[]) {
  const items = lv.items;
  if (!items || !items.length) return;
  // Complete sets in this pool.
  let sets = MAX_GROUPS;
  for (let a = 0; a < items.length; a++) {
    const need = items[a].n > 0 ? items[a].n : 1;
    let have = 0;
    for (let k = 0; k < pool.length; k++) if (L[pool[k].i].productId === items[a].p) have += pool[k].qty;
    const n = Math.floor(have / need);
    if (n < sets) sets = n;
  }
  if (sets <= 0) return;
  const picked: Unit[] = [];
  for (let a = 0; a < items.length; a++) {
    const need = items[a].n > 0 ? items[a].n : 1;
    const mine: Unit[] = [];
    for (let k = 0; k < pool.length; k++) if (L[pool[k].i].productId === items[a].p) mine.push(pool[k]);
    const taken = take(byPriceDesc(mine), sets * need)[0];
    for (let k = 0; k < taken.length; k++) picked.push(taken[k]);
  }
  const seg = dealSegment(lv.d, merge(picked), sets, rate);
  if (seg) out.push(seg);
}

function bxgySegments(lv: Live, free: number[], rate: number, out: Segment[]) {
  const x = lv.x;
  if (!x) return;
  const bn = x.bn > 0 ? x.bn : 1;
  const gn = x.gn > 0 ? x.gn : 1;
  // Candidates: free units of the bundle's lines; gift-flagged lines only on the get side.
  const buy: Unit[] = [];
  const buyGetToo: Unit[] = [];
  const gifts: Unit[] = [];
  const get: Unit[] = [];
  const left: number[] = [];
  for (let k = 0; k < lv.idx.length; k++) {
    const i = lv.idx[k];
    const qty = free[i];
    if (qty <= 0) continue;
    left[i] = qty;
    const canBuy = lv.ok[i] && (!lv.buys || lv.buys[i]);
    const canGet = lv.gets ? lv.gets[i] : !GIFT[i];
    if (canBuy && canGet) buyGetToo.push({ i, qty });
    else if (canBuy) buy.push({ i, qty });
    if (canGet) (GIFT[i] ? gifts : get).push({ i, qty });
  }
  // Buy units that can't be "get" units go first, so gets stay available.
  const buyOrder = byPriceDesc(buy);
  const both = byPriceDesc(buyGetToo);
  for (let k = 0; k < both.length; k++) buyOrder.push(both[k]);
  // The item the shopper was promised for free first (it may cost more than a bought one), then the cheapest.
  const getOrder = gifts;
  const desc = byPriceDesc(get);
  for (let k = desc.length - 1; k >= 0; k--) getOrder.push(desc[k]);

  const got: number[] = [];
  let groups = 0;
  const limit = x.r ? MAX_GROUPS : 1;
  // `left` is consumed in place: a group that can't be completed ends the
  // loop, so its partial picks are never used.
  while (groups < limit) {
    let need = bn;
    for (let k = 0; k < buyOrder.length && need > 0; k++) {
      const i = buyOrder[k].i;
      const have = left[i] || 0;
      if (have <= 0) continue;
      const q = have < need ? have : need;
      left[i] = have - q;
      need -= q;
    }
    if (need > 0) break;
    let want = gn;
    const picked: Unit[] = [];
    for (let k = 0; k < getOrder.length && want > 0; k++) {
      const i = getOrder[k].i;
      const have = left[i] || 0;
      if (have <= 0) continue;
      const q = have < want ? have : want;
      left[i] = have - q;
      picked.push({ i, qty: q });
      want -= q;
    }
    if (want > 0) break;
    for (let k = 0; k < picked.length; k++) got[picked[k].i] = (got[picked[k].i] || 0) + picked[k].qty;
    groups++;
  }
  if (!groups) return;
  const list: Unit[] = [];
  for (let k = 0; k < getOrder.length; k++) {
    const i = getOrder[k].i;
    if (got[i]) {
      list.push({ i, qty: got[i] });
      got[i] = 0;
    }
  }
  const seg = dealSegment(x.d, list, groups, rate);
  if (seg) out.push(seg);
}

/** One entry per line, quantities added up (first-seen order). */
function merge(list: Unit[]): Unit[] {
  const at: number[] = [];
  const out: Unit[] = [];
  for (let k = 0; k < list.length; k++) {
    const u = list[k];
    const pos = at[u.i];
    if (pos !== undefined) out[pos].qty += u.qty;
    else {
      at[u.i] = out.length;
      out.push({ i: u.i, qty: u.qty });
    }
  }
  return out;
}

/** What bundle `lv` gives on the free units. */
function priceBundle(lv: Live, free: number[], rate: number) {
  const out: Segment[] = [];
  const k = lv.b.k;
  if (k === "bxgy") bxgySegments(lv, free, rate, out);
  else {
    const list = pools(lv, free, k !== "tiers");
    for (let p = 0; p < list.length; p++) {
      if (k === "set") setSegments(lv, list[p], rate, out);
      else tierSegments(lv.q, list[p], rate, out, 0);
    }
  }
  let saving = 0;
  for (let s = 0; s < out.length; s++) saving += out[s].saving;
  lv.segs = out;
  lv.saving = saving;
  lv.dirty = false;
}

function toDiscount(b: FnBundle, seg: Segment): EvalDiscount {
  const merged = merge(seg.units);
  const targets: EvalDiscount["targets"] = [];
  for (let k = 0; k < merged.length; k++) targets.push({ lineId: L[merged[k].i].id, quantity: merged[k].qty });
  return {
    bundle: b.c,
    targets,
    value: seg.percent !== undefined ? { percent: seg.percent } : { amount: seg.amount || 0 },
    message: b.m,
  };
}

/** product id -> line numbers (built once per evaluate). */
let BY_PRODUCT: Record<string, number[]> = {};
let GIFT: boolean[] = [];
/** bundle code -> test variant of the first line carrying it. */
let VARIANT: Record<string, string> = {};

function liveConfig(b: FnBundle): Live | null {
  const variant = b.tv ? VARIANT[b.c] : "";
  const o = (variant && b.tv && b.tv[variant]) || {};
  const x = b.k === "bxgy" ? o.x || b.x : undefined;
  const idx: number[] = [];
  const ok: boolean[] = [];
  const seen: boolean[] = [];
  let any = false;
  const add = (i: number, counts: boolean) => {
    const line = L[i];
    if (b.w && line.attrs[ATTR_B] !== b.c) return;
    if (counts && !GIFT[i]) {
      ok[i] = true;
      any = true;
    }
    if (!seen[i]) {
      seen[i] = true;
      idx.push(i);
    }
  };
  if (b.a === true) for (let i = 0; i < L.length; i++) add(i, true);
  else {
    const p = b.p || [];
    for (let k = 0; k < p.length; k++) {
      const list = BY_PRODUCT[p[k]];
      if (list) for (let j = 0; j < list.length; j++) add(list[j], true);
    }
  }
  if (!any) return null;
  if (x && x.gp) {
    for (let k = 0; k < x.gp.length; k++) {
      const list = BY_PRODUCT[x.gp[k]];
      if (list) for (let j = 0; j < list.length; j++) add(list[j], false);
    }
  }
  // Cart order (pools and targets follow it).
  idx.sort((m, n) => m - n);
  const buys = x && linesOf(x.bp);
  const gets = x && (linesOf(x.gp) || buys);
  return { b, q: sortTiers(o.q || b.q), d: o.d || b.d, x, items: o.i || b.i, buys, gets, idx, ok, segs: [], saving: 0, dirty: true };
}

/**
 * Discounts the cart `lines` get from the live bundles in `config` at `now`.
 * `rate`: presentment currency rate (fixed amounts in config are shop currency).
 * Rules: each line unit gets at most one bundle discount (the best per unit);
 * lines with ATTR_GIFT get 100% off only while their bundle's gift tier is met.
 */
export function evaluate(config: FnConfig, lines: EvalLine[], now: Date = new Date(), rate = 1): EvalDiscount[] {
  const result: EvalDiscount[] = [];
  if (!config || !Array.isArray(config.b) || !Array.isArray(lines) || !lines.length) return result;
  const r = rate > 0 ? rate : 1;
  const t = now.getTime();
  L = [];
  for (let k = 0; k < lines.length; k++) {
    const l = lines[k];
    if (!l || !l.id || !(l.quantity > 0) || !(l.unitPrice >= 0)) continue;
    L.push(l.attrs ? l : { id: l.id, productId: l.productId, variantId: l.variantId, quantity: l.quantity, unitPrice: l.unitPrice, attrs: {} });
  }
  if (!L.length) return result;
  BY_PRODUCT = {};
  GIFT = [];
  VARIANT = {};
  for (let i = 0; i < L.length; i++) {
    GIFT[i] = isGift(L[i]);
    const code = L[i].attrs[ATTR_B];
    const v = L[i].attrs[ATTR_V];
    if (code && v && VARIANT[code] === undefined) VARIANT[code] = v;
    const list = BY_PRODUCT[L[i].productId];
    if (list) list.push(i);
    else BY_PRODUCT[L[i].productId] = [i];
  }

  const live: Live[] = [];
  const byCode: Record<string, FnBundle> = {};
  for (let k = 0; k < config.b.length; k++) {
    const b = config.b[k];
    if (!b || !b.c || !inDates(b, t)) continue;
    if (live.length >= MAX_LIVE_BUNDLES) break;
    const lv = liveConfig(b);
    if (lv) {
      live.push(lv);
      byCode[b.c] = b;
    }
  }
  if (!live.length) return result;

  // Free units per line; gift lines only for bxgy bundles (as "get" units).
  const free: number[] = [];
  for (let i = 0; i < L.length; i++) {
    const line = L[i];
    if (!GIFT[i]) free[i] = line.quantity;
    else {
      const b = byCode[line.attrs[ATTR_B] || ""];
      free[i] = b && b.k === "bxgy" ? line.quantity : 0;
    }
  }

  // Gifts and free shipping: decided on the full cart (tiers / box).
  const gifts: Record<string, number> = {};
  const shipping: string[] = [];
  const full: number[] = [];
  for (let i = 0; i < L.length; i++) full[i] = L[i].quantity;
  for (let k = 0; k < live.length; k++) {
    const lv = live[k];
    if (lv.b.k !== "tiers" && lv.b.k !== "box") continue;
    let perk = false;
    for (let a = 0; a < lv.q.length; a++) if (lv.q[a].g || lv.q[a].s) perk = true;
    if (!perk) continue;
    const list = pools(lv, full, lv.b.k === "box");
    let ship = false;
    for (let p = 0; p < list.length; p++) {
      const n = units(list[p]);
      const seen: Record<string, boolean> = {};
      for (let a = 0; a < lv.q.length; a++) {
        const tier = lv.q[a];
        if (tier.n > n) continue;
        if (tier.s) ship = true;
        if (tier.g && !seen[tier.g]) {
          seen[tier.g] = true;
          const key = lv.b.c + "|" + tier.g;
          gifts[key] = (gifts[key] || 0) + 1;
        }
      }
    }
    if (ship) shipping.push(lv.b.c);
  }

  // Best saving first, each on the units still free. Lazy greedy: a cached
  // saving is an upper bound once the bundle's lines lose units (savings
  // shrink with fewer units), so only the current leader is priced again.
  for (let k = 0; k < live.length; k++) priceBundle(live[k], free, r);
  const done: boolean[] = [];
  let guard = live.length * 4 + 8;
  while (guard-- > 0) {
    let best = -1;
    for (let k = 0; k < live.length; k++) {
      if (done[k]) continue;
      if (live[k].saving > 0 && (best < 0 || live[k].saving > live[best].saving)) best = k;
    }
    if (best < 0) break;
    const lv = live[best];
    if (lv.dirty) {
      priceBundle(lv, free, r);
      continue;
    }
    done[best] = true;
    const used: boolean[] = [];
    for (let s = 0; s < lv.segs.length; s++) {
      const seg = lv.segs[s];
      for (let u = 0; u < seg.units.length; u++) {
        free[seg.units[u].i] -= seg.units[u].qty;
        used[seg.units[u].i] = true;
      }
      result.push(toDiscount(lv.b, seg));
    }
    for (let k = 0; k < live.length; k++) {
      const other = live[k];
      if (done[k] || other.dirty || !other.saving) continue;
      for (let a = 0; a < other.idx.length; a++) {
        if (used[other.idx[a]]) {
          other.dirty = true;
          break;
        }
      }
    }
  }

  // Gift lines: 100% off while their tier is met (one unit per qualifying pool).
  for (let i = 0; i < L.length; i++) {
    const line = L[i];
    if (!GIFT[i]) continue;
    const code = line.attrs[ATTR_B] || "";
    const key = code + "|" + line.variantId;
    const left = gifts[key] || 0;
    if (left <= 0) continue;
    const qty = left < line.quantity ? left : line.quantity;
    gifts[key] = left - qty;
    result.push({ bundle: code, targets: [{ lineId: line.id, quantity: qty }], value: { percent: 100 }, message: byCode[code].m });
  }

  // Free shipping unlocked by a tier.
  for (let s = 0; s < shipping.length; s++) {
    const code = shipping[s];
    let own: EvalDiscount | null = null;
    for (let k = 0; k < result.length; k++) {
      if (result[k].bundle === code && result[k].targets.length) {
        own = result[k];
        break;
      }
    }
    if (own) own.freeShipping = true;
    else result.push({ bundle: code, targets: [], value: { percent: 0 }, message: byCode[code].m, freeShipping: true });
  }
  L = [];
  BY_PRODUCT = {};
  GIFT = [];
  VARIANT = {};
  return result;
}
