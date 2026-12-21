/** 07 Night: dark, gaming / audio / streetwear. Mono labels, mint-cyan glow on the bar and the CTA. */
import { block, design, emptyState, provenFooter, reservationNote, STACKS } from "./shared";

const CYAN = "#5ef2c7";

export const night = design({
  template: "night",
  tokens: {
    font: "display",
    fontCustom: STACKS.grotesk,
    baseSize: 14,
    text: "#f2f4f7",
    muted: "#9aa1ad",
    background: "#0e0f12",
    surface: "#17191e",
    border: "#262a31",
    accent: CYAN,
    accentText: "#06110d",
    sale: "#ff7a6b",
    success: CYAN,
    radius: 10,
    buttonRadius: 10,
    imageRadius: 8,
    imageBackground: "#1c1f25",
    density: "compact",
  },
  behavior: { width: 420, overlay: "rgba(0,0,0,0.6)", overlayBlur: 3, animateTotal: true },
  header: { title: "Cart", count: "pill", close: "plain", divider: true, titleStyle: { size: 18, weight: 700 } },
  body: [
    block("rewards", "rewards", {
      look: "bar",
      goals: [{ id: "shipping", amount: 15000, label: "Free shipping", icon: "truck", reward: "shipping" }],
      progressText: "FREE SHIPPING · **{remaining}** TO GO",
      doneText: "FREE SHIPPING · **UNLOCKED**",
      showLabels: false,
      barHeight: 6,
      barColor: CYAN,
      trackColor: "#22262d",
      textStyle: { size: 11, align: "left", font: "mono", letterSpacing: 0.4 },
    }),
    block("items", "items", { imageSize: 76, qty: "stepper", remove: "trash", savingsBadge: "−{amount}", divider: true, badgeBackground: "#2a1715", badgeText: "#ff9a8e" }),
    block("addon", "protection", {
      title: "2-year accident cover",
      text: "Drops, spills, cracks",
      icon: "shield",
      control: "toggle",
      priceText: "+{amount}",
      box: { background: "#17191e", radius: 10 },
    }),
    reservationNote("reserve", { text: "**Stock isn't held** until you check out." }, { background: "#17191e", borderWidth: 1, borderColor: "#262a31" }),
  ],
  footer: provenFooter({
    codeLabel: "Discount code",
    shippingText: "Free from {goal}",
    benefits: [
      ["bolt", "Ships in 24 h"],
      ["shield", "2-year warranty"],
    ],
  }),
  footerBox: { padding: 16, background: "#121418" },
  empty: emptyState({ title: "Cart's empty", text: "Free shipping from {goal}. 2-year warranty on all gear.", button: "Shop new drops" }),
  customCss: `
.elx-rw__fill{box-shadow:0 0 12px rgba(94,242,199,.55)}
.elx-checkout{box-shadow:0 0 0 1px rgba(94,242,199,.6),0 8px 28px rgba(94,242,199,.35)}
.elx-count--pill{font-family:${STACKS.mono};background:#17191e;color:#f2f4f7;border-radius:4px}
.elx-price,.elx-tot__row,.elx-trust--inline,.elx-line__variant{font-family:${STACKS.mono};letter-spacing:.01em}
.elx-trust--inline{font-size:11px}
.elx-addon__icon{border-radius:8px;background:#22262d}
.elx-addon__sub{font-family:${STACKS.mono};font-size:11px}
@media (prefers-reduced-motion:reduce){.elx-checkout{transition:none}}
`,
});
