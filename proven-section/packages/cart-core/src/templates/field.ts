/** 09 Field: utilitarian, outdoor & tactical / tools. Packing-list rows, mono SKUs and sums, very dense. */
import { block, design, emptyState, provenFooter, reservationNote, STACKS } from "./shared";

const OLIVE = "#3f4a1f";

export const field = design({
  template: "field",
  tokens: {
    font: "display",
    fontCustom: STACKS.inter,
    baseSize: 13,
    text: "#1a1c14",
    muted: "#5c5f4f",
    background: "#f6f4ec",
    surface: "#e9e5d5",
    border: "#d6d1bd",
    accent: OLIVE,
    accentText: "#f6f4ec",
    sale: "#a3361f",
    success: "#3c6b2a",
    radius: 2,
    buttonRadius: 2,
    imageRadius: 2,
    imageBackground: "#e2dcc6",
    density: "compact",
  },
  behavior: { width: 440, animation: "slide" },
  header: {
    title: "Cart",
    count: "text",
    countText: "[{count}]",
    close: "plain",
    divider: false,
    titleStyle: { size: 22, weight: 600, transform: "uppercase", letterSpacing: 1, color: "#f6f4ec" },
    box: { background: "#1a1c14" },
  },
  body: [
    block("rewards", "rewards", {
      name: "Shipping costs",
      look: "bar",
      goals: [{ id: "shipping", amount: 9900, label: "Free shipping", icon: "truck", reward: "shipping" }],
      progressText: "SHIPPING DE 4,95 € · FREE FROM {goal} · **{remaining} TO GO**",
      doneText: "SHIPPING DE · **FREE**",
      showLabels: false,
      barHeight: 3,
      barColor: OLIVE,
      textStyle: { font: "mono", size: 11, align: "left" },
      box: { borderWidth: 1, borderColor: "#d6d1bd", padding: [8, 10, 8, 10], margin: [10, 12, 0, 12] },
    }),
    block("items", "items", {
      imageSize: 44,
      qty: "boxed",
      remove: "x",
      savingsBadge: "",
      showVendor: false,
      pricePosition: "below",
      divider: true,
      showUnitPrice: true,
      titleStyle: { size: 13, weight: 600 },
      variantStyle: { font: "mono", size: 11 },
    }),
    block("addon", "priority", {
      name: "Priority processing",
      title: "Priority processing",
      text: "Packed today, not tomorrow",
      icon: "none",
      control: "checkbox",
      priceText: "+{amount}",
      box: { background: "#e9e5d5", radius: 2 },
    }),
    reservationNote("reserve", { text: "**Stock is not reserved** until checkout." }, { background: "", borderWidth: 1, borderColor: "#d6d1bd", radius: 2 }),
  ],
  footer: provenFooter({
    codeLabel: "DISCOUNT CODE",
    shippingLabel: "",
    shippingText: "",
    subtotal: true,
    checkoutLabel: "Secure checkout · {total}",
    checkoutHeight: 52,
    checkoutStyle: { size: 18, weight: 600, transform: "uppercase", letterSpacing: 1 },
    benefits: [
      ["clock", "ORDER BY 14:00 · SHIPS TODAY"],
      ["truck", "DHL 1–2 DAYS"],
    ],
    totalsStyle: { label: { font: "mono", size: 12, transform: "uppercase" }, value: { font: "mono", size: 12, weight: 600 } },
  }),
  footerBox: { padding: 14, borderWidth: 0 },
  empty: emptyState({ title: "CART EMPTY", text: "Free shipping in Germany from 99 €. Orders by 14:00 ship today.", button: "Browse gear", titleStyle: { transform: "uppercase", letterSpacing: 1 } }),
  customCss: `
.elx-header__title,.elx-checkout,.elx-text--heading{font-family:${STACKS.oswald}}
.elx-count--text{font-family:${STACKS.plexMono};color:#b9b59f}
.elx-close{color:#f6f4ec}
.elx-close:hover{background:rgba(255,255,255,.08)}
.elx-line{padding:9px 0;gap:10px}
.elx-line__price,.elx-tot__row,.elx-trust--inline,.elx-addon__price,.elx-line__unit{font-family:${STACKS.plexMono}}
.elx-qty__value{min-width:34px;height:26px;line-height:24px;border:1px solid #1a1c14;background:#f6f4ec;font-family:${STACKS.plexMono};font-size:12px}
.elx-qty--boxed .elx-qty__btn{width:28px;height:28px}
.elx-footer{border-top:2px solid #1a1c14}
.elx-toggle{font-family:${STACKS.plexMono};font-size:12px;letter-spacing:.04em}
.elx-trust--inline{font-size:11px;color:#5c5f4f}
`,
});
