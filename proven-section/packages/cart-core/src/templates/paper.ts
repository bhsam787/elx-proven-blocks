/** 01 Paper: minimal, any store. Ink on white, hairlines, a 2px shipping line under the header. */
import { block, design, emptyState, provenFooter, reservationNote, STACKS } from "./shared";

export const paper = design({
  template: "paper",
  tokens: {
    font: "display",
    fontCustom: STACKS.inter,
    baseSize: 14,
    text: "#111111",
    muted: "#6b6b6b",
    background: "#ffffff",
    surface: "#f5f5f5",
    border: "#e8e8e8",
    accent: "#111111",
    accentText: "#ffffff",
    sale: "#111111",
    success: "#1d7a4a",
    radius: 4,
    buttonRadius: 4,
    imageRadius: 2,
    imageBackground: "#f3f3f1",
    density: "airy",
  },
  behavior: { width: 420 },
  header: { title: "Cart", count: "text", countText: "{count}", close: "text", closeText: "Close", divider: false, titleStyle: { size: 16, weight: 600 } },
  body: [
    block("rewards", "rewards", {
      name: "Shipping line",
      look: "bar",
      goals: [{ id: "shipping", amount: 15000, label: "Free shipping", icon: "truck", reward: "shipping" }],
      progressText: "Add **{remaining}** for free shipping",
      doneText: "Free shipping on this order",
      showLabels: false,
      barHeight: 2,
      barColor: "#111111",
      trackColor: "#eeeeee",
      textStyle: { size: 13, color: "#6b6b6b", align: "left" },
    }),
    block("items", "items", { imageSize: 84, qty: "stepper", remove: "text", removeText: "Remove", savingsBadge: "", divider: true }),
    reservationNote("reserve", { icon: "none" }, { background: "", padding: 0 }),
    block("addon", "addon", { title: "Add a cotton tote", text: "", icon: "none", control: "button", priceText: "+{amount}" }),
  ],
  footer: provenFooter({
    codeLabel: "Discount code",
    shippingText: "Free from {goal}",
    benefits: [
      ["return", "Free returns for 30 days"],
      ["truck", "Ships in 1–2 days"],
    ],
    checkoutHeight: 54,
  }),
  empty: emptyState({
    title: "Your cart is empty",
    text: "Free shipping from {goal}. Free returns for 30 days.",
    button: "Shop new arrivals",
    variant: "outline",
    extra: [block("button", "empty-continue", { label: "Continue shopping", action: "close", variant: "text" })],
  }),
  // The bar sits flush under the header as a single 2px line; the message reads above it.
  customCss: `
.elx-body>.elx-b--rewards{padding-top:0}
.elx-b--rewards .elx-rw{display:flex;flex-direction:column-reverse;gap:14px}
.elx-b--rewards [role=progressbar]{margin:0 calc(var(--elx-pad) * -1)}
.elx-b--rewards .elx-rw__track{border-radius:0}
.elx-b--rewards .elx-rw__text{margin:0;text-align:left}
`,
});
