/** "Start on canvas": the proven footer with a free-form canvas area on top (promo hero + rewards card). */
import { canvasStarter } from "../canvas";
import { block, design, provenFooter, reservationNote } from "./shared";

export function canvasStart() {
  return design({
    template: "canvas",
    tokens: {},
    header: { title: "Your cart", count: "pill" },
    body: [
      // Feeds {remaining} / {goal} in the canvas texts; show it from the layer list if wanted.
      block("rewards", "rewards", { hidden: true, goals: [{ id: "shipping", amount: 15000, label: "Free shipping", icon: "truck", reward: "shipping" }] }),
      ...canvasStarter(),
      block("items", "items", { imageSize: 80, qty: "stepper", remove: "text", savingsBadge: "" }),
      reservationNote(),
    ],
    footer: provenFooter({}),
  });
}
