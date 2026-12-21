/** 04 Confetti: playful, toys / pet / snacks. Rounded type, pastel cards, three gift milestones that pop. */
import { block, design, emptyState, provenFooter, reservationNote, STACKS } from "./shared";

export const confetti = design({
  template: "confetti",
  tokens: {
    font: "display",
    fontCustom: STACKS.rounded,
    baseSize: 15,
    text: "#2d2540",
    muted: "#6c6480",
    background: "#fffaf3",
    surface: "#ffffff",
    border: "#f0e3cf",
    accent: "#ff5f4a",
    accentText: "#ffffff",
    sale: "#d63a25",
    success: "#1f8a5b",
    radius: 20,
    buttonRadius: 999,
    imageRadius: 18,
    imageBackground: "#ffe3ea",
    density: "comfortable",
  },
  behavior: { width: 420, mobile: "bottom" },
  header: { title: "Your basket", count: "pill", close: "circle", divider: false, titleStyle: { size: 22, weight: 800 } },
  body: [
    block("announcement", "cheer", {
      name: "Cheer line",
      items: [{ id: "cheer-1", text: "**Great pick!** Arrives Thu–Fri", icon: "sparkle" }],
      mode: "still",
      style: { size: 14, weight: 700, color: "#164f36", align: "left" },
      box: { background: "#c9f0dc", radius: 16, padding: [10, 14, 10, 14], margin: [0, 16, 0, 16] },
    }),
    block("rewards", "rewards", {
      look: "milestones",
      goals: [
        { id: "shipping", amount: 3000, label: "Free ship", icon: "truck", reward: "shipping" },
        { id: "toy", amount: 15000, label: "Toy", icon: "gift", reward: "gift" },
        { id: "box", amount: 20000, label: "Treat box", icon: "star", reward: "gift" },
      ],
      progressText: "**{remaining}** to unlock the next gift",
      doneText: "**Woohoo! All 3 gifts unlocked**",
      showLabels: true,
      barHeight: 10,
      barColor: "#ff5f4a",
      trackColor: "#f6e8d6",
      iconStyle: "filled",
      textStyle: { weight: 700 },
      box: { background: "#ffffff", radius: 20, borderWidth: 2, borderColor: "#f0e3cf", padding: [12, 12, 10, 12], margin: [12, 16, 0, 16] },
    }),
    block("gift", "gift", {
      title: "Your free squeaky toy",
      minAmount: 15000,
      lockedText: "Unlocks in **{remaining}**",
      buttonLabel: "Add free",
      priceLabel: "FREE",
      single: true,
      layout: "list",
      buttonColor: "#2d2540",
      buttonText: "#ffffff",
      box: { background: "#ffe8a3", radius: 20, padding: 12, margin: [12, 16, 0, 16] },
    }),
    block("items", "items", { imageSize: 72, qty: "pill", remove: "x", savingsBadge: "You save {amount}", divider: false, titleStyle: { weight: 800 } }),
    reservationNote("reserve", { text: "Psst: **items aren't reserved** until you check out." }, { background: "#fff1d6", radius: 16 }),
  ],
  footer: provenFooter({
    codeLabel: "Got a code?",
    shippingText: "Free from {goal}",
    checkoutStyle: { size: 17, weight: 800 },
    benefits: [
      ["heart", "Happy-tail guarantee"],
      ["return", "Free returns"],
    ],
  }),
  footerBox: { padding: 18, radius: 24, shadow: "medium", background: "#ffffff" },
  empty: emptyState({ title: "Nothing in here yet!", text: "Treats, toys and chews your buddy will love. Free shipping from {goal}.", button: "Find a treat", titleStyle: { size: 22, weight: 800 } }),
  customCss: `
.elx-line{padding:10px;margin-bottom:10px;border-radius:20px;background:#fff}
.elx-rw__ms.is-done{background:#ffd23f;border-color:#ffd23f;color:#2d2540;animation:elx-pop .5s cubic-bezier(.3,1.6,.5,1)}
@keyframes elx-pop{0%{transform:scale(.6)}100%{transform:scale(1)}}
@media (prefers-reduced-motion:reduce){.elx-rw__ms.is-done{animation:none}}
.elx-footer{border-top:0;border-radius:24px 24px 0 0}
.elx-b--gift .elx-card{background:#fff}
`,
});
