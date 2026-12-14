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
// Gallery card.
// ---------------------------------------------------------------------------

export function TemplateCard({
  item,
  currency,
  busy,
  onPreview,
  onUse,
}: {
  item: TemplateItem;
  currency: string;
  busy: boolean;
  onPreview: () => void;
  onUse: () => void;
}) {
  const proof = item.group === "proven" ? headlineProof(item) : null;
  return (
    <article className="pcg-card" style={stageStyle(item)}>
      <button type="button" className="pcg-card__stage" onClick={onPreview} aria-label={`Preview ${item.name}`}>
        <PhoneMock screen={screenColor(item.design)}>
          <CartPreview design={item.design} products={null} currency={currency} device="phone" fit="card" lazy title={`${item.name} cart drawer`} />
        </PhoneMock>
        <span className="pcg-card__hint" aria-hidden="true">
          <s-icon type="view" size="small" />
          Preview
        </span>
      </button>
      <div className="pcg-card__foot">
        <div className="pcg-card__title">
          <s-heading>{item.name}</s-heading>
          {proof ? (
            <s-badge tone="success">{proof}</s-badge>
          ) : (
            <s-badge>{firstVertical(item.vertical)}</s-badge>
          )}
        </div>
        <p className="pcg-card__line">{item.group === "proven" ? item.vertical : oneLine(item.tagline)}</p>
        <div className="pcg-card__actions">
          <s-button onClick={onPreview} icon="view" inlineSize="fill">
            Preview
          </s-button>
          <s-button variant="primary" inlineSize="fill" loading={busy || undefined} onClick={onUse}>
            Use template
          </s-button>
        </div>
      </div>
    </article>
  );
}
