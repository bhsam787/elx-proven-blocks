/**
 * Cart drawer templates for the gallery.
 *
 * - group "style": ten original looks (type, colour, radius, density and one
 *   signature touch), each on the proven baseline.
 * - group "proven": six layouts that each rebuild one winning A/B variant's
 *   UX pattern from our own cart tests, in neutral styling.
 *
 * `proven` lines name the industry and the lift only (never a client). Use
 * `cartTemplate(id)` to get a fresh deep copy before editing.
 */
import type { CartDesign } from "../types";
import { atelier } from "./atelier";
import { canvasStart } from "./canvas-start";
import { clinic } from "./clinic";
import { confetti } from "./confetti";
import { field } from "./field";
import { grove } from "./grove";
import { night } from "./night";
import { paper } from "./paper";
import { addedPopup, calmHonest, codeFooter, giftUnlock, priceInButton, promiseStrip } from "./proven";
import { pulse } from "./pulse";
import { rewards } from "./rewards";
import { showcase } from "./showcase";

export interface CartTemplate {
  id: string;
  name: string;
  tagline: string;
  vertical: string;
  /** Short proof lines: "+27.2% · Total in the checkout button (sneakers & streetwear)". */
  proven: string[];
  group: "style" | "proven";
  design: CartDesign;
}

export const CART_TEMPLATES: CartTemplate[] = [
  {
    id: "paper",
    name: "Paper",
    tagline: "Quiet and clean. Nothing between the shopper and the checkout button.",
    vertical: "Any store · apparel basics",
    proven: [
      "+27.2% · Total inside the checkout button (sneakers & streetwear)",
      "+5.1% · Discount code as a collapsed row (outdoor & tactical)",
      "+2.8% · Benefits instead of payment logos (fashion accessories)",
    ],
    group: "style",
    design: paper,
  },
  {
    id: "pulse",
    name: "Pulse",
    tagline: "Loud, fast and dense, for repeat buyers who know what they want.",
    vertical: "Sports · supplements · sneakers",
    proven: [
      "+27.2% · Live total in the checkout button (sneakers & streetwear)",
      "+21.5% · Real low-stock flag in the side cart (sneakers & streetwear)",
      "+9.4% · Praise line under the checkout button (nutrition)",
    ],
    group: "style",
    design: pulse,
  },
  {
    id: "atelier",
    name: "Atelier",
    tagline: "Editorial and calm, like a boutique counter. The product does the talking.",
    vertical: "Jewelry · luxury fashion · beauty",
    proven: [
      "+6.7% · Free shipping said under the total (jewelry)",
      "4 wins · Removing the drawer upsell (home & garden, sports apparel, pet health, outdoor)",
      "+2.9% · Benefits in the cart, median of 9 wins",
    ],
    group: "style",
    design: atelier,
  },
  {
    id: "confetti",
    name: "Confetti",
    tagline: "Playful and warm. Every step toward a reward feels like a small win.",
    vertical: "Toys · pet · snacks",
    proven: [
      "+12.8% · Encouraging message in the side cart (lifestyle)",
      "7 of 7 · Free-gift-in-cart tests won, median +3.3%",
      "+4.0% · Gift card above the first product (apparel basics)",
    ],
    group: "style",
    design: confetti,
  },
  {
    id: "rewards",
    name: "Rewards",
    tagline: "A loyalty ladder in the cart: shipping, then a gift, then a discount.",
    vertical: "Nutrition · beauty replenishment",
    proven: [
      "+2.0% · Gift and shipping as one two-stop bar (jewelry)",
      "Win · Subscription offer per line, off by default (pet health)",
      "+6.2% · Savings shown in the cart, median of 5 wins",
    ],
    group: "style",
    design: rewards,
  },
  {
    id: "clinic",
    name: "Clinic",
    tagline: "Reads like a good product label: clear numbers, no hype, a promise you can trust.",
    vertical: "Supplements · oral care · pharmacy-adjacent",
    proven: [
      "+2.5% · Guarantee card above the totals (fashion accessories)",
      "+7.4% · Trial card with two ticks under the lines (lifestyle)",
      "+6.8% · Delivery estimate in the shipping row (apparel basics)",
    ],
    group: "style",
    design: clinic,
  },
  {
    id: "night",
    name: "Night",
    tagline: "Dark, sharp and a little electric. Glows only where it matters.",
    vertical: "Gaming · audio · streetwear",
    proven: [
      "+21.5% · Real low-stock flag in the side cart (sneakers & streetwear)",
      "+5.1% · Collapsed discount code row (outdoor & tactical)",
      "+27.2% · Total inside the checkout button (sneakers & streetwear)",
    ],
    group: "style",
    design: night,
  },
  {
    id: "grove",
    name: "Grove",
    tagline: "Soft and natural. The goal is framed as impact, not only savings.",
    vertical: "Outdoor · refills · home & garden",
    proven: [
      "+3.0% · Free-shipping progress, median of 9 wins",
      "+7.2% · One small add-on instead of a slider (food & snacks)",
      "+3.9% · Free returns shown in the cart, median of 9 wins",
    ],
    group: "style",
    design: grove,
  },
  {
    id: "field",
    name: "Field",
    tagline: "A packing list, not a shop window. Built for baskets with many lines.",
    vertical: "Outdoor & tactical · tools · B2B",
    proven: [
      "+5.1% · Discount code collapsed into one row (outdoor & tactical)",
      "+6.8% · Shipping row with a delivery estimate (apparel basics)",
      "Win · Removing the drawer upsell (outdoor & tactical)",
    ],
    group: "style",
    design: field,
  },
  {
    id: "showcase",
    name: "Showcase",
    tagline: "The campaign lives in the cart: one big card, one hero add-on, nothing else competing.",
    vertical: "Seasonal campaigns · cosmetics",
    proven: [
      "−2.6% · A 1-click upsell carousel lost (fashion accessories): one hero add-on instead",
      "+11.6% · Coupon row with the active promo visible (apparel basics)",
      "+3.3% · Gift progress in the cart, median of 7 wins",
    ],
    group: "style",
    design: showcase,
  },
  {
    id: "canvas",
    name: "Start on canvas",
    tagline: "A free-form area on top of the proven footer: place text, images and shapes anywhere.",
    vertical: "Any store",
    proven: ["Keeps the proven footer: code row, shipping line, total in the button, benefits"],
    group: "style",
    design: canvasStart(),
  },
  {
    id: "proven-price-in-button",
    name: "Price in the button",
    tagline: "One strong button with the live total replaces the subtotal and total rows.",
    vertical: "Any store with a clear basket",
    proven: ["+27.2% · Checkout button with the live total, no total rows (sneakers & streetwear)", "+2.7% · Sticky checkout bar on phones (retail)"],
    group: "proven",
    design: priceInButton,
  },
  {
    id: "proven-code-footer",
    name: "Code-friendly footer",
    tagline: "The code row stays one line until it's needed, then proves its value with a savings pill.",
    vertical: "Stores with codes in newsletters or ads",
    proven: ["+11.6% · Collapsed coupon row with an applied savings pill (apparel basics)", "+5.1% · Code field collapsed into one row (outdoor & tactical)"],
    group: "proven",
    design: codeFooter,
  },
  {
    id: "proven-gift-unlock",
    name: "Gift unlock",
    tagline: "The gift sits above the first line and shows what it's worth, so the goal feels real.",
    vertical: "Apparel · pet · supplements",
    proven: ["+4.0% · Gift card above the first product (apparel basics)", "+3.3% · Free gift in the cart, median of 7 wins"],
    group: "proven",
    design: giftUnlock,
  },
  {
    id: "proven-calm-honest",
    name: "Calm & honest",
    tagline: "Urgency without a timer: one honest sentence, then a promise that removes the risk.",
    vertical: "Any store (replaces fake timers)",
    proven: [
      "+3.1% · \"Can't be reserved\" note in the drawer (home & garden)",
      "+7.4% · Trial card with two ticks under the lines (lifestyle)",
      "+2.5% · Guarantee card above the totals (fashion accessories)",
    ],
    group: "proven",
    design: calmHonest,
  },
  {
    id: "proven-promise-strip",
    name: "Promise strip",
    tagline: "A cheer line that carries a real delivery fact, and shipping that says when it's free.",
    vertical: "Stores with fast, reliable delivery",
    proven: ["+12.8% · Encouraging message in the side cart (lifestyle)", "+6.8% · Delivery estimate and \"free from\" in the shipping row (apparel basics)"],
    group: "proven",
    design: promiseStrip,
  },
  {
    id: "proven-added-popup",
    name: "Desktop added pop-up",
    tagline: "On desktop, an add to cart shows a centred confirmation instead of sliding the drawer in.",
    vertical: "Office supplies · multi-item stores",
    proven: ["+11.6% · Centred pop-up instead of the side cart, desktop (office supplies)", "+8.6% · \"Added\" confirmation pop-up, median of 7 wins"],
    group: "proven",
    design: addedPopup,
  },
];

/** A fresh deep copy of a template's design (never edit the shared object). */
export function cartTemplate(id: string): CartDesign | null {
  const found = CART_TEMPLATES.find((template) => template.id === id);
  return found ? (JSON.parse(JSON.stringify(found.design)) as CartDesign) : null;
}
