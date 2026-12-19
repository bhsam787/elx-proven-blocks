/**
 * Proven layouts: each rebuilds ONE winning A/B variant's UX pattern from our
 * own cart tests, in neutral styling (no client look). Lifts are revenue per
 * visitor vs control; industries only.
 */
import type { CartDesign } from "../types";
import { block, design, emptyState, provenFooter, reservationNote } from "./shared";

/** Neutral look shared by the proven layouts (theme font, ink CTA). */
const NEUTRAL = {
  font: "theme" as const,
  baseSize: 14,
  text: "#1a1a1a",
  muted: "#616161",
  background: "#ffffff",
  surface: "#f6f6f6",
  border: "#e6e6e6",
  accent: "#1a1a1a",
  accentText: "#ffffff",
  sale: "#c4302b",
  success: "#1f7a4d",
  radius: 10,
  buttonRadius: 8,
  imageRadius: 8,
  imageBackground: "#f1f1f1",
  density: "comfortable" as const,
};

const HEADER = { title: "Cart", count: "brackets" as const, close: "plain" as const, divider: true, titleStyle: { size: 18, weight: 700 as const } };

const ITEMS = () => block("items", "items", { imageSize: 84, qty: "stepper", remove: "text", removeText: "Remove", savingsBadge: "", divider: true });

/** +27.2%: one strong CTA with the live total replaces the total rows; continue / view cart become text links. */
export const priceInButton: CartDesign = design({
  template: "proven-price-in-button",
  tokens: NEUTRAL,
  behavior: { animateTotal: true },
  header: HEADER,
  body: [ITEMS()],
  footer: [
    block("discount", "discount", { look: "collapsed", label: "Apply a discount code", showApplied: true }),
    block("checkout", "checkout", {
      label: "Buy now · {total}",
      totalPosition: "label",
      icon: "none",
      height: 56,
      style: { size: 17, weight: 700 },
      continueLabel: "Continue shopping",
      viewCartLabel: "View cart",
    }),
  ],
  footerBox: { padding: 16, shadow: "medium" },
  empty: emptyState({}),
});

/** +11.6% / +5.1%: collapsed code row → applied chip + a green "You save" pill. */
export const codeFooter: CartDesign = design({
  template: "proven-code-footer",
  tokens: NEUTRAL,
  header: HEADER,
  body: [ITEMS()],
  footer: provenFooter({
    codeLabel: "Have a discount code?",
    shippingLabel: "Delivery 2–4 working days",
    shippingText: "Calculated at checkout",
    beforeCheckout: [
      block("savings", "code-savings", {
        name: "You save pill",
        text: "You save {amount}",
        includeCompareAt: false,
        style: { size: 13, weight: 700, align: "right" },
      }),
    ],
    benefits: [
      ["return", "Free returns"],
      ["lock", "Secure payment"],
    ],
  }),
  customCss: `
[data-elx-block="code-savings"]{display:flex;justify-content:flex-end}
[data-elx-block="code-savings"] .elx-savings{display:inline-block;padding:4px 10px;border-radius:999px;background:#e3f1e8}
`,
});

/** +4.0% / +3.3%: the gift sits above the first line and shows its value; unlocks to "Add for free". */
export const giftUnlock: CartDesign = design({
  template: "proven-gift-unlock",
  tokens: NEUTRAL,
  header: HEADER,
  body: [
    block("rewards", "rewards", {
      look: "bar",
      goals: [{ id: "gift", amount: 15000, label: "Free socks", icon: "gift", reward: "gift" }],
      progressText: "**{remaining}** to go for your free socks",
      doneText: "**Unlocked:** your free socks are waiting below",
      showLabels: false,
      barHeight: 6,
      autoAdd: false,
      box: { background: "#f6f6f6", radius: 10, padding: 12, margin: [0, 16, 0, 16] },
    }),
    block("gift", "gift", {
      title: "Free socks",
      minAmount: 15000,
      lockedText: "Free from {goal}: {remaining} to go",
      buttonLabel: "Add for free",
      priceLabel: "Free",
      single: true,
      layout: "list",
    }),
    ITEMS(),
  ],
  footer: provenFooter({ shippingText: "Calculated at checkout" }),
});

/** +3.1% / +7.4% / +2.5%: an honest "not reserved" note and a guarantee card with two ticks. */
export const calmHonest: CartDesign = design({
  template: "proven-calm-honest",
  tokens: NEUTRAL,
  header: HEADER,
  body: [
    reservationNote("reserve", { text: "Hurry: **items in your cart aren't reserved.** They're reserved only when you complete your order." }),
    ITEMS(),
    block("trust", "guarantee", {
      name: "Guarantee card",
      items: [{ id: "g1", icon: "return", title: "100 nights to try it", text: "✓ Washing allowed   ✓ Easy returns" }],
      layout: "list",
      dividers: false,
      iconColor: "#1f7a4d",
      titleStyle: { weight: 700, size: 14 },
      box: { background: "#f1f5f2", radius: 10, padding: 12 },
    }),
  ],
  footer: provenFooter({
    shippingText: "Calculated at checkout",
    benefits: [
      ["return", "100-day returns"],
      ["shield", "6-month guarantee"],
    ],
  }),
});

/** +12.8% / +6.8%: a cheer line that carries a real delivery fact; shipping row with the estimate. */
export const promiseStrip: CartDesign = design({
  template: "proven-promise-strip",
  tokens: NEUTRAL,
  header: { ...HEADER, divider: false },
  body: [
    block("announcement", "promise", {
      name: "Promise strip",
      items: [{ id: "p1", text: "**Good choice!** Your order arrives Thu–Fri.", icon: "check" }],
      mode: "still",
      style: { size: 13, color: "#165c39", align: "left" },
      box: { background: "#e8f4ec", padding: [10, 16, 10, 16] },
    }),
    ITEMS(),
  ],
  footer: provenFooter({
    shippingLabel: "Delivery approx. 1–3 working days",
    shippingText: "Calculated at checkout",
    totalsStyle: { label: { color: "#1f7a4d", weight: 600 }, value: { color: "#1f7a4d", weight: 700 } },
    benefits: [
      ["return", "100-day returns"],
      ["shield", "6-month guarantee"],
    ],
  }),
});

/** +11.6% (desktop): a centred "Added" pop-up instead of sliding the drawer in. Phones keep the drawer. */
export const addedPopup: CartDesign = design({
  template: "proven-added-popup",
  tokens: NEUTRAL,
  behavior: { addMode: "popup" },
  header: HEADER,
  body: [ITEMS()],
  footer: provenFooter({
    shippingText: "Calculated at checkout",
    viewCartLabel: "View cart",
    continueLabel: "Continue shopping",
  }),
});
