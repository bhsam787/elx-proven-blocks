import type { StyleKey } from "./design";

/** Which part field a colour property maps to. */
const PROPS: [keyof CSSStyleDeclaration, StyleKey][] = [
  ["backgroundColor", "bg"],
  ["borderTopColor", "bc"],
  ["borderBottomColor", "bc"],
  ["color", "color"],
];
const PROBE = "rgb(1, 2, 3)";
/** Radius variables are probed with a length; they map to the part's Corner radius. */
const RADIUS_PROBE = "7.13px";
const isRadius = (name: string) => /radius$|-r$/.test(name);

/** A Whole-section variable that paints one part only: its control moves into that part. */
export interface OwnedVar {
  /** The custom property, e.g. "--ps-line". */
  name: string;
  /** The part field it stands for (its own field is left out). */
  key: StyleKey;
  /** The part's class (without the dot). */
  part: string;
}

/**
 * Which part each Whole-section variable paints on its own (user, 2026-12-26: border
 * width on the card but its colour in Whole section is "very conflicting"). Each
 * variable is set to a test value for a moment (same task, transitions paused, so
 * nothing is painted). A variable that then changes ONE part only belongs to that
 * part: the editor shows its Whole-section control inside that part, next to the
 * part's own fields, and no longer under Whole section. A variable that changes
 * several parts (Text paints titles and texts) stays under Whole section.
 */
export function varOwners(root: HTMLElement, partOf: (element: Element) => string | null | undefined, vars: string[]): Record<string, OwnedVar> {
  const view = root.ownerDocument.defaultView;
  if (!view) return {};
  const elements = [root, ...root.querySelectorAll("*")]
    .map((element) => ({ element, part: partOf(element) }))
    .filter((item): item is { element: Element; part: string } => Boolean(item.part));
  const owners: Record<string, OwnedVar> = {};
  // Transitions would report the old value and animate the probe: off while it runs.
  const still = root.ownerDocument.createElement("style");
  still.textContent = "*,*::before,*::after{transition:none!important;animation-play-state:paused!important}";
  // In a shadow root (bundle "Bundle only" preview) the style must go inside it.
  const host = root.getRootNode();
  (host instanceof ShadowRoot ? host : root.ownerDocument.head).appendChild(still);
  for (const name of vars) {
    const before = root.style.getPropertyValue(name);
    const priority = root.style.getPropertyPriority(name);
    const radius = isRadius(name);
    root.style.setProperty(name, radius ? RADIUS_PROBE : PROBE, "important");
    const reached = new Map<StyleKey, Set<string>>();
    const hit = (key: StyleKey, part: string) => {
      if (!reached.has(key)) reached.set(key, new Set());
      reached.get(key)!.add(part);
    };
    for (const { element, part } of elements) {
      const style = view.getComputedStyle(element);
      if (radius) {
        if (style.borderTopLeftRadius === RADIUS_PROBE || style.borderBottomRightRadius === RADIUS_PROBE) hit("radius", part);
        continue;
      }
      for (const [prop, key] of PROPS) {
        if (String(style[prop]) !== PROBE) continue;
        // A border colour only counts where there is a border (it follows the text colour otherwise).
        if (key === "bc" && parseFloat(prop === "borderTopColor" ? style.borderTopWidth : style.borderBottomWidth) <= 0) continue;
        hit(key, part);
      }
    }
    if (before) root.style.setProperty(name, before, priority);
    else root.style.removeProperty(name);
    // One owner per variable: everything it paints must be on one single part.
    const parts = new Set([...reached.values()].flatMap((set) => [...set]));
    if (parts.size !== 1) continue;
    const [part] = parts;
    const key = (["bg", "radius", "color", "bc"] as StyleKey[]).find((item) => reached.has(item))!;
    owners[name] = { name, key, part };
  }
  view.getComputedStyle(root).color; // settle the restored values before transitions come back
  still.remove();
  return owners;
}

/**
 * Keeps each variable with the part it was first found on while the merchant edits
 * (switching a border off must not make its colour jump back to Whole section).
 * Start from {} again for another layout.
 */
export function stickyOwners(previous: Record<string, OwnedVar>, found: Record<string, OwnedVar>, present: Set<string>): Record<string, OwnedVar> {
  const next: Record<string, OwnedVar> = {};
  for (const [name, owner] of Object.entries(previous)) if (present.has(owner.part)) next[name] = owner;
  for (const [name, owner] of Object.entries(found)) if (!next[name]) next[name] = owner;
  return next;
}
