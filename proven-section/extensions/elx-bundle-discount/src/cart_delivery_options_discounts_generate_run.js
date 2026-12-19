import { bundleDiscounts, hasClass } from "./shared";

/** Free shipping (every delivery group) when a reached tier has "free shipping". */
export function cartDeliveryOptionsDiscountsGenerateRun(input) {
  if (!hasClass(input, "SHIPPING")) return { operations: [] };
  const groups = (input.cart && input.cart.deliveryGroups) || [];
  if (!groups.length) return { operations: [] };
  const discounts = bundleDiscounts(input);
  let free = null;
  for (let d = 0; d < discounts.length && !free; d++) if (discounts[d].freeShipping) free = discounts[d];
  if (!free) return { operations: [] };
  const targets = [];
  for (let g = 0; g < groups.length; g++) targets.push({ deliveryGroup: { id: groups[g].id } });
  return {
    operations: [
      {
        deliveryDiscountsAdd: {
          candidates: [{ message: free.message, targets, value: { percentage: { value: 100 } } }],
          selectionStrategy: "ALL",
        },
      },
    ],
  };
}
