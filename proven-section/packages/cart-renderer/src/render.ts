/**
 * The drawer as an HTML string (pure: same output in the admin preview and
 * on the storefront). Parts carry `data-elx-block` / `data-elx-part` so the
 * editor can highlight and select them, and `data-elx-action` so behavior.ts
 * can wire them with one delegated listener.
 */
import type {
  AddonBlock,
  AnnouncementBlock,
  Block,
  BannerBlock,
  ButtonBlock,
  CardProduct,
  Cart,
  CartDesign,
  CartLine,
  CheckoutBlock,
  CountdownBlock,
  DiscountBlock,
  GiftBlock,
  ItemsBlock,
  NoteBlock,
  NoticeBlock,
  PaymentsBlock,
  ProductRef,
  RewardGoal,
  RewardsBlock,
  SavingsBlock,
  TotalsBlock,
  TrustBlock,
  UpsellBlock,
  Zone,
} from "../../cart-core/src/types";
import { forDevice } from "../../cart-core/src/phone";
import { numericId } from "../../cart-core/src/compile";
import { renderCanvas } from "./canvas";
import type { RenderContext } from "./context";
import { boxCss, clamp, cssValue, esc, img, safeUrl, styleAttr, text, textCss } from "./html";
import { icon } from "./icons";
import { toPresentment } from "./money";

/** Legacy line property of rewards gifts (value: goal id); still read. */
export const REWARD_PROP = "_elx_reward";
/** Line property of every ELX gift line (value: rewards goal id, or gift block id). Hidden (starts with "_"). */
export const GIFT_PROP = "_elx_gift";

type Line = CartLine & { handle?: string; line_level_total_discount?: number };

/** The goal / gift block id a gift line belongs to ("" = not a gift). */
export const giftOf = (line: CartLine) => String(line.properties?.[GIFT_PROP] ?? line.properties?.[REWARD_PROP] ?? "");
export const isRewardLine = (line: CartLine) => Boolean(giftOf(line));
export const isGiftLine = isRewardLine;

/** Cart value a rewards bar or gift block measures: gift lines never count (no add/remove loops). */
export function rewardBasis(cart: Cart, basis: "subtotal" | "total"): number {
  const gifts = cart.items.filter(isRewardLine).reduce((sum, line) => sum + line.final_line_price, 0);
  return Math.max(0, (basis === "total" ? cart.total_price : cart.items_subtotal_price) - gifts);
}

/** A goal's gift products (old designs: the single `gift`). */
export const goalGifts = (goal: RewardGoal): ProductRef[] => goal.gifts?.length ? goal.gifts : goal.gift ? [goal.gift] : [];

/**
 * A goal's threshold in presentment minor units, or null (hidden in this market).
 * `amounts` wins over `amount`: market handle, then language, then currency
 * (that value is already in the currency), then "default". Other keys are shop
 * currency and get converted. With `amounts` set but no match and no default,
 * the goal is hidden.
 */
export function goalAmount(goal: RewardGoal, ctx: Pick<RenderContext, "rate" | "locale" | "market" | "currency">): number | null {
  const amounts = goal.amounts && Object.keys(goal.amounts).length ? goal.amounts : null;
  if (!amounts) return toPresentment(goal.amount, ctx.rate);
  const pick = (key?: string) => (key && typeof amounts[key] === "number" ? amounts[key] : undefined);
  const locale = ctx.locale?.toLowerCase();
  const byMarket = pick(ctx.market) ?? pick(locale) ?? pick(locale?.split("-")[0]);
  if (byMarket !== undefined) return toPresentment(byMarket, ctx.rate);
  const byCurrency = pick(ctx.currency) ?? pick(ctx.currency?.toUpperCase());
  if (byCurrency !== undefined) return byCurrency;
  const fallback = pick("default");
  return fallback === undefined ? null : toPresentment(fallback, ctx.rate);
}

export type ActiveGoal = RewardGoal & { at: number };

/** The goals shown in this market, by threshold. */
export function activeGoals(block: RewardsBlock, ctx: Pick<RenderContext, "rate" | "locale" | "market" | "currency">): ActiveGoal[] {
  return block.goals
    .map((goal) => ({ ...goal, at: goalAmount(goal, ctx) }))
    .filter((goal): goal is ActiveGoal => goal.at !== null)
    .sort((a, b) => a.at - b.at);
}

/** Gift tiers the cart has unlocked and may hold gifts for (stackGifts off: only the highest). */
export function giftTiers(block: RewardsBlock, cart: Cart, ctx: Pick<RenderContext, "rate" | "locale" | "market" | "currency">): ActiveGoal[] {
  const value = rewardBasis(cart, block.basis);
  const tiers = activeGoals(block, ctx).filter((goal) => goal.reward === "gift" && goalGifts(goal).length && cart.item_count > 0 && value >= goal.at);
  return block.stackGifts === false ? tiers.slice(-1) : tiers;
}

function compareSavings(cart: Cart): number {
  return cart.items.reduce((sum, line) => {
    const compare = line.compare_at_price ?? 0;
    return sum + (compare > line.price ? (compare - line.price) * line.quantity : 0);
  }, 0);
}

export function cartSavings(cart: Cart, includeCompareAt: boolean): number {
  return Math.max(0, cart.total_discount || 0) + (includeCompareAt ? compareSavings(cart) : 0);
}

interface Vars {
  [token: string]: string | number | undefined;
}

/** Replaces {tokens} and renders the text (escaped, **bold**). */
function fill(value: string | undefined, vars: Vars): string {
  return text(String(value ?? "").replace(/\{(\w+)\}/g, (match, key: string) => (vars[key] !== undefined ? String(vars[key]) : match)));
}

function globalVars(design: CartDesign, cart: Cart, ctx: RenderContext): Vars {
  const rewards = [...design.body, ...design.footer].find((block): block is RewardsBlock => block.type === "rewards");
  const vars: Vars = {
    count: cart.item_count,
    subtotal: ctx.money(cart.items_subtotal_price),
    total: ctx.money(cart.total_price),
    savings: ctx.money(cartSavings(cart, true)),
  };
  // No rewards goal: these tokens print nothing (never a fake "$0.00").
  vars.goal = "";
  vars.remaining = "";
  const goals = rewards ? activeGoals(rewards, ctx) : [];
  if (rewards && goals.length) {
    const value = rewardBasis(cart, rewards.basis);
    // {goal} = the free-shipping threshold when there is one (announcements say "free shipping over {goal}").
    const shipping = goals.find((goal) => goal.reward === "shipping");
    const next = shipping ? shipping.at : (goals.find((goal) => goal.at > value) ?? goals[goals.length - 1]).at;
    vars.goal = ctx.money(next);
    vars.remaining = ctx.money(Math.max(0, next - value));
  }
  return vars;
}

interface Scope {
  design: CartDesign;
  cart: Cart;
  ctx: RenderContext;
  vars: Vars;
  zone: Zone;
}

const part = (name: string) => ` data-elx-part="${name}"`;

function shown(block: Block, scope: Scope): boolean {
  if (block.hidden) return false;
  const visibility = block.visibility;
  if (!visibility) return true;
  if (visibility.device === "mobile" && scope.ctx.device !== "phone") return false;
  if (visibility.device === "desktop" && scope.ctx.device === "phone") return false;
  const subtotal = scope.cart.items_subtotal_price;
  if (visibility.minSubtotal && subtotal < toPresentment(visibility.minSubtotal, scope.ctx.rate)) return false;
  if (visibility.maxSubtotal && subtotal > toPresentment(visibility.maxSubtotal, scope.ctx.rate)) return false;
  return true;
}

function wrap(block: Block, scope: Scope, inner: string, extraStyle = ""): string {
  if (!inner) return "";
  const revealed = scope.ctx.reveal === block.id && !shown(block, scope) ? " is-revealed" : "";
  return `<div class="elx-b elx-b--${block.type} elx-b-${block.id.replace(/[^a-zA-Z0-9_-]/g, "")}${revealed}" data-elx-block="${esc(block.id)}" data-elx-zone="${scope.zone}"${styleAttr(boxCss(block.box), extraStyle)}>${inner}</div>`;
}

// ---------------------------------------------------------------------------
// Blocks
// ---------------------------------------------------------------------------

function announcement(block: AnnouncementBlock, scope: Scope): string {
  const items = block.items.filter((item) => item.text?.trim());
  if (!items.length) return "";
  const one = (item: AnnouncementBlock["items"][number], index: number) =>
    `<span class="elx-ann__item${index === 0 ? " is-active" : ""}" data-elx-part="item"${index ? ' aria-hidden="true"' : ""}>${icon(item.icon, 16)}<span>${fill(item.text, scope.vars)}</span></span>`;
  const style = textCss(block.style);
  if (block.mode === "ticker") {
    const run = items.map((item) => `<span class="elx-ann__item">${icon(item.icon, 16)}<span>${fill(item.text, scope.vars)}</span></span>`).join("");
    const seconds = clamp(30 - (block.speed ?? 4) * 2.5, 6, 60, 20) * Math.max(1, items.length / 2);
    return `<div class="elx-ann elx-ann--ticker"${styleAttr(style)}><span class="elx-sr">${items.map((item) => esc(item.text)).join(". ")}</span><div class="elx-ann__track" aria-hidden="true" style="animation-duration:${seconds}s">${run}${run}</div></div>`;
  }
  if (block.mode === "rotate" && items.length > 1)
    return `<div class="elx-ann elx-ann--rotate" data-elx-rotate="${clamp(block.speed ?? 4, 2, 20, 4)}"${styleAttr(style)}>${items.map(one).join("")}</div>`;
  return `<div class="elx-ann elx-ann--still"${styleAttr(style)}>${items.map((item) => one(item, 0)).join("")}</div>`;
}

function rewards(block: RewardsBlock, scope: Scope): string {
  const { ctx, cart } = scope;
  const goals = activeGoals(block, ctx);
  if (!goals.length) return "";
  const value = rewardBasis(cart, block.basis);
  const next = goals.find((goal) => goal.at > value);
  const reached = goals.filter((goal) => goal.at <= value);
  const last = reached[reached.length - 1];
  const max = goals[goals.length - 1].at || 1;
  const vars = { ...scope.vars, remaining: ctx.money(Math.max(0, (next?.at ?? 0) - value)), goal: ctx.money(next?.at ?? max) };
  // Next goal: its own neededText (else progressText), after the last reached goal's unlockedText.
  // Everything reached: doneText (else the last goal's unlockedText).
  let message: string;
  if (next) {
    const needed = fill(next.neededText || block.progressText, vars);
    message = last?.unlockedText ? `${fill(last.unlockedText, vars)} ${needed}` : needed;
  } else message = fill(block.doneText || last?.unlockedText || "", vars);
  const fillColor = cssValue(block.barColor) || "var(--elx-accent)";
  const track = cssValue(block.trackColor) || "var(--elx-border)";
  const height = clamp(block.barHeight ?? 6, 2, 24, 6);
  const percent = Math.min(100, (value / max) * 100);
  let bar = "";
  if (block.look === "steps") {
    let previous = 0;
    bar = `<div class="elx-rw__steps">${goals
      .map((goal) => {
        const span = goal.at - previous || 1;
        const done = Math.max(0, Math.min(1, (value - previous) / span));
        previous = goal.at;
        return `<div class="elx-rw__step${done >= 1 ? " is-done" : ""}"><div class="elx-rw__track" style="height:${height}px;background:${track}"><div class="elx-rw__fill" style="width:${(done * 100).toFixed(1)}%;background:${fillColor}"></div></div>${
          block.showLabels ? `<span class="elx-rw__label">${icon(goal.icon, 14)}${esc(goal.label)}</span>` : ""
        }</div>`;
      })
      .join("")}</div>`;
  } else {
    const markers =
      block.look === "milestones"
        ? goals
            .map((goal) => {
              const at = (goal.at / max) * 100;
              const done = value >= goal.at;
              return `<span class="elx-rw__ms elx-rw__ms--${block.iconStyle ?? "filled"}${done ? " is-done" : ""}" style="left:${at.toFixed(1)}%">${icon(goal.icon === "none" ? "check" : goal.icon, 14)}</span>`;
            })
            .join("")
        : "";
    const labels =
      block.showLabels && (block.look === "milestones" || goals.length > 1)
        ? `<div class="elx-rw__labels">${goals
            .map((goal) => `<span class="elx-rw__label${value >= goal.at ? " is-done" : ""}" style="left:${((goal.at / max) * 100).toFixed(1)}%">${esc(goal.label)}</span>`)
            .join("")}</div>`
        : "";
    bar = `<div class="elx-rw__bar${block.look === "milestones" ? " has-ms" : ""}"><div class="elx-rw__track" style="height:${height}px;background:${track}"${part("track")}><div class="elx-rw__fill" style="width:${percent.toFixed(1)}%;background:${fillColor}"${part("fill")}></div></div>${markers}</div>${labels}`;
  }
  return `<div class="elx-rw elx-rw--${block.look}" role="status"><p class="elx-rw__text"${part("text")}${styleAttr(textCss(block.textStyle))}>${message}</p><div role="progressbar" aria-label="${esc(block.goals[0]?.label || "")}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(percent)}">${bar}</div>${
    block.note ? `<p class="elx-rw__note"${part("note")}>${fill(block.note, vars)}</p>` : ""
  }${giftPicker(block, scope)}</div>`;
}

/** Gifts of the unlocked tiers under the bar (multi-variant ones get a select). */
function giftPicker(block: RewardsBlock, scope: Scope): string {
  const { ctx, cart } = scope;
  if (block.giftsHeading === "") return "";
  const tiers = giftTiers(block, cart, ctx);
  if (!tiers.length) return "";
  const loaded = ctx.products[block.id] ?? [];
  const byHandle = new Map(loaded.map((product) => [product.handle, product]));
  const state = ctx.state;
  const cards: string[] = [];
  for (const tier of tiers) {
    const lines = cart.items.filter((line) => giftOf(line) === tier.id);
    const full = lines.length > 0 && !block.multipleGifts;
    for (const ref of goalGifts(tier)) {
      const product = byHandle.get(ref.handle);
      if (!product) continue;
      const key = `${block.id}:${tier.id}:${product.id}`;
      const fixed = numericId(ref.variantId);
      const available = product.variants.filter((variant) => variant.available);
      const chosenId = fixed ?? state.variants?.[key] ?? available[0]?.id ?? product.variants[0]?.id;
      const variant = product.variants.find((item) => item.id === chosenId) ?? product.variants[0];
      const inCart = lines.some((line) => line.product_id === product.id);
      const busy = Boolean(variant && state.busy?.[`v${variant.id}`]);
      const soldOut = !variant?.available;
      const select =
        !fixed && product.variants.length > 1 && !inCart
          ? `<select class="elx-select" data-elx-variant="${esc(key)}" aria-label="${esc(product.title)}">${product.variants
              .map((item) => `<option value="${item.id}"${item.id === variant?.id ? " selected" : ""}${item.available ? "" : " disabled"}>${esc(item.title)}${item.available ? "" : ` · ${esc(ctx.ui("soldOut"))}`}</option>`)
              .join("")}</select>`
          : "";
      const price = block.giftPriceLabel
        ? `<span class="elx-price is-sale">${esc(block.giftPriceLabel)}</span> <s class="elx-compare">${ctx.money(variant?.price ?? product.price)}</s>`
        : priceHtml(variant?.price ?? product.price, null, ctx);
      const label = block.giftButton || ctx.ui("add");
      // With one gift per tier, picking another swaps it (data-single).
      const button = inCart
        ? `<button type="button" class="elx-btn elx-btn--add is-added" disabled>${icon("check", 16)}<span class="elx-btn__label">${esc(ctx.ui("added"))}</span></button>`
        : soldOut
          ? `<span class="elx-soldout">${esc(ctx.ui("soldOut"))}</span>`
          : `<button type="button" class="elx-btn elx-btn--add" data-elx-action="gift" data-variant="${variant?.id ?? ""}" data-source="${esc(tier.id)}" data-single="${block.multipleGifts ? 0 : 1}"${part("gift-button")} aria-label="${esc(`${label}: ${product.title}`)}"${busy ? " disabled" : ""}>${busy ? '<span class="elx-spinner" aria-hidden="true"></span>' : `<span class="elx-btn__label">${esc(label)}</span>`}</button>`;
      cards.push(
        `<div class="elx-card elx-card--row${inCart ? " is-chosen" : ""}${full && !inCart ? " is-swap" : ""}" data-elx-part="gift-card">${img(product.image, 140, product.title, "elx-card__img")}<div class="elx-card__info"><span class="elx-card__title">${esc(product.title)}</span><div class="elx-card__price">${price}</div>${select}</div><div class="elx-card__action">${button}</div></div>`,
      );
    }
  }
  if (!cards.length) return "";
  const heading = block.giftsHeading ? `<p class="elx-rw__gifts-title"${part("gifts-heading")}>${fill(block.giftsHeading, scope.vars)}</p>` : "";
  return `<div class="elx-rw__gifts">${heading}<div class="elx-cards elx-cards--list">${cards.join("")}</div></div>`;
}

function priceHtml(price: number, compare: number | null | undefined, ctx: RenderContext, show = true): string {
  const strike = show && compare && compare > price ? `<s class="elx-compare">${ctx.money(compare)}</s> ` : "";
  return `${strike}<span class="elx-price${strike ? " is-sale" : ""}">${ctx.money(price)}</span>`;
}

function addButton(kind: UpsellBlock["button"], label: string, ctx: RenderContext, added: boolean, busy: boolean): string {
  if (added) return `${icon("check", 16)}<span class="elx-btn__label">${esc(ctx.ui("added"))}</span>`;
  if (busy) return `<span class="elx-spinner" aria-hidden="true"></span><span class="elx-sr">${esc(ctx.ui("adding"))}</span>`;
  if (kind === "plus") return `${icon("plus", 18)}<span class="elx-sr">${esc(label)}</span>`;
  if (kind === "bag") return `${icon("bag", 18)}<span class="elx-sr">${esc(label)}</span>`;
  if (kind === "arrow") return `<span class="elx-btn__label">${esc(label)}</span>${icon("arrow-right", 16)}`;
  return `<span class="elx-btn__label">${esc(label)}</span>`;
}

function upsellCard(block: UpsellBlock, product: CardProduct, scope: Scope): string {
  const { ctx } = scope;
  const state = ctx.state;
  const variants = product.variants.filter((variant) => variant.available);
  const chosenId = state.variants?.[`${block.id}:${product.id}`] ?? variants[0]?.id ?? product.variants[0]?.id;
  const variant = product.variants.find((item) => item.id === chosenId) ?? product.variants[0];
  const soldOut = !variants.length;
  const added = Boolean(variant && state.added?.[variant.id]);
  const busy = Boolean(variant && state.busy?.[`v${variant.id}`]);
  const picker =
    block.variantPicker && product.variants.length > 1 && !(product.variants.length === 1 && product.variants[0].title === "Default Title")
      ? `<select class="elx-select" data-elx-variant="${esc(`${block.id}:${product.id}`)}" aria-label="${esc(product.title)}">${product.variants
          .map((item) => `<option value="${item.id}"${item.id === variant?.id ? " selected" : ""}${item.available ? "" : " disabled"}>${esc(item.title)}${item.available ? "" : ` · ${esc(ctx.ui("soldOut"))}`}</option>`)
          .join("")}</select>`
      : "";
  const button = soldOut
    ? `<span class="elx-soldout">${esc(ctx.ui("soldOut"))}</span>`
    : `<button type="button" class="elx-btn elx-btn--add elx-btn--${block.button === "text" ? "label" : block.button}${added ? " is-added" : ""}" data-elx-action="add" data-variant="${variant?.id ?? ""}" data-source="${esc(block.id)}"${part("button")}${styleAttr(
        block.buttonColor && `background:${cssValue(block.buttonColor)};border-color:${cssValue(block.buttonColor)}`,
        block.buttonText && `color:${cssValue(block.buttonText)}`,
      )}${busy ? " disabled" : ""} aria-label="${esc(`${block.buttonLabel || ctx.ui("add")}: ${product.title}`)}">${addButton(block.button, block.buttonLabel || ctx.ui("add"), ctx, added, busy)}</button>`;
  return `<div class="elx-card elx-card--${block.card}" data-elx-part="card"${styleAttr(block.cardBackground && `background:${cssValue(block.cardBackground)}`)}><a class="elx-card__media" href="${esc(safeUrl(product.url) ?? "#")}" tabindex="-1">${img(
    product.image,
    block.card === "stack" ? 300 : 140,
    product.title,
    "elx-card__img",
  )}</a><div class="elx-card__info"><a class="elx-card__title" href="${esc(safeUrl(product.url) ?? "#")}"${part("product-title")}>${esc(product.title)}</a><div class="elx-card__price"${part("price")}>${priceHtml(
    variant?.price ?? product.price,
    variant?.compare_at_price ?? product.compare_at_price,
    ctx,
    block.showCompareAt,
  )}</div>${picker}</div><div class="elx-card__action">${button}</div></div>`;
}

function carousel(blockId: string, cards: string[], layout: "carousel" | "list" | "grid", arrows: boolean, ctx: RenderContext): string {
  if (layout !== "carousel") return `<div class="elx-cards elx-cards--${layout}">${cards.join("")}</div>`;
  const nav =
    arrows && cards.length > 1
      ? `<div class="elx-nav"><button type="button" class="elx-nav__btn" data-elx-action="scroll" data-dir="-1" data-target="${esc(blockId)}" aria-label="${esc(ctx.ui("previous"))}">${icon("arrow-right", 16, "elx-flip")}</button><button type="button" class="elx-nav__btn" data-elx-action="scroll" data-dir="1" data-target="${esc(blockId)}" aria-label="${esc(ctx.ui("next"))}">${icon("arrow-right", 16)}</button></div>`
      : "";
  return `${nav}<div class="elx-cards elx-cards--carousel" data-elx-scroller="${esc(blockId)}">${cards.join("")}</div>`;
}

function upsell(block: UpsellBlock, scope: Scope): string {
  const { ctx, cart } = scope;
  const inCart = new Set(cart.items.map((line) => line.product_id));
  const products = (ctx.products[block.id] ?? [])
    .filter((product) => !block.hideInCart || !inCart.has(product.id))
    .slice(0, clamp(block.limit, 1, 12, 4));
  if (!products.length) return "";
  const title = block.title ? `<h3 class="elx-heading"${part("title")}${styleAttr(textCss(block.titleStyle))}>${fill(block.title, scope.vars)}</h3>` : "";
  const head = block.layout === "carousel" && block.arrows && products.length > 1 ? `<div class="elx-row-head">${title}` : title;
  const cards = products.map((product) => upsellCard(block, product, scope));
  if (head !== title) {
    const nav = carousel(block.id, cards, "carousel", true, ctx);
    const split = nav.indexOf('<div class="elx-cards');
    return `${head}${nav.slice(0, split)}</div>${nav.slice(split)}`;
  }
  return `${head}${carousel(block.id, cards, block.layout, false, ctx)}`;
}

function gift(block: GiftBlock, scope: Scope): string {
  const { ctx, cart } = scope;
  const products = ctx.products[block.id] ?? [];
  if (!products.length) return "";
  const need = toPresentment(block.minAmount, ctx.rate);
  const value = rewardBasis(cart, "subtotal");
  const locked = value < need;
  const chosen = new Set(cart.items.filter((line) => line.properties?.[GIFT_PROP] === block.id).map((line) => line.variant_id));
  const title = block.title ? `<h3 class="elx-heading"${part("title")}${styleAttr(textCss(block.titleStyle))}>${fill(block.title, scope.vars)}</h3>` : "";
  const lockedNote = locked && block.lockedText ? `<p class="elx-muted elx-gift__locked"${part("locked")}>${icon("lock", 14)}${fill(block.lockedText, { ...scope.vars, remaining: ctx.money(need - value) })}</p>` : "";
  const cards = products.map((product) => {
    const variant = product.variants.find((item) => item.available) ?? product.variants[0];
    const isChosen = Boolean(variant && chosen.has(variant.id));
    const busy = Boolean(variant && ctx.state.busy?.[`v${variant.id}`]);
    const disabled = locked || !variant?.available || busy;
    const price = block.priceLabel ? `<span class="elx-price is-sale">${esc(block.priceLabel)}</span> <s class="elx-compare">${ctx.money(variant?.price ?? product.price)}</s>` : priceHtml(variant?.price ?? product.price, null, ctx);
    return `<div class="elx-card elx-card--row${isChosen ? " is-chosen" : ""}${locked ? " is-locked" : ""}" data-elx-part="card">${img(product.image, 140, product.title, "elx-card__img")}<div class="elx-card__info"><span class="elx-card__title">${esc(product.title)}</span><div class="elx-card__price">${price}</div></div><div class="elx-card__action"><button type="button" class="elx-btn elx-btn--add${isChosen ? " is-added" : ""}" data-elx-action="gift" data-variant="${variant?.id ?? ""}" data-source="${esc(block.id)}" data-single="${block.single ? 1 : 0}"${part("button")}${styleAttr(
      block.buttonColor && `background:${cssValue(block.buttonColor)};border-color:${cssValue(block.buttonColor)}`,
      block.buttonText && `color:${cssValue(block.buttonText)}`,
    )}${disabled || isChosen ? " disabled" : ""}>${isChosen ? `${icon("check", 16)}<span class="elx-btn__label">${esc(ctx.ui("added"))}</span>` : busy ? '<span class="elx-spinner" aria-hidden="true"></span>' : `<span class="elx-btn__label">${esc(block.buttonLabel || ctx.ui("add"))}</span>`}</button></div></div>`;
  });
  return `${title}${lockedNote}${carousel(block.id, cards, block.layout === "carousel" ? "carousel" : "list", true, ctx)}`;
}

function qtyControl(block: ItemsBlock, line: Line, ctx: RenderContext, busy: boolean): string {
  const dis = busy ? " disabled" : "";
  return `<div class="elx-qty elx-qty--${block.qty}" data-elx-part="qty" role="group" aria-label="${esc(`${ctx.ui("quantity")}: ${line.product_title}`)}"><button type="button" class="elx-qty__btn" data-elx-action="dec" data-key="${esc(line.key)}" aria-label="${esc(ctx.ui("decrease"))}"${dis}>${icon(line.quantity <= 1 && block.remove === "none" ? "trash" : "minus", 16)}</button><span class="elx-qty__value" aria-live="off">${line.quantity}</span><button type="button" class="elx-qty__btn" data-elx-action="inc" data-key="${esc(line.key)}" aria-label="${esc(ctx.ui("increase"))}"${dis}>${icon("plus", 16)}</button></div>`;
}

function removeButton(block: ItemsBlock, line: Line, ctx: RenderContext): string {
  if (block.remove === "none") return "";
  const label = esc(`${ctx.ui("remove")}: ${line.product_title}`);
  const inner = block.remove === "text" ? esc(block.removeText || ctx.ui("remove")) : icon(block.remove === "x" ? "close" : "trash", 18);
  return `<button type="button" class="elx-remove elx-remove--${block.remove}" data-elx-action="remove" data-key="${esc(line.key)}" aria-label="${label}"${part("remove")}>${inner}</button>`;
}

function itemLine(block: ItemsBlock, line: Line, scope: Scope): string {
  const { ctx } = scope;
  const busy = Boolean(ctx.state.busy?.[line.key]);
  const reward = isRewardLine(line);
  const compareUnit = block.showCompareAt && line.compare_at_price && line.compare_at_price > line.price ? line.compare_at_price : line.original_price;
  const compareLine = compareUnit * line.quantity;
  const strike = compareLine > line.final_line_price ? compareLine : 0;
  const saved = strike ? strike - line.final_line_price : 0;
  const variant =
    block.showVariant && line.variant_title && line.variant_title !== "Default Title"
      ? `<p class="elx-line__variant"${part("variant")}${styleAttr(textCss(block.variantStyle))}>${
          line.options_with_values?.length
            ? line.options_with_values.filter((option) => option.value !== "Default Title").map((option) => `${esc(option.name)}: ${esc(option.value)}`).join(" · ")
            : esc(line.variant_title)
        }</p>`
      : "";
  const properties =
    block.showProperties && line.properties
      ? Object.entries(line.properties)
          .filter(([key, value]) => !key.startsWith("_") && value !== "" && value !== null && typeof value !== "object")
          .map(([key, value]) => `<p class="elx-line__prop">${esc(key)}: ${esc(value)}</p>`)
          .join("")
      : "";
  const plan = line.selling_plan_allocation?.selling_plan?.name ? `<p class="elx-line__prop">${esc(line.selling_plan_allocation.selling_plan.name)}</p>` : "";
  const discounts = (line.line_level_discount_allocations ?? [])
    .filter((allocation) => allocation.amount > 0)
    .map((allocation) => `<p class="elx-line__disc">${icon("tag", 13)}${esc(allocation.discount_application.title)} (−${ctx.money(allocation.amount)})</p>`)
    .join("");
  // The same item twice in one bundle offer (e.g. "Buy 1, get 1 20% off") is two lines: number them and say what each gets.
  const offer = !reward && line.properties?._elx_b;
  const twins = offer ? (scope.cart.items as Line[]).filter((other) => !isRewardLine(other) && other.variant_id === line.variant_id && other.properties?._elx_b === offer) : [];
  const cut = line.original_line_price > 0 ? Math.floor((1 - line.final_line_price / line.original_line_price) * 100 + 0.05) : 0;
  const twin =
    twins.length > 1
      ? `<p class="elx-line__prop">${esc(ctx.ui("itemNumber").replace("{n}", String(twins.findIndex((other) => other.key === line.key) + 1)))}${cut > 0 ? ` · ${esc(ctx.ui("percentOff").replace("{n}", String(cut)))}` : ""}</p>`
      : "";
  const free = reward && line.properties?._elx_b && line.final_line_price === 0 ? `<p class="elx-line__prop">${esc(ctx.ui("bundleGift"))}</p>` : "";
  const badge = saved > 0 && block.savingsBadge ? `<span class="elx-badge"${part("badge")}${styleAttr(block.badgeBackground && `background:${cssValue(block.badgeBackground)}`, block.badgeText && `color:${cssValue(block.badgeText)}`)}>${fill(block.savingsBadge, { ...scope.vars, amount: ctx.money(saved) })}</span>` : "";
  const unit =
    block.showUnitPrice && line.unit_price && line.unit_price_measurement
      ? `<p class="elx-line__unit">${ctx.money(line.unit_price)}/${line.unit_price_measurement.reference_value !== 1 ? line.unit_price_measurement.reference_value : ""}${esc(line.unit_price_measurement.reference_unit)}</p>`
      : "";
  const subscribe =
    block.subscribe?.enabled && line.selling_plans?.length
      ? `<label class="elx-sub" data-elx-part="subscribe"><input type="checkbox" class="elx-switch" data-elx-action="plan" data-key="${esc(line.key)}" data-plan="${line.selling_plans[0].id}"${line.selling_plan_allocation ? " checked" : ""}${busy ? " disabled" : ""}><span>${fill(block.subscribe.text, scope.vars)}</span></label>`
      : "";
  const price = `<div class="elx-line__price"${part("price")}${styleAttr(textCss(block.priceStyle))}>${strike ? `<s class="elx-compare">${ctx.money(strike)}</s>` : ""}<span class="elx-price${strike ? " is-sale" : ""}">${line.final_line_price === 0 && reward ? esc(ctx.money(0)) : ctx.money(line.final_line_price)}</span></div>`;
  const left = ctx.stock?.[String(line.variant_id)];
  const lowStock =
    block.lowStockAt && block.lowStockText && left !== undefined && left > 0 && left <= block.lowStockAt
      ? `<p class="elx-line__stock"${part("stock")}>${fill(block.lowStockText, { ...scope.vars, qty: left })}</p>`
      : "";
  const pill = block.linePill ? `<span class="elx-pill"${part("pill")}>${fill(block.linePill, scope.vars)}</span>` : "";
  const error = ctx.state.lineErrors?.[line.key] ? `<p class="elx-error" role="alert">${esc(ctx.state.lineErrors[line.key])}</p>` : "";
  const controls = `<div class="elx-line__controls">${reward ? "" : qtyControl(block, line, ctx, busy)}${removeButton(block, line, ctx)}${block.pricePosition === "below" ? price : ""}</div>`;
  const size = clamp(block.imageSize, 40, 160, 80);
  const ratio = clamp(block.imageRatio ?? 1, 0.5, 2, 1);
  const url = esc(safeUrl(line.url) ?? "#");
  return `<li class="elx-line${busy ? " is-busy" : ""}${block.divider ? " has-divider" : ""}" data-elx-part="line" data-key="${esc(line.key)}"><a class="elx-line__media" href="${url}" tabindex="-1" style="width:${size}px;aspect-ratio:${ratio}">${img(
    line.image,
    size * 2 > 200 ? 300 : 200,
    line.product_title,
    "elx-line__img",
    "image",
  )}</a><div class="elx-line__info"><div class="elx-line__top"><div class="elx-line__text">${block.showVendor && line.vendor ? `<p class="elx-line__vendor"${part("vendor")}${styleAttr(textCss(block.vendorStyle))}>${esc(line.vendor)}</p>` : ""}<a class="elx-line__title" href="${url}"${part("title")}${styleAttr(textCss(block.titleStyle))}>${esc(line.product_title)}</a>${variant}${twin}${free}${properties}${plan}${discounts}${unit}${badge}${pill}${lowStock}</div>${block.pricePosition === "right" ? price : ""}</div>${subscribe}${controls}${error}</div></li>`;
}

function items(block: ItemsBlock, scope: Scope): string {
  const lines = scope.cart.items as Line[];
  if (!lines.length) return "";
  const gone = scope.ctx.state.giftGone;
  const note = gone ? `<p class="elx-line__prop elx-giftgone">${esc(scope.ctx.ui("giftGone").replace("{title}", gone))}</p>` : "";
  return `${note}<ul class="elx-lines" role="list"${part("lines")}>${lines.map((line) => itemLine(block, line, scope)).join("")}</ul>`;
}

function addon(block: AddonBlock, scope: Scope): string {
  const { ctx, cart } = scope;
  const product = ctx.addons[block.id];
  const wantedVariant = numericId(block.product?.variantId);
  const variant = product?.variants.find((item) => item.id === wantedVariant) ?? product?.variants.find((item) => item.available) ?? product?.variants[0];
  if (!variant && !ctx.preview) return "";
  const variantId = variant?.id ?? 0;
  const on = cart.items.some((line) => line.variant_id === variantId);
  const busy = Boolean(ctx.state.busy?.[`v${variantId}`]);
  const price = block.priceText && variant ? `<span class="elx-addon__price"${part("price")}>${fill(block.priceText, { ...scope.vars, amount: ctx.money(variant.price) })}</span>` : "";
  const media = block.image?.url ? img(block.image.url, 96, block.image.alt ?? "", "elx-addon__img", "image") : block.icon && block.icon !== "none" ? `<span class="elx-addon__icon"${part("icon")}${styleAttr(block.accent && `color:${cssValue(block.accent)}`)}>${icon(block.icon, 22)}</span>` : "";
  const id = `elx-addon-${esc(block.id)}`;
  const attrs = `data-elx-action="addon" data-variant="${variantId}" data-on="${on ? 1 : 0}"${busy ? " disabled" : ""}`;
  const control =
    block.control === "button"
      ? `<button type="button" class="elx-btn elx-btn--add${on ? " is-added" : ""}" ${attrs} aria-pressed="${on}" aria-labelledby="${id}">${on ? icon("check", 16) : ""}<span class="elx-btn__label">${esc(on ? ctx.ui("added") : ctx.ui("add"))}</span></button>`
      : `<input type="checkbox" class="${block.control === "toggle" ? "elx-switch" : "elx-check"}" ${attrs}${on ? " checked" : ""} aria-labelledby="${id}"${block.control === "toggle" ? ' role="switch"' : ""}${styleAttr(block.accent && `--elx-accent:${cssValue(block.accent)}`)}>`;
  return `<div class="elx-addon${on ? " is-on" : ""}">${media}<div class="elx-addon__text"><span class="elx-addon__title" id="${id}"${part("title")}>${fill(block.title, scope.vars)} ${price}</span>${block.text ? `<span class="elx-addon__sub"${part("text")}>${fill(block.text, scope.vars)}</span>` : ""}</div>${control}</div>`;
}

function discount(block: DiscountBlock, scope: Scope): string {
  const { ctx, cart } = scope;
  const state = ctx.state;
  const codes = (cart.discount_codes ?? []).filter((code) => code.applicable);
  // Collapsed opens by itself when a code is on the cart (or came in the URL).
  const open = block.look !== "collapsed" || state.discountOpen || Boolean(state.discountError) || codes.length > 0;
  const busy = Boolean(state.busy?.[block.id]);
  const chips =
    block.showApplied && codes.length
      ? `<div class="elx-chips"${part("chips")}>${codes
          .map((code) => `<span class="elx-chip">${icon("tag", 13)}${esc(code.code)}<button type="button" class="elx-chip__x" data-elx-action="discount-remove" data-code="${esc(code.code)}" aria-label="${esc(`${ctx.ui("removeCode")}: ${code.code}`)}">${icon("close", 12)}</button></span>`)
          .join("")}</div>`
      : "";
  const toggle =
    block.look === "collapsed"
      ? `<button type="button" class="elx-toggle" data-elx-action="discount-toggle" aria-expanded="${open}" aria-controls="elx-dc-${esc(block.id)}"${part("label")}>${icon("tag", 16)}<span>${esc(block.label)}</span>${icon("chevron-down", 16, open ? "elx-flip-v" : "")}</button>`
      : block.label && block.look === "field"
        ? `<label class="elx-label" for="elx-dc-in-${esc(block.id)}"${part("label")}>${esc(block.label)}</label>`
        : "";
  const field = open
    ? `<form class="elx-dc__form elx-dc__form--${block.look}" id="elx-dc-${esc(block.id)}" data-elx-form="discount" data-block="${esc(block.id)}" novalidate>${
        block.look === "inline" && block.label ? `<label class="elx-dc__inline-label" for="elx-dc-in-${esc(block.id)}">${esc(block.label)}</label>` : ""
      }<input class="elx-input" id="elx-dc-in-${esc(block.id)}" name="code" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="${esc(block.placeholder)}" value="${esc(state.discountValue ?? "")}"${
        state.discountError ? ` aria-invalid="true" aria-describedby="elx-dc-err-${esc(block.id)}"` : ""
      }${part("input")}><button type="submit" class="elx-btn elx-btn--secondary"${part("button")}${styleAttr(
        block.buttonColor && `background:${cssValue(block.buttonColor)};border-color:${cssValue(block.buttonColor)}`,
        block.buttonText && `color:${cssValue(block.buttonText)}`,
      )}${busy ? " disabled" : ""}>${busy ? '<span class="elx-spinner" aria-hidden="true"></span>' : ""}<span class="elx-btn__label">${esc(block.buttonLabel)}</span></button></form>${
        state.discountError ? `<p class="elx-error" id="elx-dc-err-${esc(block.id)}" role="alert">${esc(state.discountError)}</p>` : ""
      }`
    : "";
  return `${toggle}${field}${chips}`;
}

function note(block: NoteBlock, scope: Scope): string {
  const open = !block.collapsed || scope.ctx.state.noteOpen || Boolean(scope.cart.note);
  const label = block.collapsed
    ? `<button type="button" class="elx-toggle" data-elx-action="note-toggle" aria-expanded="${open}"${part("label")}>${icon("chat", 16)}<span>${esc(block.label)}</span>${icon("chevron-down", 16, open ? "elx-flip-v" : "")}</button>`
    : `<label class="elx-label" for="elx-note-${esc(block.id)}"${part("label")}>${esc(block.label)}</label>`;
  return `${label}${open ? `<textarea class="elx-input elx-note" id="elx-note-${esc(block.id)}" data-elx-note rows="3" placeholder="${esc(block.placeholder)}"${block.collapsed ? ` aria-label="${esc(block.label)}"` : ""}${part("input")}>${esc(scope.cart.note ?? "")}</textarea>` : ""}`;
}

function savings(block: SavingsBlock, scope: Scope): string {
  const amount = cartSavings(scope.cart, block.includeCompareAt);
  if (amount <= 0) return "";
  const money = `<span class="elx-savings__amount"${styleAttr(block.amountColor && `color:${cssValue(block.amountColor)}`)}>${scope.ctx.money(amount)}</span>`;
  const html = fill(block.text, { ...scope.vars, amount: "\u0000" }).replace("\u0000", money);
  return `<p class="elx-savings"${part("text")}${styleAttr(textCss(block.style))}>${html}</p>`;
}

function totals(block: TotalsBlock, scope: Scope): string {
  const { ctx, cart } = scope;
  const label = textCss(block.labelStyle);
  const value = textCss(block.valueStyle);
  const row = (name: string, left: string, right: string, extra = "") =>
    `<div class="elx-tot__row elx-tot__row--${name}${extra}"${part(name)}><span${styleAttr(label)}>${left}</span><span${styleAttr(value)}>${right}</span></div>`;
  const rows: string[] = [];
  const discountTotal = cart.total_discount || 0;
  if (block.showSubtotal) rows.push(row("subtotal", fill(block.subtotalLabel, scope.vars), ctx.money(cart.original_total_price ?? cart.items_subtotal_price)));
  if (block.showDiscounts && discountTotal > 0) {
    const titles = (cart.cart_level_discount_applications ?? []).map((item) => item.title).filter(Boolean);
    rows.push(row("discounts", fill(block.discountsLabel, scope.vars) + (titles.length ? ` <span class="elx-muted">(${titles.map(esc).join(", ")})</span>` : ""), `−${ctx.money(discountTotal)}`, " is-sale"));
  }
  if (block.shippingLabel || block.shippingText) {
    // Once the rewards "shipping" goal is reached, shippingDoneText (in the success colour).
    const rewardsBlock = [...scope.design.body, ...scope.design.footer].find((item): item is RewardsBlock => item.type === "rewards" && !item.hidden);
    const goal = rewardsBlock?.goals.find((item) => item.reward === "shipping");
    const done = Boolean(block.shippingDoneText && goal && rewardBasis(cart, rewardsBlock!.basis) >= toPresentment(goal.amount, ctx.rate));
    rows.push(row("shipping", fill(block.shippingLabel, scope.vars), done ? `<span class="elx-ok">${fill(block.shippingDoneText, scope.vars)}</span>` : fill(block.shippingText, scope.vars)));
  }
  if (block.showTotal) rows.push(row("total", fill(block.totalLabel, scope.vars), ctx.money(cart.total_price), " is-total"));
  const tax = block.taxNote ? `<p class="elx-tot__note"${part("note")}>${fill(block.taxNote, scope.vars)}</p>` : "";
  return `<div class="elx-tot">${rows.join("")}</div>${tax}`;
}

function checkout(block: CheckoutBlock, scope: Scope): string {
  const { ctx, cart } = scope;
  const total = ctx.money(cart.total_price);
  const label = block.totalPosition === "label" ? block.label : block.label.replace(/\s*[·•\-–—]?\s*\{total\}/g, "");
  const totalSpan = `<span data-elx-total="${cart.total_price}">${total}</span>`;
  const saved = cartSavings(cart, true);
  const chip = block.savingsChip && saved > 0 ? `<span class="elx-checkout__chip"${part("chip")}>${fill(block.savingsChip, { ...scope.vars, amount: ctx.money(saved) })}</span>` : "";
  const inner = `${block.icon && block.icon !== "none" ? icon(block.icon, 18) : ""}<span class="elx-btn__label">${fill(label, { ...scope.vars, total: "\u0000" }).replace("\u0000", totalSpan)}</span>${block.totalPosition === "right" ? `<span class="elx-checkout__total">${totalSpan}</span>` : ""}${chip}`;
  const links: string[] = [];
  if (block.continueLabel) links.push(`<button type="button" class="elx-link" data-elx-action="close"${part("continue")}>${esc(block.continueLabel)}</button>`);
  if (block.viewCartLabel) links.push(`<a class="elx-link" href="${esc(ctx.routes.cart)}" data-elx-action="view-cart"${part("view-cart")}>${esc(block.viewCartLabel)}</a>`);
  return `<button type="button" class="elx-checkout${block.totalPosition === "right" ? " is-split" : ""}" data-elx-action="checkout"${part("button")}${styleAttr(
    `min-height:${clamp(block.height, 40, 80, 52)}px`,
    block.background && `background:${cssValue(block.background)}`,
    block.color && `color:${cssValue(block.color)}`,
    block.radius !== undefined && `border-radius:${clamp(block.radius, 0, 60)}px`,
    textCss(block.style),
  )}>${inner}</button>${links.length ? `<div class="elx-links">${links.join("")}</div>` : ""}`;
}

function express(block: Block & { dividerText?: string }, scope: Scope): string {
  if (!scope.ctx.express) return "";
  const divider = block.dividerText ? `<div class="elx-or"${part("divider")}><span>${esc(block.dividerText)}</span></div>` : "";
  const buttons = scope.ctx.preview
    ? `<div class="elx-express elx-express--mock" aria-hidden="true"><span class="elx-xb elx-xb--shop">shop<b>Pay</b></span><span class="elx-xb elx-xb--pp">PayPal</span><span class="elx-xb elx-xb--gp">G Pay</span></div>`
    : `<div class="elx-express"><slot name="express"></slot></div>`;
  return `${divider}${buttons}`;
}

function payments(block: PaymentsBlock, scope: Scope): string {
  const icons = scope.ctx.paymentIcons ?? [];
  if (!icons.length) return "";
  return `<ul class="elx-pay${block.grayscale ? " is-gray" : ""}" role="list" style="justify-content:${block.align === "left" ? "flex-start" : block.align === "right" ? "flex-end" : "center"};--elx-pay:${clamp(block.size, 16, 60, 28)}px"${part("icons")}>${icons
    .map((svg) => `<li>${svg}</li>`)
    .join("")}</ul>`;
}

function trust(block: TrustBlock, scope: Scope): string {
  if (!block.items.length) return "";
  const color = block.iconColor ? `color:${cssValue(block.iconColor)}` : "";
  return `<ul class="elx-trust elx-trust--${block.layout}${block.dividers ? " has-dividers" : ""}" role="list">${block.items
    .map(
      (item) =>
        `<li class="elx-trust__item" data-elx-part="item">${item.icon && item.icon !== "none" ? `<span class="elx-trust__icon"${styleAttr(color)}>${icon(item.icon, 20)}</span>` : ""}<span class="elx-trust__text"><span class="elx-trust__title"${styleAttr(textCss(block.titleStyle))}>${fill(item.title, scope.vars)}</span>${
          item.text ? `<span class="elx-trust__sub"${styleAttr(textCss(block.textStyle))}>${fill(item.text, scope.vars)}</span>` : ""
        }</span></li>`,
    )
    .join("")}</ul>`;
}

function banner(block: BannerBlock, scope: Scope): string {
  const link = safeUrl(block.link);
  const picture = block.image?.url && block.imagePosition !== "none" ? img(block.image.url, 400, block.image.alt ?? "", "elx-banner__img", "image") : "";
  const cta = block.cta && link ? `<a class="elx-btn elx-btn--secondary elx-banner__cta" href="${esc(link)}"${part("button")}>${esc(block.cta)}</a>` : "";
  return `<div class="elx-banner elx-banner--${block.imagePosition}${picture ? "" : " no-img"}">${picture}<div class="elx-banner__text"><p class="elx-banner__title"${part("title")}${styleAttr(textCss(block.titleStyle))}>${fill(block.title, scope.vars)}</p>${
    block.text ? `<p class="elx-banner__sub"${part("text")}${styleAttr(textCss(block.textStyle))}>${fill(block.text, scope.vars)}</p>` : ""
  }${cta}</div></div>`;
}

function notice(block: NoticeBlock, scope: Scope): string {
  const link = safeUrl(block.link);
  const action = block.popover
    ? `<button type="button" class="elx-link" data-elx-action="popover" data-target="${esc(block.id)}" aria-haspopup="dialog"${part("link")}>${esc(block.linkLabel || "Info")}</button>`
    : block.linkLabel && link
      ? `<a class="elx-link" href="${esc(link)}"${part("link")}>${esc(block.linkLabel)}</a>`
      : "";
  return `<p class="elx-notice">${icon(block.icon, 16)}<span${part("text")}>${fill(block.text, scope.vars)}</span>${action}</p>`;
}

/** "mm:ss" or "h:mm:ss". */
export function clock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

export function countdownEnd(block: CountdownBlock, ctx: RenderContext): number | null {
  if (block.mode === "deadline") {
    const end = block.endsAt ? Date.parse(block.endsAt) : NaN;
    return Number.isFinite(end) ? end : null;
  }
  return ctx.state.reserveEnd ?? (ctx.state.now ?? Date.now()) + clamp(block.minutes, 1, 240, 10) * 60_000;
}

function countdown(block: CountdownBlock, scope: Scope): string {
  const end = countdownEnd(block, scope.ctx);
  if (end === null) return "";
  const left = end - (scope.ctx.state.now ?? Date.now());
  const ended = left <= 0;
  if (ended && !block.endedText) return "";
  const body = ended ? fill(block.endedText, scope.vars) : fill(block.text, { ...scope.vars, time: "\u0000" }).replace("\u0000", `<span class="elx-time" data-elx-time="${end}">${clock(left)}</span>`);
  return `<p class="elx-countdown" data-elx-ended="${esc(block.endedText ? fill(block.endedText, scope.vars) : "")}"${part("text")}${styleAttr(textCss(block.style))}>${icon(block.icon, 16)}<span>${body}</span></p>`;
}

function button(block: ButtonBlock, scope: Scope): string {
  const style = styleAttr(block.background && `background:${cssValue(block.background)};border-color:${cssValue(block.background)}`, block.color && `color:${cssValue(block.color)}`, textCss(block.style));
  const cls = `elx-btn elx-btn--${block.variant === "filled" ? "primary" : block.variant === "outline" ? "secondary" : "text"} elx-btn--block`;
  const label = esc(block.label);
  if (block.action === "link") {
    const link = safeUrl(block.link) ?? "#";
    return `<a class="${cls}" href="${esc(link)}"${part("button")}${style}>${label}</a>`;
  }
  if (block.action === "cart") return `<a class="${cls}" href="${esc(scope.ctx.routes.cart)}" data-elx-action="view-cart"${part("button")}${style}>${label}</a>`;
  return `<button type="button" class="${cls}" data-elx-action="${block.action === "checkout" ? "checkout" : "close"}"${part("button")}${style}>${label}</button>`;
}

function blockHtml(block: Block, scope: Scope): string {
  switch (block.type) {
    case "announcement":
      return announcement(block, scope);
    case "rewards":
      return rewards(block, scope);
    case "gift":
      return gift(block, scope);
    case "items":
      return items(block, scope);
    case "upsell":
      return upsell(block, scope);
    case "addon":
      return addon(block, scope);
    case "discount":
      return discount(block, scope);
    case "note":
      return note(block, scope);
    case "savings":
      return savings(block, scope);
    case "totals":
      return totals(block, scope);
    case "checkout":
      return checkout(block, scope);
    case "express":
      return express(block, scope);
    case "payments":
      return payments(block, scope);
    case "trust":
      return trust(block, scope);
    case "banner":
      return banner(block, scope);
    case "notice":
      return notice(block, scope);
    case "countdown":
      return countdown(block, scope);
    case "text": {
      const tag = block.variant === "heading" ? "h3" : "p";
      return `<${tag} class="elx-text elx-text--${block.variant}"${part("text")}${styleAttr(textCss(block.style))}>${fill(block.text, scope.vars).replace(/\n/g, "<br>")}</${tag}>`;
    }
    case "image": {
      if (!block.image?.url) return scope.ctx.preview ? `<div class="elx-img--empty elx-image" style="aspect-ratio:${clamp(block.ratio ?? 2, 0.3, 4, 2)}"></div>` : "";
      const picture = `<span class="elx-image" style="aspect-ratio:${clamp(block.ratio ?? 2, 0.3, 4, 2)}">${img(block.image.url, 800, block.image.alt ?? "", "elx-image__img", "image")}</span>`;
      const link = safeUrl(block.link);
      return link ? `<a href="${esc(link)}">${picture}</a>` : picture;
    }
    case "button":
      return button(block, scope);
    case "spacer":
      return `<div class="elx-spacer" style="height:${clamp(block.height, 0, 400, 16)}px" aria-hidden="true"></div>`;
    case "divider":
      return `<hr class="elx-divider"${styleAttr(`border-top-width:${clamp(block.thickness, 1, 12, 1)}px`, block.color && `border-color:${cssValue(block.color)}`)}>`;
    case "canvas":
      return renderCanvas(block, {
        design: scope.design,
        cart: scope.cart,
        rate: scope.ctx.rate,
        money: scope.ctx.money,
        fill: (value) => String(value ?? "").replace(/\{(\w+)\}/g, (match, key: string) => (scope.vars[key] !== undefined ? String(scope.vars[key]) : match)),
        icon: (name) => icon(name, 20),
        paymentIcons: scope.ctx.paymentIcons,
        appliedCodes: (scope.cart.discount_codes ?? []).filter((code) => code.applicable).map((code) => code.code),
        now: scope.ctx.state.now,
      });
    default:
      return "";
  }
}

function blocks(list: Block[], scope: Scope): string {
  return list
    .filter((block) => shown(block, scope) || scope.ctx.reveal === block.id)
    .map((block) => {
      try {
        const extra = block.type === "canvas" && block.background ? `background:${cssValue(block.background)}` : "";
        return wrap(block, scope, blockHtml(block, scope), extra);
      } catch (error) {
        // One broken block must never take the cart down.
        console.error("[ELX cart]", block.type, error);
        return "";
      }
    })
    .join("");
}

function header(design: CartDesign, cart: Cart, ctx: RenderContext, vars: Vars): string {
  const h = design.header;
  const count =
    h.count === "none" || !cart.item_count
      ? ""
      : h.count === "brackets"
        ? `<span class="elx-count elx-count--brackets"${part("count")}>(${cart.item_count})</span>`
        : h.count === "pill"
          ? `<span class="elx-count elx-count--pill"${part("count")}>${cart.item_count}</span>`
          : `<span class="elx-count elx-count--text"${part("count")}>${fill(h.countText || "{count}", vars)}</span>`;
  const closeInner = h.close === "text" ? `<span>${esc(h.closeText || ctx.ui("close"))}</span>` : icon("close", 20);
  return `<header class="elx-header elx-header--${h.align}${h.divider ? " has-divider" : ""}" data-elx-block="header" data-elx-zone="header"${styleAttr(boxCss(h.box))}><div class="elx-header__titles"><h2 class="elx-header__title" id="elx-title"${part("title")}${styleAttr(textCss(h.titleStyle))}>${fill(h.title, vars)} ${count}</h2>${
    h.subtitle ? `<p class="elx-header__sub"${part("subtitle")}${styleAttr(textCss(h.subtitleStyle))}>${fill(h.subtitle, vars)}</p>` : ""
  }</div><button type="button" class="elx-close elx-close--${h.close}" data-elx-action="close" aria-label="${esc(ctx.ui("close"))}"${part("close")}>${closeInner}</button></header>`;
}

function popover(design: CartDesign, ctx: RenderContext): string {
  const id = ctx.state.popover;
  if (!id) return "";
  const block = [...design.body, ...design.footer, ...design.empty].find((item): item is NoticeBlock => item.id === id && item.type === "notice");
  if (!block?.popover) return "";
  return `<div class="elx-pop" role="dialog" aria-modal="true" aria-label="${esc(block.linkLabel || block.text)}"><div class="elx-pop__card"><button type="button" class="elx-close elx-pop__close" data-elx-action="popover-close" aria-label="${esc(ctx.ui("close"))}">${icon("close", 18)}</button><p>${text(block.popover).replace(/\n/g, "<br>")}</p></div></div>`;
}

/** Header + body + footer (what behavior.ts re-renders on each cart change). */
export function renderPanel(source: CartDesign, cart: Cart, ctx: RenderContext): string {
  const design = forDevice(source, ctx.device);
  const vars = globalVars(design, cart, ctx);
  const isEmpty = !cart.item_count;
  const scope = (zone: Zone): Scope => ({ design, cart, ctx, vars, zone });
  const body = isEmpty ? blocks(design.empty, scope("empty")) : blocks(design.body, scope("body"));
  const footer = isEmpty ? "" : blocks(design.footer, scope("footer"));
  return `${header(design, cart, ctx, vars)}<div class="elx-body${isEmpty ? " is-empty" : ""}" data-elx-zone="${isEmpty ? "empty" : "body"}">${body}</div>${
    footer ? `<div class="elx-footer" data-elx-zone="footer"${styleAttr(boxCss(design.footerBox))}>${footer}</div>` : ""
  }${popover(design, ctx)}`;
}

/** The whole drawer: overlay, dialog and a live region. */
export function renderDrawer(design: CartDesign, cart: Cart, ctx: RenderContext): string {
  const b = design.behavior;
  return `<div class="elx" data-device="${ctx.device}" data-side="${b.side === "left" ? "left" : "right"}" data-mobile="${b.mobile}" data-anim="${b.animation}" data-density="${forDevice(design, ctx.device).tokens.density}"><div class="elx-overlay" data-elx-action="overlay"></div><div class="elx-drawer" role="dialog" aria-modal="true" aria-labelledby="elx-title" tabindex="-1"><div class="elx-panel">${renderPanel(
    design,
    cart,
    ctx,
  )}</div></div><div class="elx-added-slot" data-elx-added></div><div class="elx-sr" aria-live="polite" aria-atomic="true" data-elx-live></div></div>`;
}

/**
 * "Added to cart" pop-up (behavior.addMode "popup", desktop): the added
 * lines and two buttons, Checkout and View cart.
 */
export function renderAdded(design: CartDesign, cart: Cart, ctx: RenderContext, variantIds: number[]): string {
  const lines = cart.items.filter((line) => variantIds.includes(line.variant_id)).slice(0, 3);
  const rows = lines
    .map(
      (line) =>
        `<li class="elx-added__line">${img(line.image, 160, line.product_title, "elx-added__img")}<div class="elx-added__info"><p class="elx-line__title">${esc(line.product_title)}</p>${
          line.variant_title ? `<p class="elx-line__variant">${esc(line.variant_title)}</p>` : ""
        }</div><span class="elx-price">${ctx.money(line.final_line_price)}</span></li>`,
    )
    .join("");
  const checkoutBlock = design.footer.find((block): block is CheckoutBlock => block.type === "checkout");
  const buttonStyle = styleAttr(
    checkoutBlock?.background && `background:${cssValue(checkoutBlock.background)};border-color:${cssValue(checkoutBlock.background)}`,
    checkoutBlock?.color && `color:${cssValue(checkoutBlock.color)}`,
  );
  return `<div class="elx-added" role="dialog" aria-modal="true" aria-labelledby="elx-added-title" tabindex="-1"><div class="elx-added__head"><p class="elx-added__title" id="elx-added-title">${icon("check", 18)}${esc(ctx.ui("addedToCart"))}</p><button type="button" class="elx-close" data-elx-action="close" aria-label="${esc(ctx.ui("close"))}">${icon("close", 20)}</button></div><ul class="elx-added__lines" role="list">${rows}</ul><div class="elx-added__actions"><button type="button" class="elx-btn elx-btn--primary elx-btn--block" data-elx-action="checkout"${buttonStyle}>${esc(ctx.ui("checkout"))} · <span data-elx-total="${cart.total_price}">${ctx.money(cart.total_price)}</span></button><button type="button" class="elx-btn elx-btn--secondary elx-btn--block" data-elx-action="open-drawer">${esc(ctx.ui("viewCart"))} (${cart.item_count})</button><button type="button" class="elx-link" data-elx-action="close">${esc(ctx.ui("keepShopping"))}</button></div></div>`;
}
