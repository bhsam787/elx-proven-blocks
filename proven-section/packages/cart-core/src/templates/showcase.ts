/** 10 Showcase: promo-led, seasonal campaigns / cosmetics. A full-bleed campaign card, one hero add-on. */
import { block, design, emptyState, provenFooter, reservationNote, singleUpsell } from "./shared";

const PLUM = "#3b1d4a";

export const showcase = design({
  template: "showcase",
  tokens: {
    font: "theme",
    baseSize: 14,
    text: "#26172e",
    muted: "#6d5c74",
    background: "#ffffff",
    surface: "#f8eef2",
    border: "#eedfe6",
    accent: PLUM,
    accentText: "#ffffff",
    sale: "#c0306a",
    success: "#2b7a53",
    radius: 18,
    buttonRadius: 14,
    imageRadius: 14,
    imageBackground: "#f8e6ee",
    density: "comfortable",
  },
  behavior: { width: 420 },
  header: { title: "Your bag", count: "brackets", close: "plain", divider: false, titleStyle: { size: 19, weight: 700 } },
  body: [
    block("banner", "campaign", {
      name: "Campaign card",
      title: "Free mini serum with bigger orders",
      text: "Winter Glow Week · ends Sunday",
      imagePosition: "none",
      link: "/collections/all",
      cta: "",
      titleStyle: { size: 22, weight: 700 },
      box: { gradient: "linear-gradient(135deg, #3b1d4a 0%, #7a2e5f 55%, #e9a3bd 100%)", radius: 18, margin: [0, 16, 0, 16], padding: 18 },
    }),
    block("rewards", "rewards", {
      look: "bar",
      goals: [{ id: "gift", amount: 6000, label: "Free mini serum", icon: "gift", reward: "gift" }],
      progressText: "**{remaining}** to your free mini serum",
      doneText: "**Your free mini serum is in!**",
      showLabels: false,
      barHeight: 6,
      barColor: "#c0306a",
      trackColor: "#f1dbe5",
    }),
    block("items", "items", { imageSize: 80, qty: "pill", remove: "x", savingsBadge: "Save {amount}", divider: true }),
    singleUpsell("hero-addon", {
      name: "Hero add-on",
      title: "Complete the ritual",
      card: "stack",
      button: "text",
      buttonLabel: "Add to bag",
      buttonColor: "#ffffff",
      buttonText: PLUM,
      cardBackground: "#f8eef2",
      titleStyle: { size: 11, weight: 700, transform: "uppercase", letterSpacing: 1.2, color: "#c0306a" },
    }),
    reservationNote("reserve", {}, { background: "#f8eef2", radius: 14 }),
  ],
  footer: provenFooter({
    codeLabel: "Got a promo code?",
    shippingText: "Calculated at checkout",
    benefits: [
      ["sparkle", "Free samples with every order"],
      ["return", "Free returns"],
    ],
  }),
  empty: emptyState({ title: "Your bag is empty", text: "Winter Glow Week: a free mini serum from {goal}.", button: "Shop the edit" }),
  customCss: `
[data-elx-block="campaign"] .elx-banner{min-height:114px;background:transparent;padding:0;color:#fff;align-items:flex-end}
[data-elx-block="campaign"] .elx-banner__sub{opacity:.9}
[data-elx-block="hero-addon"] .elx-card--stack{flex-direction:row;align-items:center;gap:12px;padding:12px}
[data-elx-block="hero-addon"] .elx-card--stack .elx-card__media{width:92px}
[data-elx-block="hero-addon"] .elx-card--stack .elx-card__img{width:92px;height:92px}
[data-elx-block="hero-addon"] .elx-btn{border:1.5px solid ${PLUM};width:auto}
`,
});
