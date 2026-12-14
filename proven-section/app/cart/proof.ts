/**
 * Proof from Echologyx's winning A/B tests, per cart block (industries only,
 * never client names). Shown in the block picker and in Customize.
 */
import type { BlockType } from "../../packages/cart-core/src/types";

export const BLOCK_PROOF: Partial<Record<BlockType, string>> = {
  discount: "Won 7 A/B tests · typical lift +4.1%",
  notice: "As a reservation note: won 12 A/B tests · +3.6%",
  countdown: "As an honest reservation note: won 12 A/B tests · +3.6%",
  gift: "Won 7 A/B tests · typical lift +3.3%",
  rewards: "Won 9 A/B tests · typical lift +3.0%",
  trust: "Trust and benefits: won 9 A/B tests · +2.9%",
  checkout: "Total in the checkout button: +27.2% in a sneaker store test",
};

export const UPSELL_WARNING =
  "In our tests a drawer upsell carousel lost (−2.6%) and removing generic cross-sells won 4 times. One relevant add-on works best.";
