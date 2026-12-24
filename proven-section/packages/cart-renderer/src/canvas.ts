/**
 * Renders a canvas block (free-form layers) to HTML, the same in the admin
 * preview, the canvas editor and the storefront.
 *
 * Scaling: `.elx-cv` is an inline-size container; `--u` is one reference
 * pixel (100cqw / CANVAS_WIDTH), and every position, size, font size and
 * radius is a multiple of it. The canvas keeps its aspect ratio, so it
 * scales with the drawer width with no script and no layout shift.
 *
 * Interactivity (buttons, discount chips, product cards, countdowns) is wired
 * by `attachCanvas(root, actions)`; layers carry `data-elx-layer` for the
 * editor's selection and the CSS studio.
 */
import type { CanvasBlock, Cart, CartDesign, IconName, RewardsBlock, TextStyle } from "../../cart-core/src/types";
import {
  CANVAS_WIDTH,
  type CanvasElement,
  type CountdownElement,
  type LayerBox,
  type LayerEffects,
  type ProgressElement,
} from "../../cart-core/src/canvas";
import { numericId } from "../../cart-core/src/compile";

export interface CanvasRenderContext {
  /** The whole drawer: rewards goals for progress bars and {remaining}/{goal}. */
  design?: CartDesign;
  cart?: Cart | null;
  /** Shop → presentment currency (`Shopify.currency.rate`). */
  rate?: number;
  /** Rewards thresholds, presentment minor units, lowest first (else the design's own, converted). */
  goals?: number[];
  /** Cart value the goals measure (else the cart's subtotal or total). */
  basis?: (kind: "subtotal" | "total") => number;
  /** Presentment minor units → formatted money. */
  money?: (minor: number) => string;
  /** Replaces tokens in a text (the drawer's own token logic); else the built-in one. */
  fill?: (text: string) => string;
  /** SVG markup of an icon. */
  icon?: (name: IconName) => string;
  /** SVG markup of the store's payment types (payments "auto"). */
  paymentIcons?: string[];
  /** SVG markup of a named payment type (payments "custom"). */
  paymentIcon?: (type: string) => string;
  /** Codes already on the cart (discount chips show their applied label). */
  appliedCodes?: string[];
  /** Editor: hidden layers stay (dimmed), links don't navigate. */
  editor?: boolean;
  /** Clock for countdowns (ms). */
  now?: number;
}

// ---------------------------------------------------------------------------
// Small helpers (every value that reaches markup goes through these)
// ---------------------------------------------------------------------------

const esc = (value: unknown) =>
  String(value ?? "").replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

const num = (value: unknown, fallback = 0) => {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? Math.round(parsed * 100) / 100 : fallback;
};
const clamp = (value: unknown, min: number, max: number, fallback = min) =>
  Math.min(max, Math.max(min, num(value, fallback)));

/** A reference-pixel length. */
const u = (value: number) => (value ? `calc(${num(value)} * var(--u))` : "0");

/** A CSS color, or "" when it isn't one (no injection through colors). */
function color(value: string | undefined | null): string {
  const text = String(value ?? "").trim();
  if (!text) return "";
  if (/^#[0-9a-f]{3,8}$/i.test(text)) return text;
  if (/^(rgb|rgba|hsl|hsla)\(\s*[-\d.%,\s/]+\)$/i.test(text)) return text;
  if (/^(transparent|currentcolor|white|black)$/i.test(text)) return text;
  if (/^var\(--elx-[a-z-]+\)$/.test(text)) return text;
  return "";
}

const FONTS: Record<string, string> = {
  theme: "inherit",
  sans: `-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif`,
  serif: `Georgia, "Times New Roman", serif`,
  rounded: `ui-rounded, "SF Pro Rounded", "Nunito", -apple-system, sans-serif`,
  mono: `ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`,
  display: `var(--elx-font-display, inherit)`,
};

function textCss(style: TextStyle | undefined, defaults: TextStyle = {}): string {
  const s = { ...defaults, ...style };
  const parts: string[] = [];
  if (s.size) parts.push(`font-size:${u(clamp(s.size, 6, 200))}`);
  if (s.weight) parts.push(`font-weight:${clamp(s.weight, 100, 900)}`);
  const c = color(s.color);
  if (c) parts.push(`color:${c}`);
  if (s.transform === "uppercase") parts.push("text-transform:uppercase");
  if (s.letterSpacing) parts.push(`letter-spacing:${u(clamp(s.letterSpacing, -10, 40))}`);
  if (s.italic) parts.push("font-style:italic");
  if (s.underline) parts.push("text-decoration:underline");
  if (s.font && FONTS[s.font]) parts.push(`font-family:${FONTS[s.font]}`);
  if (s.align && ["left", "center", "right"].includes(s.align)) parts.push(`text-align:${s.align}`);
  if (s.lineHeight) parts.push(`line-height:${clamp(s.lineHeight, 0.6, 4)}`);
  return parts.join(";");
}

const SHADOWS = {
  soft: "drop-shadow(0 calc(2 * var(--u)) calc(6 * var(--u)) rgba(0,0,0,.12))",
  medium: "drop-shadow(0 calc(6 * var(--u)) calc(16 * var(--u)) rgba(0,0,0,.18))",
  strong: "drop-shadow(0 calc(12 * var(--u)) calc(32 * var(--u)) rgba(0,0,0,.28))",
} as const;
const BLENDS = new Set(["multiply", "screen", "overlay", "darken", "lighten"]);

function effectsCss(effects: LayerEffects | undefined): string {
  if (!effects) return "";
  const parts: string[] = [];
  if (effects.opacity !== undefined && effects.opacity < 1) parts.push(`opacity:${clamp(effects.opacity, 0, 1)}`);
  const transforms = [
    effects.rotate ? `rotate(${clamp(effects.rotate, -360, 360)}deg)` : "",
    effects.flipX ? "scaleX(-1)" : "",
  ].filter(Boolean);
  if (transforms.length) parts.push(`transform:${transforms.join(" ")}`);
  const shadow =
    effects.shadow === "custom"
      ? `drop-shadow(${u(clamp(effects.shadowX, -100, 100))} ${u(clamp(effects.shadowY, -100, 100))} ${u(clamp(effects.shadowBlur, 0, 100))} ${color(effects.shadowColor) || "rgba(0,0,0,.25)"})`
      : effects.shadow
        ? (SHADOWS[effects.shadow] ?? "")
        : "";
  const filters = [shadow, effects.blur ? `blur(${u(clamp(effects.blur, 0, 40))})` : ""].filter(Boolean);
  if (filters.length) parts.push(`filter:${filters.join(" ")}`);
  if (effects.backdropBlur) {
    const blur = `blur(${u(clamp(effects.backdropBlur, 0, 40))})`;
    parts.push(`backdrop-filter:${blur}`, `-webkit-backdrop-filter:${blur}`);
  }
  if (effects.blend && BLENDS.has(effects.blend)) parts.push(`mix-blend-mode:${effects.blend}`);
  return parts.join(";");
}

const FLEX = { start: "flex-start", center: "center", end: "flex-end" } as const;
const TEXT_ALIGN = { start: "left", center: "center", end: "right" } as const;

function boxCss(box: LayerBox | undefined, radiusFallback?: number): string {
  const parts: string[] = [];
  const bg = color(box?.background);
  if (bg) parts.push(`background:${bg}`);
  const radius = box?.radius ?? radiusFallback;
  if (radius) parts.push(`border-radius:${u(clamp(radius, 0, 999))}`);
  if (box?.borderWidth) parts.push(`border:${u(clamp(box.borderWidth, 0, 40))} solid ${color(box.borderColor) || "var(--elx-border, #e3e3e3)"}`);
  if (box?.padding?.some(Boolean)) parts.push(`padding:${box.padding.map((side) => u(clamp(side, 0, 400))).join(" ")}`);
  if (box?.alignY && FLEX[box.alignY]) parts.push(`align-items:${FLEX[box.alignY]}`);
  if (box?.alignX && FLEX[box.alignX]) parts.push(`justify-content:${FLEX[box.alignX]}`, `text-align:${TEXT_ALIGN[box.alignX]}`);
  return parts.join(";");
}

const join = (...parts: string[]) => parts.filter(Boolean).join(";");

// ---------------------------------------------------------------------------
// Money and tokens
// ---------------------------------------------------------------------------

const defaultMoney = (minor: number) => (minor / 100).toFixed(2);

interface Values {
  money: (minor: number) => string;
  rate: number;
  cart: Cart | null;
  /** Basis amount of the rewards block (presentment minor units). */
  basis: (kind?: "subtotal" | "total") => number;
  /** Next rewards goal not reached yet (presentment minor units), or null. */
  nextGoal: number | null;
  /** The next goal, or the highest one once all are reached (for {goal}); null without goals. */
  shownGoal: number | null;
  allReached: boolean;
}

export function rewardsOf(design: CartDesign | undefined): RewardsBlock | undefined {
  if (!design) return undefined;
  // A shown rewards block first; a hidden one still feeds {goal} / {remaining}
  // (the "Start on canvas" template hides it and shows the goal on the canvas).
  const all = [...design.body, ...design.footer, ...(design.empty ?? [])].filter((block): block is RewardsBlock => block.type === "rewards");
  return all.find((block) => !block.hidden) ?? all[0];
}

function valuesOf(ctx: CanvasRenderContext): Values {
  const rate = ctx.rate && ctx.rate > 0 ? ctx.rate : 1;
  const cart = ctx.cart ?? null;
  const basis = (kind: "subtotal" | "total" = "subtotal") =>
    ctx.basis ? ctx.basis(kind) : cart ? (kind === "total" ? cart.total_price : cart.items_subtotal_price) : 0;
  const rewards = rewardsOf(ctx.design);
  const goals = ctx.goals ?? (rewards?.goals ?? []).map((goal) => Math.round(goal.amount * rate)).sort((a, b) => a - b);
  const current = basis(rewards?.basis);
  const next = goals.find((goal) => goal > current) ?? null;
  return {
    money: ctx.money ?? defaultMoney,
    rate,
    cart,
    basis,
    nextGoal: next,
    shownGoal: next ?? (goals.length ? goals[goals.length - 1] : null),
    allReached: goals.length > 0 && next === null,
  };
}

/** {count} {subtotal} {total} {savings} {remaining} {goal} {amount}; `extra` values win. */
function fillTokens(text: string, ctx: CanvasRenderContext, values: Values, extra: Record<string, string> = {}): string {
  let out = String(text ?? "").replace(/\{(\w+)\}/g, (match, key: string) => extra[key] ?? match);
  if (ctx.fill) return ctx.fill(out);
  const cart = values.cart;
  const savings = cart
    ? Math.max(0, cart.original_total_price - cart.total_price) +
      cart.items.reduce(
        (sum, line) =>
          sum + (line.compare_at_price && line.compare_at_price > line.final_price ? (line.compare_at_price - line.final_price) * line.quantity : 0),
        0,
      )
    : 0;
  const remaining = values.nextGoal === null ? 0 : Math.max(0, values.nextGoal - values.basis(rewardsOf(ctx.design)?.basis));
  const all: Record<string, string> = {
    count: String(cart?.item_count ?? 0),
    subtotal: values.money(cart?.items_subtotal_price ?? 0),
    total: values.money(cart?.total_price ?? 0),
    savings: values.money(savings),
    remaining: values.money(remaining),
    goal: values.money(values.shownGoal ?? 0),
    amount: values.money(savings),
  };
  out = out.replace(/\{(count|subtotal|total|savings|remaining|goal|amount)\}/g, (match, key: string) => all[key] ?? match);
  return out;
}

/** Escaped text with line breaks and **bold**. */
function richText(text: string): string {
  return esc(text)
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\r?\n/g, "<br>");
}

// ---------------------------------------------------------------------------
// Elements
// ---------------------------------------------------------------------------

function iconHtml(ctx: CanvasRenderContext, name: IconName | undefined): string {
  if (!name || name === "none") return "";
  const svg = ctx.icon?.(name);
  return svg || `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="5" fill="currentColor"/></svg>`;
}

/** Generic card marks for the editor and for custom lists without store SVGs. */
function genericPayment(type: string): string {
  const label = esc(type.replace(/[_-]+/g, " ").slice(0, 10).toUpperCase());
  return `<svg viewBox="0 0 38 24" role="img" aria-label="${label}"><rect x=".5" y=".5" width="37" height="23" rx="3" fill="#fff" stroke="#d9d9d9"/><text x="19" y="15.5" font-size="7" font-family="Arial, sans-serif" font-weight="700" text-anchor="middle" fill="#303030">${label}</text></svg>`;
}

const SAMPLE_PAYMENTS = ["visa", "master", "american_express", "paypal", "apple_pay", "shopify_pay"];

function actionAttrs(element: CanvasElement, ctx: CanvasRenderContext): { tag: string; attrs: string } {
  const action = element.action ?? (element.type === "button" ? "link" : "none");
  if (action === "none") return { tag: "", attrs: "" };
  if (action === "link") {
    const href = safeUrl(element.link);
    if (!href) return { tag: "", attrs: "" };
    return {
      tag: "a",
      attrs: ` href="${esc(href)}"${element.newTab && !ctx.editor ? ` target="_blank" rel="noopener"` : ""}`,
    };
  }
  return { tag: "button", attrs: ` type="button" data-elx-action="${action}"` };
}

/** Relative paths, http(s), mailto and tel only. */
function safeUrl(url: string | undefined): string {
  const value = String(url ?? "").trim();
  if (!value) return "";
  if (/^(https?:|mailto:|tel:)/i.test(value) || /^[/#?]/.test(value)) return value;
  return "";
}

function progressHtml(element: ProgressElement, ctx: CanvasRenderContext, values: Values): string {
  const own = element.source === "amount" || (values.nextGoal === null && !values.allReached);
  const goal = own ? Math.round(num(element.amount, 5000) * values.rate) : (values.shownGoal ?? 0);
  const basis = values.basis(element.basis ?? rewardsOf(ctx.design)?.basis);
  const reached = own ? basis >= goal : values.allReached;
  const pct = reached ? 100 : goal > 0 ? Math.min(100, Math.round((basis / goal) * 1000) / 10) : 0;
  const remaining = Math.max(0, goal - basis);
  const label = reached ? (element.doneLabel ?? element.label ?? "") : (element.label ?? "");
  const text = label
    ? `<span class="elx-cv__plabel" style="${esc(textCss(element.style))}">${richText(
        fillTokens(label, ctx, values, { remaining: values.money(remaining), goal: values.money(goal) }),
      )}</span>`
    : "";
  const track = color(element.trackColor) || "var(--elx-border, #e3e3e3)";
  const bar = color(element.barColor) || "var(--elx-accent, #1a1a1a)";
  const radius = u(clamp(element.radius ?? 999, 0, 999));
  return `<div class="elx-cv__progress${reached ? " is-done" : ""}">${text}<span class="elx-cv__track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}" style="${esc(
    `height:${u(clamp(element.barHeight ?? 8, 1, 80))};background:${track};border-radius:${radius}`,
  )}"><span class="elx-cv__fill" style="${esc(`width:${pct}%;background:${bar};border-radius:${radius}`)}"></span></span></div>`;
}

function countdownEnd(element: CountdownElement): string {
  return element.mode === "deadline" && element.endsAt && !Number.isNaN(Date.parse(element.endsAt))
    ? ` data-elx-ends="${esc(new Date(element.endsAt).toISOString())}"`
    : ` data-elx-minutes="${clamp(element.minutes, 1, 1440, 10)}"`;
}

function countdownHtml(element: CountdownElement, ctx: CanvasRenderContext, values: Values): string {
  const now = ctx.now ?? Date.now();
  const left =
    element.mode === "deadline" && element.endsAt
      ? Math.max(0, Date.parse(element.endsAt) - now)
      : clamp(element.minutes, 1, 1440, 10) * 60_000;
  const time = formatTime(left);
  const ended = element.mode === "deadline" && left <= 0;
  const boxes = element.look === "boxes";
  const slot = boxes
    ? `<span class="elx-cv__cdboxes" data-elx-time>${time
        .split(":")
        .map(
          (part) =>
            `<span class="elx-cv__cdbox" style="${esc(join(`background:${color(element.boxColor) || "var(--elx-accent, #1a1a1a)"}`, `color:${color(element.boxText) || "var(--elx-accent-text, #fff)"}`))}">${esc(part)}</span>`,
        )
        .join(`<span class="elx-cv__cdsep">:</span>`)}</span>`
    : `<span data-elx-time>${esc(time)}</span>`;
  const body = ended
    ? richText(fillTokens(element.endedText, ctx, values))
    : element.text
        .split("{time}")
        .map((part) => richText(fillTokens(part, ctx, values)))
        .join(slot);
  return `<div class="elx-cv__countdown" role="timer" data-elx-countdown="${esc(element.id)}"${countdownEnd(element)} data-elx-look="${boxes ? "boxes" : "text"}" data-elx-ended="${esc(element.endedText)}" style="${esc(textCss(element.style))}">${body}</div>`;
}

/** h:mm:ss or mm:ss. */
export function formatTime(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

function renderElement(element: CanvasElement, ctx: CanvasRenderContext, values: Values): string {
  switch (element.type) {
    case "text": {
      const tag = element.heading ? "h3" : "p";
      return `<${tag} class="elx-cv__text${element.heading ? " elx-cv__text--h" : ""}" style="${esc(
        textCss(element.style, element.heading ? { weight: 700 } : {}),
      )}">${richText(fillTokens(element.text, ctx, values))}</${tag}>`;
    }
    case "image": {
      const url = element.image?.url;
      const style = join(
        `object-fit:${element.fit === "contain" ? "contain" : "cover"}`,
        element.radius ? `border-radius:${u(clamp(element.radius, 0, 999))}` : "",
      );
      return url && /^(https?:|\/)/.test(url)
        ? `<img class="elx-cv__img" src="${esc(url)}" alt="${esc(element.image?.alt ?? "")}" loading="lazy" width="${num(element.frame.w)}" height="${num(element.frame.h)}" style="${esc(style)}">`
        : `<span class="elx-cv__img elx-cv__img--empty" style="${esc(style)}"></span>`;
    }
    case "shape": {
      const gradient = element.gradient
        ? `linear-gradient(${clamp(element.gradient.angle, -360, 360, 135)}deg, ${color(element.gradient.from) || "#000"}, ${color(element.gradient.to) || "#fff"})`
        : "";
      const style = join(
        gradient ? `background:${gradient}` : color(element.fill) ? `background:${color(element.fill)}` : "",
        element.ellipse ? "border-radius:50%" : element.radius ? `border-radius:${u(clamp(element.radius, 0, 999))}` : "",
        element.borderWidth
          ? `border:${u(clamp(element.borderWidth, 0, 40))} ${["dashed", "dotted"].includes(element.borderStyle ?? "") ? element.borderStyle : "solid"} ${color(element.borderColor) || "var(--elx-border, #e3e3e3)"}`
          : "",
        element.clip ? "overflow:hidden" : "",
      );
      return `<div class="elx-cv__shape" style="${esc(style)}">${placed(element.children ?? [], ctx, values)}${listLines(element)}</div>`;
    }
    case "button": {
      const filled = element.variant === "filled";
      const bg = color(element.background) || "var(--elx-accent, #1a1a1a)";
      const fg = color(element.color) || (filled ? "var(--elx-accent-text, #fff)" : "var(--elx-accent, #1a1a1a)");
      const style = join(
        filled ? `background:${bg}` : "background:transparent",
        `color:${fg}`,
        element.variant === "outline" ? `border:${u(1.5)} solid ${bg}` : "",
        element.variant === "text" ? "text-decoration:underline" : "",
        `border-radius:${element.radius === undefined ? "var(--elx-button-radius, calc(8 * var(--u)))" : u(clamp(element.radius, 0, 999))}`,
        textCss(element.style, { size: 15, weight: 600 }),
      );
      const { tag, attrs } = actionAttrs(element, ctx);
      const inner = `${iconHtml(ctx, element.icon)}<span>${esc(fillTokens(element.label, ctx, values))}</span>`;
      return tag === "a"
        ? `<a class="elx-cv__btn"${attrs} style="${esc(style)}">${inner}</a>`
        : `<button class="elx-cv__btn"${attrs || ` type="button"`} style="${esc(style)}">${inner}</button>`;
    }
    case "icon":
      return `<span class="elx-cv__icon" style="${esc(color(element.color) ? `color:${color(element.color)}` : "")}">${iconHtml(ctx, element.icon)}</span>`;
    case "badge":
      return `<span class="elx-cv__badge" style="${esc(
        join(
          `background:${color(element.background) || "var(--elx-accent, #1a1a1a)"}`,
          `color:${color(element.color) || "var(--elx-accent-text, #fff)"}`,
          `border-radius:${u(clamp(element.radius ?? 999, 0, 999))}`,
          textCss(element.style, { size: 12, weight: 600 }),
        ),
      )}">${esc(fillTokens(element.text, ctx, values))}</span>`;
    case "divider": {
      const line = `${u(clamp(element.thickness, 1, 40, 1))} ${element.dashed ? "dashed" : "solid"} ${color(element.color) || "var(--elx-border, #e3e3e3)"}`;
      return `<span class="elx-cv__divider${element.vertical ? " is-vertical" : ""}" role="separator" style="${esc(
        element.vertical ? `border-left:${line}` : `border-top:${line}`,
      )}"></span>`;
    }
    case "progress":
      return progressHtml(element, ctx, values);
    case "countdown":
      return countdownHtml(element, ctx, values);
    case "payments": {
      const icons =
        element.source === "custom"
          ? element.custom.map((type) => ctx.paymentIcon?.(type) || genericPayment(type))
          : ctx.paymentIcons?.length
            ? ctx.paymentIcons
            : ctx.editor
              ? SAMPLE_PAYMENTS.map(genericPayment)
              : [];
      const justify = { left: "flex-start", center: "center", right: "flex-end" }[element.align] ?? "center";
      return `<div class="elx-cv__payments${element.grayscale ? " is-gray" : ""}" style="${esc(
        `justify-content:${justify};--elx-pay-h:${u(clamp(element.size, 10, 80, 24))}`,
      )}">${icons.map((svg) => `<span class="elx-cv__pay">${svg}</span>`).join("")}</div>`;
    }
    case "discount": {
      const code = element.code.trim();
      const applied = Boolean(code && ctx.appliedCodes?.some((candidate) => candidate.toLowerCase() === code.toLowerCase()));
      const label = applied ? element.appliedLabel || element.label : element.label;
      const style = join(
        `background:${color(element.background) || "var(--elx-surface, #f7f7f7)"}`,
        `color:${color(element.color) || "var(--elx-text, #303030)"}`,
        `border:${u(1.5)} ${element.dashed === false ? "solid" : "dashed"} currentColor`,
        `border-radius:${u(clamp(element.radius ?? 8, 0, 999))}`,
        textCss(element.style, { size: 13, weight: 600 }),
      );
      return `<button type="button" class="elx-cv__chip${applied ? " is-applied" : ""}" data-elx-action="apply-code" data-elx-code="${esc(code)}"${applied ? ` aria-pressed="true"` : ""} style="${esc(style)}">${iconHtml(ctx, applied ? "check" : element.icon)}<span>${esc(fillTokens(label, ctx, values, { code }))}</span></button>`;
    }
    case "product": {
      const product = element.product;
      const title = product?.title ?? "Pick a product";
      const price = product?.price !== undefined ? values.money(Math.round(product.price * values.rate)) : "";
      const image =
        element.showImage !== false
          ? product?.image
            ? `<img class="elx-cv__pimg" src="${esc(product.image)}" alt="" loading="lazy" width="80" height="80">`
            : `<span class="elx-cv__pimg elx-cv__img--empty"></span>`
          : "";
      const button = `<button type="button" class="elx-cv__padd" data-elx-action="add"${product ? ` data-elx-handle="${esc(product.handle)}" data-elx-variant="${numericId(product.variantId) ?? ""}"` : " disabled"} style="${esc(
        join(
          `background:${color(element.buttonColor) || "var(--elx-accent, #1a1a1a)"}`,
          `color:${color(element.buttonText) || "var(--elx-accent-text, #fff)"}`,
        ),
      )}">${esc(fillTokens(element.buttonLabel, ctx, values))}</button>`;
      return `<div class="elx-cv__product elx-cv__product--${element.layout === "stack" ? "stack" : "row"}" style="${esc(
        join(
          color(element.background) ? `background:${color(element.background)}` : "",
          `border-radius:${u(clamp(element.radius ?? 12, 0, 999))}`,
        ),
      )}">${image}<span class="elx-cv__pinfo"><span class="elx-cv__ptitle" style="${esc(textCss(element.titleStyle, { size: 14, weight: 600 }))}">${esc(title)}</span>${
        element.showPrice !== false && price ? `<span class="elx-cv__pprice">${esc(price)}</span>` : ""
      }</span>${button}</div>`;
    }
  }
  return "";
}

/** Lines between the items of a smart list that asks for them. */
function listLines(shape: CanvasElement): string {
  if (shape.type !== "shape" || !shape.list?.divider) return "";
  const line = color(shape.list.divider);
  const items = shape.children ?? [];
  if (!line || items.length < 2) return "";
  const column = shape.list.direction !== "row";
  return items
    .slice(0, -1)
    .map((item, index) => {
      const a = item.frame;
      const b = items[index + 1].frame;
      const style = column
        ? `left:${u(a.x)};top:${u((a.y + a.h + b.y) / 2 - 0.5)};width:${u(a.w)};height:1px`
        : `top:${u(a.y)};left:${u((a.x + a.w + b.x) / 2 - 0.5)};height:${u(a.h)};width:1px`;
      return `<span class="elx-cv__line" style="${esc(`${style};background:${line}`)}"></span>`;
    })
    .join("");
}

function placed(children: CanvasElement[], ctx: CanvasRenderContext, values: Values): string {
  return children
    .map((child) => {
      if (child.hidden && !ctx.editor) return "";
      const frame = child.frame ?? { x: 0, y: 0, w: CANVAS_WIDTH, h: 40 };
      const position = `left:${u(frame.x)};top:${u(frame.y)};width:${u(Math.max(1, frame.w))};height:${u(Math.max(1, frame.h))}`;
      const fitY = child.box?.alignY ? " is-fit-y" : "";
      const fitX = child.box?.alignX && child.type !== "text" ? " is-fit-x" : "";
      const inner = renderElement(child, ctx, values);
      // Clickable layers that aren't buttons themselves: the whole box is the link/button.
      const { tag, attrs } =
        child.type === "button" || child.type === "discount" || child.type === "product" ? { tag: "", attrs: "" } : actionAttrs(child, ctx);
      const wrapTag = tag || "div";
      return `<${wrapTag} class="elx-cv__item elx-cv__item--${child.type}${fitX}${fitY}${tag ? " is-action" : ""}${child.hidden ? " is-hidden" : ""}" data-elx-layer="${esc(child.id)}"${attrs} style="${esc(
        join(position, effectsCss(child.effects), boxCss(child.box)),
      )}">${inner}</${wrapTag}>`;
    })
    .join("");
}

/** The canvas block as HTML. */
export function renderCanvas(block: CanvasBlock, ctx: CanvasRenderContext = {}): string {
  const values = valuesOf(ctx);
  const height = Math.max(24, num(block.height, 160));
  const background = color(block.background);
  return `<div class="elx-cv" data-elx-canvas="${esc(block.id)}" style="${esc(
    join(`aspect-ratio:${CANVAS_WIDTH} / ${height}`, background ? `background:${background}` : ""),
  )}"><div class="elx-cv__stage">${placed(block.children, ctx, values)}</div></div>`;
}

/**
 * Canvas styles. The drawer's stylesheet includes this once (inside the
 * shadow root). Colors fall back to the drawer tokens (`--elx-*`).
 */
export const CANVAS_CSS = `
.elx-cv{position:relative;width:100%;container-type:inline-size;overflow:hidden}
.elx-cv__stage{position:absolute;inset:0;--u:calc(100cqw / ${CANVAS_WIDTH})}
.elx-cv__item{position:absolute;display:flex;box-sizing:border-box;min-width:0;min-height:0;margin:0;padding:0;color:inherit;text-decoration:none;font:inherit;background:none;border:0}
.elx-cv__item>*{flex:1 1 auto;width:100%;height:100%;min-width:0;min-height:0;margin:0;box-sizing:border-box}
.elx-cv__item.is-fit-y>*{height:auto;flex-grow:0}
.elx-cv__item.is-fit-x>*{width:auto;flex-grow:0}
.elx-cv__item.is-action{cursor:pointer}
.elx-cv__item.is-hidden{opacity:.3}
.elx-cv__shape{position:relative;box-sizing:border-box}
.elx-cv__text{margin:0;font-size:calc(14 * var(--u));line-height:1.3;overflow-wrap:anywhere;color:var(--elx-text,inherit)}
.elx-cv__text--h{font-family:var(--elx-heading-font,inherit);font-size:calc(18 * var(--u));line-height:1.2}
.elx-cv__img{display:block;width:100%;height:100%;object-fit:cover}
.elx-cv__img--empty{background:repeating-linear-gradient(45deg,#f1f1f1 0 8px,#e8e8e8 8px 16px)}
.elx-cv__btn{display:flex;align-items:center;justify-content:center;gap:calc(8 * var(--u));padding:0 calc(14 * var(--u));border:0;cursor:pointer;text-decoration:none;font-family:inherit;line-height:1.1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.elx-cv__btn svg,.elx-cv__chip svg{width:calc(18 * var(--u));height:calc(18 * var(--u));flex:none}
.elx-cv__icon{display:flex;align-items:center;justify-content:center;color:var(--elx-accent,currentColor)}
.elx-cv__icon svg{width:100%;height:100%}
.elx-cv__badge{display:flex;align-items:center;justify-content:center;padding:0 calc(10 * var(--u));white-space:nowrap;overflow:hidden;line-height:1}
.elx-cv__divider{display:block;align-self:center;height:0}
.elx-cv__divider.is-vertical{width:0;height:100%;align-self:stretch;justify-self:center;margin:0 auto}
.elx-cv__progress{display:flex;flex-direction:column;justify-content:center;gap:calc(6 * var(--u))}
.elx-cv__plabel{font-size:calc(13 * var(--u));line-height:1.3}
.elx-cv__track{position:relative;display:block;width:100%;overflow:hidden}
.elx-cv__fill{display:block;height:100%;transition:width .4s ease}
.elx-cv__countdown{display:flex;align-items:center;justify-content:center;gap:calc(6 * var(--u));flex-wrap:wrap;font-size:calc(14 * var(--u));font-variant-numeric:tabular-nums}
.elx-cv__cdboxes{display:inline-flex;align-items:center;gap:calc(4 * var(--u))}
.elx-cv__cdbox{display:inline-block;min-width:1.8em;padding:.25em .35em;border-radius:calc(6 * var(--u));text-align:center;font-weight:700}
.elx-cv__payments{display:flex;flex-wrap:wrap;align-items:center;gap:calc(6 * var(--u))}
.elx-cv__payments.is-gray{filter:grayscale(1)}
.elx-cv__pay{display:inline-flex;height:var(--elx-pay-h)}
.elx-cv__pay svg{height:100%;width:auto}
.elx-cv__chip{display:flex;align-items:center;justify-content:center;gap:calc(6 * var(--u));min-height:36px;padding:0 calc(12 * var(--u));cursor:pointer;font-family:inherit;white-space:nowrap;overflow:hidden}
.elx-cv__chip.is-applied{border-style:solid}
.elx-cv__product{display:flex;align-items:center;gap:calc(10 * var(--u));padding:calc(10 * var(--u));overflow:hidden;color:var(--elx-text,inherit)}
.elx-cv__product--stack{flex-direction:column;align-items:stretch;text-align:center}
.elx-cv__pimg{flex:none;width:calc(64 * var(--u));height:calc(64 * var(--u));object-fit:cover;border-radius:var(--elx-image-radius,calc(8 * var(--u)));background:var(--elx-image-bg,#f3f3f3)}
.elx-cv__product--stack .elx-cv__pimg{width:100%;height:auto;flex:1 1 auto;min-height:0;aspect-ratio:1}
.elx-cv__pinfo{display:flex;flex:1 1 auto;flex-direction:column;gap:calc(2 * var(--u));min-width:0}
.elx-cv__ptitle{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.elx-cv__pprice{font-size:calc(13 * var(--u));color:var(--elx-muted,inherit)}
.elx-cv__padd{flex:none;min-height:36px;min-width:44px;padding:0 calc(12 * var(--u));border:0;border-radius:var(--elx-button-radius,calc(8 * var(--u)));font:inherit;font-size:calc(13 * var(--u));font-weight:600;cursor:pointer}
.elx-cv__padd:disabled{opacity:.5;cursor:default}
.elx-cv__line{position:absolute;pointer-events:none}
.elx-cv button:focus-visible,.elx-cv a:focus-visible{outline:2px solid var(--elx-accent,#005bd3);outline-offset:2px}
@media (prefers-reduced-motion:reduce){.elx-cv__fill{transition:none}}
`;

// ---------------------------------------------------------------------------
// Behaviour (storefront and interactive previews)
// ---------------------------------------------------------------------------

export interface CanvasActions {
  close?: () => void;
  checkout?: () => void;
  cart?: () => void;
  /** Applies a discount code to the cart. */
  applyCode?: (code: string) => void | Promise<void>;
  /** Adds a product (numeric variant id when known, else the first available variant of `handle`). */
  add?: (variantId: number | null, handle: string) => void | Promise<void>;
  /** Admin previews: canvas links never navigate. */
  preventLinks?: boolean;
}

const RESERVE_KEY = "elx-cart-cd:";

/**
 * Wires the canvases under `root`: action buttons, discount chips, product
 * add buttons (one delegated click listener) and countdown ticking. Call it
 * once per root; re-rendered canvases inside keep working: call `tick` after a
 * render, so per-visit countdowns show the time that's really left.
 */
export function attachCanvas(root: HTMLElement | ShadowRoot, actions: CanvasActions): { tick(): void; detach(): void } {
  const onClick = (event: Event) => {
    const origin = event.target as Element | null;
    if (actions.preventLinks && origin?.closest?.(".elx-cv a[href]")) event.preventDefault();
    const target = origin?.closest?.<HTMLElement>(".elx-cv [data-elx-action]");
    if (!target || (target as HTMLButtonElement).disabled) return;
    const action = target.dataset.elxAction;
    if (action === "close") actions.close?.();
    else if (action === "checkout") actions.checkout?.();
    else if (action === "cart") actions.cart?.();
    else if (action === "apply-code" && target.dataset.elxCode) {
      if (target.getAttribute("aria-pressed") === "true") return;
      target.setAttribute("aria-busy", "true");
      void Promise.resolve(actions.applyCode?.(target.dataset.elxCode)).finally(() => target.removeAttribute("aria-busy"));
    } else if (action === "add") {
      const variant = Number(target.dataset.elxVariant) || null;
      target.setAttribute("aria-busy", "true");
      void Promise.resolve(actions.add?.(variant, target.dataset.elxHandle ?? "")).finally(() => target.removeAttribute("aria-busy"));
    } else return;
    event.preventDefault();
  };
  root.addEventListener("click", onClick);

  const tick = () => {
    root.querySelectorAll<HTMLElement>(".elx-cv [data-elx-countdown]").forEach((timer) => {
      let end = Date.parse(timer.dataset.elxEnds ?? "");
      if (Number.isNaN(end)) {
        // A per-visit timer: started on first sight, kept for the session.
        const key = RESERVE_KEY + timer.dataset.elxCountdown;
        let start = Number(safeSession(key));
        if (!start) {
          start = Date.now();
          safeSession(key, String(start));
        }
        end = start + Number(timer.dataset.elxMinutes || 10) * 60_000;
      }
      const left = end - Date.now();
      const slot = timer.querySelector<HTMLElement>("[data-elx-time]");
      if (left <= 0) {
        if (!timer.dataset.elxDone) {
          timer.dataset.elxDone = "1";
          timer.textContent = timer.dataset.elxEnded ?? "";
        }
        return;
      }
      if (!slot) return;
      const time = formatTime(left);
      if (timer.dataset.elxLook === "boxes") {
        const boxes = slot.querySelectorAll(".elx-cv__cdbox");
        const parts = time.split(":");
        if (boxes.length === parts.length) parts.forEach((part, index) => (boxes[index].textContent = part));
      } else if (slot.textContent !== time) slot.textContent = time;
    });
  };
  tick();
  const timer = setInterval(tick, 1000);
  return {
    tick,
    detach() {
      root.removeEventListener("click", onClick);
      clearInterval(timer);
    },
  };
}

function safeSession(key: string, value?: string): string | null {
  try {
    if (value !== undefined) sessionStorage.setItem(key, value);
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

/**
 * The drawer tokens as the CSS variables the canvas reads. The drawer's own
 * stylesheet may set the same names; this is for previews that render a
 * canvas alone (the canvas editor).
 */
export function canvasTokenVars(tokens: CartDesign["tokens"] | undefined): string {
  if (!tokens) return "";
  return join(
    color(tokens.text) ? `--elx-text:${color(tokens.text)}` : "",
    color(tokens.muted) ? `--elx-muted:${color(tokens.muted)}` : "",
    color(tokens.surface) ? `--elx-surface:${color(tokens.surface)}` : "",
    color(tokens.border) ? `--elx-border:${color(tokens.border)}` : "",
    color(tokens.accent) ? `--elx-accent:${color(tokens.accent)}` : "",
    color(tokens.accentText) ? `--elx-accent-text:${color(tokens.accentText)}` : "",
    color(tokens.imageBackground) ? `--elx-image-bg:${color(tokens.imageBackground)}` : "",
    `--elx-button-radius:${clamp(tokens.buttonRadius, 0, 99, 8)}px`,
    `--elx-image-radius:${clamp(tokens.imageRadius, 0, 99, 8)}px`,
    `font-family:${FONTS[tokens.font] ?? "inherit"}`,
    color(tokens.text) ? `color:${color(tokens.text)}` : "",
  );
}
