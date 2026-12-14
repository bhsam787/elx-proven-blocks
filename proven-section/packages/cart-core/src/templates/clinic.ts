/** 06 Clinic: clinical / health. Label-like rows with unit prices, a guarantee seal, tabular numbers. */
import { block, design, emptyState, provenFooter, reservationNote, STACKS } from "./shared";

const TEAL = "#0e6e6a";

export const clinic = design({
  template: "clinic",
  tokens: {
    font: "display",
    fontCustom: STACKS.humanist,
    baseSize: 14,
    text: "#14262b",
    muted: "#56676c",
    background: "#ffffff",
    surface: "#f2f7f7",
    border: "#dce6e7",
    accent: TEAL,
    accentText: "#ffffff",
    sale: "#b23b2e",
    success: "#1d7a4a",
    radius: 8,
    buttonRadius: 8,
    imageRadius: 6,
    imageBackground: "#eef4f5",
    density: "compact",
  },
  behavior: { width: 420 },
  header: { title: "Cart", count: "text", countText: "({count} items)", close: "plain", divider: true, titleStyle: { size: 19, weight: 700 } },
  body: [
    block("rewards", "rewards", {
      name: "Shipping row",
      look: "bar",
      goals: [{ id: "shipping", amount: 3900, label: "Free shipping", icon: "truck", reward: "shipping" }],
      progressText: "Free shipping in Germany from {goal}: **{remaining}** to go",
      doneText: "Free shipping in Germany: **reached**",
      note: "Otherwise 4,95 € within Germany",
      showLabels: false,
      barHeight: 4,
      barColor: TEAL,
      textStyle: { align: "left", size: 13 },
      box: { background: "#f2f7f7", radius: 8, padding: [10, 12, 10, 12], margin: [0, 12, 0, 12] },
    }),
    block("items", "items", {
      imageSize: 72,
      qty: "stepper",
      remove: "text",
      savingsBadge: "Save {amount}",
      showUnitPrice: true,
      showProperties: true,
      divider: true,
      titleStyle: { weight: 700, size: 15 },
    }),
    block("trust", "guarantee", {
      name: "Guarantee seal",
      items: [{ id: "g1", icon: "shield", title: "30-day money-back guarantee", text: "✓ Opened packs too   ✓ Refund in 3 days" }],
      layout: "list",
      dividers: false,
      iconColor: TEAL,
      titleStyle: { weight: 700, size: 14 },
      box: { borderWidth: 1, borderColor: "#dce6e7", radius: 8, padding: 12, background: "#fbfdfd" },
    }),
    block("notice", "made-in", { icon: "info", text: "Made in Germany · lab-tested every batch", linkLabel: "Details", popover: "Every batch is tested by an independent lab in Germany. Certificates are on each product page." }),
    reservationNote("reserve", {}, { background: "#f2f7f7" }),
  ],
  footer: provenFooter({
    codeLabel: "Discount code",
    shippingLabel: "Delivery Mon–Tue · DHL",
    shippingText: "Free from {goal}",
    checkoutLabel: "Secure checkout · {total}",
    checkoutIcon: "lock",
    checkoutHeight: 54,
    benefits: [
      ["info", "incl. VAT"],
      ["chat", "Pharmacist support Mon–Fri"],
    ],
  }),
  empty: emptyState({ title: "Your cart is empty", text: "Free shipping in Germany from 39 €. 30-day money-back guarantee.", button: "Browse products" }),
  customCss: `
.elx{font-variant-numeric:tabular-nums}
.elx-line__unit{display:inline-block;margin-top:4px;padding:2px 6px;border-radius:4px;background:#f2f7f7;color:#14262b;font-size:11px}
[data-elx-block="guarantee"] .elx-trust__icon{width:44px;height:44px;border:2px solid ${TEAL};border-radius:50%;align-items:center;justify-content:center}
[data-elx-block="guarantee"] .elx-trust__sub{color:#14262b}
.elx-rw__text{margin-bottom:6px}
.elx-rw__note{text-align:left;margin-top:6px}
`,
});
