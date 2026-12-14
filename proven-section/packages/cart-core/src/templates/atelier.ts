/** 03 Atelier: editorial / luxury. Garamond on ivory, wide images, no bars, badges or icons. */
import { block, design, emptyState, provenFooter, reservationNote, STACKS } from "./shared";

export const atelier = design({
  template: "atelier",
  tokens: {
    font: "display",
    fontCustom: STACKS.inter,
    headingFont: "serif",
    baseSize: 14,
    text: "#2b211b",
    muted: "#7a6c62",
    background: "#faf7f2",
    surface: "#f2ece3",
    border: "#e6ddd0",
    accent: "#2b211b",
    accentText: "#faf7f2",
    sale: "#2b211b",
    success: "#4d6b4f",
    radius: 0,
    buttonRadius: 0,
    imageRadius: 0,
    imageBackground: "#efe7da",
    density: "airy",
  },
  behavior: { width: 440, overlay: "rgba(43,33,27,0.35)", overlayBlur: 2 },
  header: {
    title: "Your selection",
    count: "none",
    align: "center",
    subtitle: "{count} pieces",
    close: "plain",
    divider: true,
    titleStyle: { size: 26, weight: 500 },
    subtitleStyle: { size: 12, letterSpacing: 0.6 },
  },
  body: [
    block("items", "items", {
      imageSize: 120,
      imageRatio: 0.8,
      qty: "minimal",
      remove: "text",
      removeText: "Remove",
      savingsBadge: "",
      pricePosition: "below",
      divider: true,
      titleStyle: { size: 21, weight: 500, font: "serif" },
      variantStyle: { size: 12, letterSpacing: 0.3 },
    }),
    reservationNote("reserve", { icon: "none", text: "Pieces in your cart aren't reserved until you check out." }, { background: "", padding: 0 }),
    block("addon", "giftwrap", { title: "Gift wrap with a handwritten card", text: "", icon: "none", control: "checkbox", priceText: "{amount}" }),
    block("text", "shipping-line", {
      name: "Shipping sentence",
      text: "Complimentary shipping on your order.",
      variant: "body",
      style: { font: "serif", italic: true, size: 17, align: "center", color: "#7a6c62" },
    }),
  ],
  footer: provenFooter({
    codeLabel: "Add a code",
    shippingLabel: "",
    shippingText: "",
    subtotal: true,
    checkoutLabel: "Proceed to checkout · {total}",
    checkoutHeight: 54,
    checkoutStyle: { size: 12, weight: 500, transform: "uppercase", letterSpacing: 2.6 },
    benefits: [
      ["return", "Complimentary returns, 30 days"],
      ["heart", "Lifetime care"],
    ],
    totalsStyle: { label: { transform: "uppercase", letterSpacing: 0.8, size: 13 }, value: { font: "serif", size: 22 } },
  }),
  footerBox: { padding: [22, 28, 24, 28] },
  empty: emptyState({ title: "Your selection is empty", text: "Discover the collection. Complimentary shipping and returns.", button: "Discover", variant: "outline", titleStyle: { font: "serif", size: 26, weight: 500 } }),
  customCss: `
.elx-header__title,.elx-text--heading{font-family:${STACKS.garamond}}
.elx-line__title,.elx-tot__row span:last-child{font-family:${STACKS.garamond}}
.elx-line{gap:18px;padding:22px 0}
.elx-line__variant{font-weight:300}
.elx-addon{border-left:0;border-right:0;border-radius:0;padding:14px 0}
.elx-checkout{background:transparent;color:#2b211b;border:1px solid #2b211b;transition:background .25s,color .25s}
.elx-checkout:hover{background:#2b211b;color:#faf7f2;opacity:1}
.elx-trust--inline{font-size:11px;letter-spacing:.02em}
.elx-toggle>.elx-icon:first-child{display:none}
.elx-notice{justify-content:center;font-size:12px;font-style:italic}
.elx-b--text .elx-text{font-family:${STACKS.garamond}}
`,
});
