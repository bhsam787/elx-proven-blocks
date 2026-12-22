/** What ELX says beside the bundle preview when a setting changes: the setting, plus our test result where we have one. */
import type { GuideLine } from "../components/ElxGuide";
import { PROOF } from "./lib";

const RULES: [RegExp, string, string?][] = [
  [/^design:layout/, "Layout", PROOF.cards],
  [/^design:saving/, "How the saving shows", PROOF.savingMoney],
  [/^design:(unit|unitLabel)/, "Price per item", PROOF.unitPrice],
  [/^design:upgrade/, "The small step up", PROOF.upward],
  [/^design:total/, "Total line", PROOF.total],
  [/^design:compare/, "Crossed-out price"],
  [/^design:images/, "Photos"],
  [/^design:(button|buttonLabel)/, "Add to cart button"],
  [/^design:(accent|text|bg|card|selected|border|radius)/, "Colours"],
  [/^design:css/, "Custom CSS"],
  [/^tier:[^:]+:badge/, "Badge", PROOF.badge],
  [/^tier:[^:]+:ship/, "Free shipping", PROOF.freeShipping],
  [/^tier:[^:]+:gift/, "Free gift", PROOF.gift],
  [/^tier:[^:]+:(qty|deal)/, "Pack and price"],
  [/^tier:[^:]+:(title|subtitle)/, "Pack text"],
  [/^tier:[^:]+:image/, "Pack photo"],
  [/^set:deal|^item:/, "The set", PROOF.setInline],
  [/^bxgy:/, "Buy X get Y", PROOF.secondItem],
  [/^step:/, "Box step", PROOF.boxProgress],
  [/^addons/, "Add-ons", PROOF.addons],
  [/^copy:/, "Words"],
  [/^tr:/, "Translation"],
];

let seq = 0;

/** A guide line for an editor change key ("design:layout", "tier:t2:badge"…); null = say nothing. */
export function bundleLine(key: string | undefined, last: GuideLine | null): GuideLine | null {
  if (!key) return null;
  // Design tab parts: "style:<part>:<setting>|Pack name · Text size".
  if (key.startsWith("style:")) {
    const text = key.split("|")[1] || "Design";
    if (last && last.text === text) return last;
    return { id: ++seq, caption: "Design", text, pose: "point" };
  }
  const rule = RULES.find(([pattern]) => pattern.test(key));
  if (!rule) return null;
  const [, text, proof] = rule;
  // Typing in the same field updates the bubble in place.
  if (last && last.text === text) return last;
  return { id: ++seq, caption: proof ? "Proven in our tests" : "You changed", text: proof ? `${text}: ${proof}` : text, pose: proof ? "celebrate" : "point" };
}
