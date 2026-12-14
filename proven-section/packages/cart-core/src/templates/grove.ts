/** 08 Grove: eco, outdoor / refills / home & garden. Soft serif, sage and sand, plant milestones, paper texture. */
import { block, design, emptyState, provenFooter, reservationNote, STACKS } from "./shared";

const FOREST = "#2f4a3a";

export const grove = design({
  template: "grove",
  tokens: {
    font: "display",
    fontCustom: STACKS.inter,
    headingFont: "serif",
    baseSize: 14,
    text: "#22312a",
    muted: "#5f6d64",
    background: "#fbfaf6",
    surface: "#eef2e8",
    border: "#e1e4d8",
    accent: FOREST,
    accentText: "#fbfaf6",
    sale: "#9a4a2a",
    success: "#3d7a4f",
    radius: 16,
    buttonRadius: 16,
    imageRadius: 14,
    imageBackground: "#eef2e8",
    density: "comfortable",
  },
  behavior: { width: 420, overlay: "rgba(34,49,42,0.35)" },
  header: {
    title: "Your basket",
    count: "brackets",
    subtitle: "Every order plants a tree",
    close: "plain",
    divider: false,
    titleStyle: { size: 22, weight: 600 },
    box: { background: "#f3efe6" },
  },
  body: [
    block("rewards", "rewards", {
      name: "Impact bar",
      look: "milestones",
      goals: [
        { id: "shipping", amount: 4900, label: "Free shipping", icon: "leaf", reward: "shipping" },
        { id: "co2", amount: 15000, label: "CO₂-neutral", icon: "leaf", reward: "none" },
      ],
      progressText: "Free shipping is yours. **{remaining} more** and we offset your delivery",
      doneText: "Free shipping, **delivered CO₂-neutral**",
      showLabels: true,
      barHeight: 6,
      barColor: "#5d8a69",
      iconStyle: "filled",
      box: { background: "#eef2e8", radius: 16, padding: [12, 12, 10, 12], margin: [0, 16, 0, 16] },
    }),
    block("items", "items", { imageSize: 80, qty: "pill", remove: "text", savingsBadge: "Save {amount}", divider: true, titleStyle: { font: "serif", weight: 600, size: 16 } }),
    block("addon", "refill", {
      name: "Refill upgrade",
      title: "Refill every 2 months",
      text: "Save 10% · pause anytime",
      icon: "return",
      control: "toggle",
      priceText: "",
      box: { background: "#ffffff" },
    }),
    reservationNote("reserve", {}, { background: "#f3efe6", radius: 12 }),
  ],
  footer: provenFooter({
    codeLabel: "Discount code",
    shippingLabel: "Shipping · CO₂-neutral",
    shippingText: "Free from {goal}",
    benefits: [
      ["return", "60-day returns"],
      ["leaf", "Packed plastic-free"],
    ],
    benefitIcons: true,
  }),
  empty: emptyState({ title: "Your basket is empty", text: "Start with a refill: less plastic, same clean.", button: "Shop refills", titleStyle: { font: "serif", weight: 600 } }),
  customCss: `
.elx-header{background-image:radial-gradient(rgba(120,100,70,.09) 1px,transparent 1px);background-size:6px 6px}
.elx-header__title,.elx-line__title,.elx-text--heading{font-family:${STACKS.softSerif}}
.elx-trust--inline .elx-trust__icon{color:#5f6d64}
`,
});
