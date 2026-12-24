/**
 * Cart drawer template gallery: the shared bits of the gallery cards
 * (`app.cart._index`) and the template preview modal (`app_.cart-template.$id`).
 * Styles: `app/styles/p-cart-gallery.css` (`pcg-*`).
 */
import type { CSSProperties, ReactNode } from "react";
import type { Cart, CartDesign } from "../../packages/cart-core/src/types";
import { recalc, sampleCart as demoCart } from "../../packages/cart-renderer/src/sample";
import { CartPreview } from "../cart/Preview";

export interface TemplateItem {
  id: string;
  name: string;
  tagline: string;
  vertical: string;
  group: "proven" | "style";
  proven: string[];
  design: CartDesign;
}

// ---------------------------------------------------------------------------
// Colour helpers: a soft stage tint from the template's own tokens.
// ---------------------------------------------------------------------------

function hsl(hex: string) {
  const match = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec((hex || "").trim());
  if (!match) return null;
  const raw = match[1].length === 3 ? match[1].replace(/./g, (c) => c + c) : match[1];
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(raw.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (d) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: Math.round(((h * 60) + 360) % 360), s, l };
}

/** The colour a template's stage is tinted with. */
export function stageTint(item: Pick<TemplateItem, "group" | "design">): string {
  const tokens = item.design.tokens;
  const accent = hsl(tokens.accent);
  if (accent && accent.s > 0.25 && accent.l > 0.12 && accent.l < 0.88) return tokens.accent;
  const background = hsl(tokens.background);
  // Warm or tinted paper backgrounds: a deeper version of the same hue.
  if (background && background.s > 0.2 && background.l < 0.995 && background.l > 0.5) return `hsl(${background.h} 48% 62%)`;
  if (background && background.l < 0.3) return tokens.accent || "#2c8ae8";
  const success = hsl(tokens.success);
  if (item.group === "proven") return "#29845a";
  return success && success.s > 0.25 ? tokens.success : "#8a8a8a";
}

export const stageStyle = (item: Pick<TemplateItem, "group" | "design">) => ({ "--pcg-tint": stageTint(item) }) as CSSProperties;

// ---------------------------------------------------------------------------
// Copy helpers: one line, one badge.
// ---------------------------------------------------------------------------

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** "+27.2% · Total inside the button (sneakers & streetwear)" → { lift: "+27.2%", industry: "Sneakers", what, full }. */
export function parseProof(line: string) {
  const [lead, ...rest] = line.split(" · ");
  const body = rest.join(" · ");
  const paren = /\(([^)]+)\)\s*$/.exec(body);
  const industryFull = paren ? capital(paren[1].trim()) : "";
  const industry = industryFull.split(/\s*(?:&|,| and )\s*/)[0];
  const what = capital((paren ? body.slice(0, paren.index) : body).trim());
  return { lift: lead.trim(), industry, industryFull, what };
}

/** The headline proof for a card badge: the first line with a % lift. */
export function headlineProof(item: Pick<TemplateItem, "proven">) {
  const line = item.proven.find((text) => /^[+−-]?\d[\d.,]*%/.test(text)) ?? item.proven[0];
  if (!line) return null;
  const proof = parseProof(line);
  return proof.industry ? `${proof.lift} · ${proof.industry}` : proof.lift;
}

/** First sentence of the tagline, kept short. */
export function oneLine(tagline: string, max = 46) {
  const first = tagline.split(/(?<=[.!?])\s|:\s/)[0].replace(/[.:]$/, "");
  if (first.length <= max) return first;
  const cut = first.slice(0, max);
  const clause = cut.lastIndexOf(", ");
  return clause > 12 ? cut.slice(0, clause) : `${cut.replace(/[\s,]+\S*$/, "")}…`;
}

export const firstVertical = (vertical: string) => vertical.split(/\s*[·(]\s*/)[0].trim();

// ---------------------------------------------------------------------------
// Sample carts.
// ---------------------------------------------------------------------------

/** The highest goal in the drawer (rewards bar or gift threshold), minor units; 0 without one. */
export function topGoal(design: CartDesign): number {
  let top = 0;
  for (const block of [...design.body, ...design.footer]) {
    if (block.hidden) continue;
    if (block.type === "rewards") for (const goal of block.goals ?? []) top = Math.max(top, Number(goal.amount) || 0);
    if (block.type === "gift") top = Math.max(top, Number(block.minAmount) || 0);
  }
  return top;
}

/** The demo cart with enough hoodies to clear every goal. */
export function goalCart(design: CartDesign, currency: string): Cart {
  const base = demoCart("full", { currency: currency || undefined });
  const goal = topGoal(design);
  const rest = base.items.slice(1).reduce((sum, line) => sum + line.price * line.quantity, 0);
  const hoodie = base.items[0];
  const quantity = Math.max(2, Math.ceil((goal * 1.04 - rest) / Math.max(1, hoodie.price)));
  return recalc({ ...base, items: base.items.map((line, index) => (index === 0 ? { ...line, quantity } : line)) });
}

// ---------------------------------------------------------------------------
// Frames.
// ---------------------------------------------------------------------------

/** The status bar colour: the drawer's, or the dimmed page above a bottom sheet. */
export const screenColor = (design: CartDesign) => (design.behavior.mobile === "bottom" ? "#e6e6e6" : design.tokens.background);

/** A thin-bezel phone around a 390 px drawer preview. */
export function PhoneMock({ children, className = "", screen }: { children: ReactNode; className?: string; screen?: string }) {
  return (
    <div className={`pcg-phone ${className}`} style={screen ? ({ "--pcg-screen": screen } as CSSProperties) : undefined}>
      <div className="pcg-phone__screen">
        <div className="pcg-phone__status" aria-hidden="true">
          <span className="pcg-phone__time">9:41</span>
          <span className="pcg-phone__island" />
          <span className="pcg-phone__icons">
            <i />
            <i />
          </span>
        </div>
        {children}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// What's inside: feature chips and filters, read from the template's blocks.
// ---------------------------------------------------------------------------

export const FEATURE_LABELS = {
  rewards: "Rewards bar",
  gift: "Free gift",
  upsell: "Upsell",
  addon: "Add-ons",
  discount: "Discount code",
  savings: "Savings",
  countdown: "Countdown",
  trust: "Trust & payments",
  express: "Express checkout",
  note: "Order note",
  banner: "Banners",
} as const;
export type Feature = keyof typeof FEATURE_LABELS;

const FEATURE_OF: Record<string, Feature> = {
  rewards: "rewards",
  gift: "gift",
  upsell: "upsell",
  addon: "addon",
  discount: "discount",
  savings: "savings",
  countdown: "countdown",
  trust: "trust",
  payments: "trust",
  express: "express",
  note: "note",
  banner: "banner",
  announcement: "banner",
};

/** The features a template shows (visible blocks only), in FEATURE_LABELS order. */
export function templateFeatures(design: CartDesign): Feature[] {
  const found = new Set<Feature>();
  for (const block of [...design.body, ...design.footer]) {
    const feature = !block.hidden && FEATURE_OF[block.type];
    if (feature) found.add(feature);
  }
  return (Object.keys(FEATURE_LABELS) as Feature[]).filter((feature) => found.has(feature));
}

// ---------------------------------------------------------------------------
// Gallery card (Chopi's template card: tinted stage + phone, then name,
// tagline, "Best for", feature chips, Use template + Preview).
// ---------------------------------------------------------------------------

export function TemplateCard({
  item,
  currency,
  busy,
  disabled,
  onPreview,
  onUse,
}: {
  item: TemplateItem;
  currency: string;
  busy: boolean;
  disabled?: boolean;
  onPreview: () => void;
  onUse: () => void;
}) {
  const proof = item.group === "proven" ? headlineProof(item) : null;
  const features = templateFeatures(item.design);
  return (
    <div className="chm-look chm-look--live">
      <div className="chm-look__stage">
        <button
          type="button"
          className="chm-stage chm-stage--large"
          style={{ "--chm-stage-tint": stageTint(item), paddingTop: 46 } as CSSProperties}
          onClick={onPreview}
          aria-label={`Preview ${item.name}`}
        >
          <PhoneMock screen={screenColor(item.design)}>
            <CartPreview design={item.design} products={null} currency={currency} device="phone" fit="card" lazy title={`${item.name} cart drawer`} />
          </PhoneMock>
        </button>
        <span className={`chm-look__ribbon${proof ? " is-proven" : ""}`}>
          {proof ? `🏆 A/B winner · ${proof}` : `Great for ${firstVertical(item.vertical)}`}
        </span>
      </div>
      <div className="chm-look__info">
        <span className="chm-look__name">{item.name}</span>
        <span className="chm-look__tagline">{item.tagline}</span>
        <span className="chm-look__best">Best for {item.vertical}</span>
        {features.length > 0 && (
          <span className="chm-look__chips">
            {features.map((feature) => (
              <span key={feature} className="chm-look__chip">
                {FEATURE_LABELS[feature]}
              </span>
            ))}
          </span>
        )}
        <div className="chm-look__actions">
          <s-button variant="primary" inlineSize="fill" loading={busy || undefined} disabled={(disabled && !busy) || undefined} onClick={onUse}>
            Use template
          </s-button>
          <s-button icon="maximize" accessibilityLabel={`Preview ${item.name} larger`} onClick={onPreview}>
            Preview
          </s-button>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Three ways to start, side by side (Chopi's StartChoices).
// ---------------------------------------------------------------------------

// Chopi's phone: 60 × 108 in a 96 × 120 box (content between x 26–70).
const PANEL = <rect x="18" y="6" width="60" height="108" rx="12" fill="#fff" stroke="#1d2a14" strokeWidth="2.5" />;

/** A tiny phone with a cart drawer for each way to start. */
const PICTURES: Record<"template" | "blank" | "canvas", ReactNode> = {
  // Filled in: rewards bar, two lines, a savings row, the checkout button.
  template: (
    <svg viewBox="0 0 96 120" aria-hidden="true">
      {PANEL}
      <rect x="26" y="18" width="44" height="5" rx="2.5" fill="#e6efdc" />
      <rect x="26" y="18" width="29" height="5" rx="2.5" fill="#5b9a35" />
      <rect x="26" y="30" width="13" height="13" rx="3" fill="#f9e2bf" />
      <rect x="43" y="32" width="24" height="4" rx="2" fill="#1d2a14" />
      <rect x="43" y="39" width="14" height="3" rx="1.5" fill="#c9c9c9" />
      <rect x="26" y="49" width="13" height="13" rx="3" fill="#d3e3f9" />
      <rect x="43" y="51" width="20" height="4" rx="2" fill="#1d2a14" />
      <rect x="43" y="58" width="12" height="3" rx="1.5" fill="#c9c9c9" />
      <rect x="26" y="70" width="44" height="10" rx="3" fill="#d9eec2" />
      <rect x="26" y="86" width="44" height="4" rx="2" fill="#e3e3e3" />
      <rect x="26" y="95" width="44" height="10" rx="5" fill="#1d2a14" />
    </svg>
  ),
  // Empty slots and a plus: blocks are added one by one.
  blank: (
    <svg viewBox="0 0 96 120" aria-hidden="true">
      {PANEL}
      <rect x="26" y="18" width="44" height="16" rx="4" fill="#f4f6f1" stroke="#b9c7ad" strokeDasharray="3 3" />
      <rect x="26" y="40" width="44" height="16" rx="4" fill="#f4f6f1" stroke="#b9c7ad" strokeDasharray="3 3" />
      <rect x="26" y="62" width="44" height="16" rx="4" fill="#f4f6f1" stroke="#b9c7ad" strokeDasharray="3 3" />
      <circle cx="48" cy="88" r="6.5" fill="#5b9a35" />
      <path d="M48 84.5v7M44.5 88h7" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
      <rect x="26" y="98" width="44" height="8" rx="4" fill="#1d2a14" />
    </svg>
  ),
  // Free placement above the footer: shapes anywhere, one selected.
  canvas: (
    <svg viewBox="0 0 96 120" aria-hidden="true">
      {PANEL}
      <circle cx="35" cy="28" r="8" fill="#f9d6e2" />
      <rect x="45" y="38" width="22" height="16" rx="4" fill="#d3e3f9" transform="rotate(-8 56 46)" />
      <rect x="26" y="62" width="26" height="5" rx="2.5" fill="#1d2a14" />
      <rect x="26" y="71" width="18" height="4" rx="2" fill="#c9c9c9" />
      <rect x="50" y="72" width="18" height="14" rx="3" fill="none" stroke="#3062d4" strokeWidth="1.5" />
      <rect x="48" y="70" width="4" height="4" rx="1" fill="#fff" stroke="#3062d4" strokeWidth="1.2" />
      <rect x="66" y="84" width="4" height="4" rx="1" fill="#fff" stroke="#3062d4" strokeWidth="1.2" />
      <rect x="26" y="96" width="44" height="9" rx="4.5" fill="#1d2a14" />
    </svg>
  ),
};

const CHOICES = [
  {
    key: "template",
    title: "Start from a template",
    level: "Easiest · Recommended",
    description: "A ready-made drawer, filled in and styled. Swap in your own words, colors and goals, block by block.",
    points: ["Looks great from the first minute", "Proven layouts rebuild real A/B test winners", "Every block, color and text stays editable"],
    plan: "Ready in a few minutes",
    action: "Browse templates",
  },
  {
    key: "blank",
    title: "Start blank",
    level: "Flexible",
    description: "An empty drawer with only a header. Add the blocks you want, one by one: cart items, totals, checkout and more.",
    points: ["Build exactly the drawer you have in mind", "Drag and drop blocks into place", "Great when you know what you want"],
    plan: "About 10 minutes",
    action: "Start blank",
  },
  {
    key: "canvas",
    title: "Design on a free-form canvas",
    level: "Advanced",
    description: "A free design area above the proven footer. Place text, images and shapes anywhere, layer and align them.",
    points: ["Total creative freedom, pixel by pixel", "Takes more time and a bit of design care", "Best for designers and very unique brands"],
    plan: "Takes the most time",
    action: "Open the canvas",
  },
] as const;

export function StartChoices({
  pending,
  onTemplates,
  onBlank,
  onCanvas,
}: {
  /** What's being created right now ("blank", "canvas" or a template id). */
  pending: string;
  onTemplates: () => void;
  onBlank: () => void;
  onCanvas: () => void;
}) {
  const actions = { template: onTemplates, blank: onBlank, canvas: onCanvas };
  return (
    <s-section
      heading="How do you want to start?"
      subheading="Three ways to make your cart drawer. Not sure? Start from a template: it's the quickest way to a great drawer, and you can change everything."
    >
      <div className="chm-starts">
        {CHOICES.map((choice) => (
          <div key={choice.key} className={`chm-start${choice.key === "template" ? " chm-start--recommended" : ""}`}>
            <div className="chm-start__picture">{PICTURES[choice.key]}</div>
            <span className={`chm-start__level chm-start__level--${choice.key}`}>{choice.level}</span>
            <span className="chm-start__title">{choice.title}</span>
            <p className="chm-start__text">{choice.description}</p>
            <ul className="chm-start__points">
              {choice.points.map((point) => (
                <li key={point}>{point}</li>
              ))}
            </ul>
            <span className="chm-start__plan">{choice.plan}</span>
            <div className="chm-start__action">
              <s-button
                inlineSize="fill"
                variant={choice.key === "template" ? "primary" : "secondary"}
                loading={pending === choice.key || undefined}
                disabled={(Boolean(pending) && pending !== choice.key) || undefined}
                onClick={actions[choice.key]}
              >
                {choice.action}
              </s-button>
            </div>
          </div>
        ))}
      </div>
      <p className="chm-starts__tip">
        <strong>Good to know:</strong> nothing goes live until you publish, and any template or blank drawer can get a free-form canvas
        later with <em>+ Add block → Canvas</em> in the editor.
      </p>
    </s-section>
  );
}
