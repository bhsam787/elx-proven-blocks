/** 02 Pulse: bold, sports / supplements / sneakers. Condensed caps, black + electric lime, the total in a big CTA. */
import { block, design, emptyState, provenFooter, reservationNote, singleUpsell, STACKS } from "./shared";

const LIME = "#d7ff3a";

export const pulse = design({
  template: "pulse",
  tokens: {
    font: "display",
    fontCustom: STACKS.inter,
    baseSize: 14,
    text: "#0b0b0b",
    muted: "#5f5f5f",
    background: "#ffffff",
    surface: "#f1f1ef",
    border: "#e4e4e0",
    accent: "#0b0b0b",
    accentText: "#ffffff",
    sale: "#d2311c",
    success: "#1b7f45",
    radius: 14,
    buttonRadius: 14,
    imageRadius: 12,
    imageBackground: "#efefec",
    density: "compact",
  },
  behavior: { width: 420, animateTotal: true },
  header: {
    title: "Your bag",
    count: "text",
    countText: "{count} items",
    close: "plain",
    divider: false,
    titleStyle: { size: 26, weight: 800, transform: "uppercase", letterSpacing: 0.3 },
  },
  body: [
    block("rewards", "rewards", {
      look: "milestones",
      goals: [
        { id: "shipping", amount: 5000, label: "Free shipping 50 €", icon: "truck", reward: "shipping" },
        { id: "gift", amount: 15000, label: "Free shaker 150 €", icon: "gift", reward: "gift" },
      ],
      progressText: "Free shipping unlocked. **{remaining} more** for a free shaker",
      doneText: "**You unlocked free shipping + a shaker!**",
      showLabels: true,
      barHeight: 8,
      barColor: "#0b0b0b",
      iconStyle: "filled",
      box: { background: "#f1f1ef", radius: 14, padding: [12, 14, 12, 14], margin: [0, 0, 0, 0] },
    }),
    reservationNote("reserve", {}, { background: "#fafaf8", borderWidth: 1, borderColor: "#e4e4e0", radius: 12 }),
    block("items", "items", { imageSize: 88, qty: "boxed", remove: "trash", savingsBadge: "−{amount}", divider: true, titleStyle: { size: 18, weight: 700, transform: "uppercase", font: "display" } }),
    singleUpsell("upsell", {
      title: "Pairs with your order",
      button: "plus",
      buttonLabel: "Add",
      buttonColor: LIME,
      buttonText: "#0b0b0b",
      cardBackground: "#ffffff",
      box: { borderWidth: 1.5, borderColor: "#e4e4e0", radius: 14, padding: 10, margin: [12, 16, 0, 16] },
    }),
  ],
  footer: provenFooter({
    codeLabel: "Promo code",
    shippingLabel: "Shipping · arrives Thu–Fri",
    shippingText: "Free from {goal}",
    checkoutLabel: "Checkout · {total}",
    checkoutHeight: 60,
    checkoutStyle: { size: 22, weight: 800, transform: "uppercase", letterSpacing: 0.4 },
    benefits: [
      ["star", "4.8/5 from 12,000+ athletes"],
      ["return", "Free 30-day returns"],
    ],
    benefitIcons: true,
  }),
  empty: emptyState({ title: "Your bag is empty", text: "Free shipping from 50 €. Free 30-day returns.", button: "Shop bestsellers", titleStyle: { transform: "uppercase", size: 24, weight: 800 } }),
  customCss: `
.elx-header__title,.elx-line__title,.elx-text--heading,.elx-checkout,.elx-heading{font-family:${STACKS.condensed}}
.elx-heading{text-transform:uppercase;font-size:17px;letter-spacing:.02em}
.elx-b--upsell .elx-card{background:transparent;padding:0}
.elx-trust--inline .elx-trust__icon{color:#0b0b0b}
.elx-trust--inline .elx-trust__item:first-child .elx-trust__icon svg{fill:${LIME}}
`,
});
