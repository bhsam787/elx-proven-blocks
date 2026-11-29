/** One level of a section, from its root down to what was clicked. */
export interface Layer {
  /** Plain words, e.g. "Main". */
  label: string;
  /** Every element like it, e.g. ".ps-delivery__main". */
  all: string;
}

/** Classes that describe a state, not a part. */
const NOT_A_PART = /^(is-|has-)|--/;

function partClass(element: Element): string | null {
  const classes = [...element.classList].filter((name) => name.startsWith("ps-") && !NOT_A_PART.test(name) && name !== "ps-icon");
  return classes.find((name) => name.includes("__")) ?? classes[0] ?? null;
}

function labelFor(selector: string): string {
  const last = selector.split(" ").pop() ?? selector;
  if (/^\.ps-[a-z0-9-]+$/.test(last) && !last.includes("__")) return last === ".ps-icon" ? "Icon" : "Whole section";
  const words = last.replace(/^\.ps-[a-z0-9-]+?__/, "").replace(/^\./, "").replace(/[-_]+/g, " ");
  if (words === "img") return "Image";
  if (words === "svg") return "Icon";
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** The layers from the section's root down to `clicked`. */
export function layersOf(clicked: Element): Layer[] {
  const target = clicked instanceof SVGElement ? (clicked.closest("svg") ?? clicked) : clicked;
  const root = target.closest(".ps");
  if (!root) return [];
  const chain: Element[] = [];
  for (let element: Element | null = target; element; element = element.parentElement) {
    chain.unshift(element);
    if (element === root) break;
  }
  const layers: Layer[] = [];
  let lastClass: string | null = null;
  chain.forEach((element, index) => {
    const own = partClass(element);
    const isTarget = index === chain.length - 1;
    let all: string | null = null;
    if (own && own !== lastClass) all = `.${own}`;
    else if (isTarget && !own && lastClass) all = `.${lastClass} ${element.tagName.toLowerCase()}`;
    if (!all) return;
    if (own) lastClass = own;
    layers.push({ label: labelFor(all), all });
  });
  return layers;
}

export function countMatches(root: ParentNode, selector: string): number {
  try {
    return root.querySelectorAll(selector).length;
  } catch {
    return 0;
  }
}
