/** 05 Rewards: a loyalty ladder in the cart (shipping → gift → % off), gift chooser, subscribe per line. */
import { block, design, emptyState, provenFooter, reservationNote, STACKS } from "./shared";

const GOLD = "#b8862a";

export const rewards = design({
  template: "rewards",
  tokens: {
    font: "display",
    fontCustom: STACKS.geometric,
    baseSize: 14,
    text: "#231f1a",
    muted: "#6e655b",
    background: "#fbf8f4",
    surface: "#f3ede4",
    border: "#e7dfd3",
    accent: "#231f1a",
    accentText: "#fbf8f4",
    sale: "#a63d2a",
    success: "#2f7a4f",
    radius: 12,
    buttonRadius: 12,
    imageRadius: 10,
    imageBackground: "#efe6d8",
    density: "comfortable",
  },
  behavior: { width: 420 },
  header: { title: "Your cart", count: "brackets", close: "plain", divider: false, titleStyle: { size: 20, weight: 600 } },
  body: [
    block("rewards", "rewards", {
      name: "Rewards ladder",
      look: "steps",
      goals: [
        { id: "shipping", amount: 3500, label: "Free shipping", icon: "truck", reward: "shipping" },
        { id: "gift", amount: 6000, label: "Free travel size", icon: "gift", reward: "gift" },
        { id: "off", amount: 15000, label: "10% off", icon: "percent", reward: "discount" },
      ],
      progressText: "Add **{remaining}** for your next reward",
      doneText: "**All 3 rewards unlocked.** Enjoy!",
      note: "The 10% is applied at checkout.",
      showLabels: true,
      barHeight: 6,
      barColor: GOLD,
      textStyle: { align: "left" },
      box: { background: "#f3ede4", radius: 12, padding: [12, 14, 12, 14], margin: [0, 16, 0, 16] },
    }),
    block("gift", "gift", {
      title: "Pick your free travel size",
      minAmount: 6000,
      lockedText: "Unlocks in {remaining}",
      buttonLabel: "Choose",
      priceLabel: "FREE",
      single: true,
      layout: "list",
      buttonColor: GOLD,
      buttonText: "#ffffff",
      box: { background: "#ffffff", radius: 12, borderWidth: 1, borderColor: "#e7dfd3", padding: 12, margin: [12, 16, 0, 16] },
    }),
    block("items", "items", {
      imageSize: 76,
      qty: "stepper",
      remove: "text",
      savingsBadge: "Save {amount}",
      divider: true,
      subscribe: { enabled: true, text: "Subscribe & **save more**, skip or cancel anytime" },
    }),
    reservationNote("reserve", {}, { background: "#f3ede4" }),
  ],
  footer: provenFooter({
    first: [
      block("savings", "savings", {
        text: "You're saving {amount} on this order",
        includeCompareAt: true,
        style: { size: 13, weight: 600, align: "center" },
        box: { background: "#eef5ee", radius: 10, padding: 8 },
      }),
    ],
    codeLabel: "Discount code",
    shippingText: "Free from {goal}",
    benefits: [
      ["medal", "Rewards never expire"],
      ["return", "Free returns"],
    ],
  }),
  empty: emptyState({ title: "Your cart is empty", text: "Free shipping from {goal}, plus a free travel size on bigger orders.", button: "Shop bestsellers" }),
  customCss: `
.elx-rw__step .elx-rw__label{font-weight:500}
.elx-rw__step.is-done .elx-rw__label{color:${GOLD}}
/* Ladder: a vertical stepper on desktop, horizontal on phones. */
.elx[data-device=desktop] .elx-rw__steps{flex-direction:column;gap:8px}
.elx[data-device=desktop] .elx-rw__step{display:flex;flex-direction:row-reverse;align-items:center;gap:10px}
.elx[data-device=desktop] .elx-rw__step .elx-rw__track{flex:none;width:96px}
.elx[data-device=desktop] .elx-rw__step .elx-rw__label{flex:1;margin:0;font-size:13px}
.elx-sub{position:relative;margin-top:4px;padding:10px 12px;border-radius:10px;background:#eef5ee}
.elx-sub::before{content:"";position:absolute;top:-6px;left:24px;width:12px;height:12px;background:#eef5ee;transform:rotate(45deg)}
`,
});
