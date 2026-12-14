/**
 * Click-to-select for the drawer's CSS studio: from the element clicked in
 * the preview (inside the drawer's shadow root) up to the drawer, the parts
 * worth styling, each with a selector for every one like it ("All alike")
 * and one for only this block or layer ("Just this").
 */

export interface Layer {
  /** Plain words, e.g. "Card title". */
  label: string;
  /** Every element like it, e.g. ".elx-card__title". */
  all: string;
  /** Only the one in this block / this canvas layer, when it can be told apart. */
  one: string | null;
}

/** Classes that describe a state or a helper, not a part. */
const NOT_A_PART = /^elx-(icon|sr|spinner)$|^(is-|has-)|--/;

function partClass(element: Element): string | null {
  const classes = [...element.classList].filter((name) => name.startsWith("elx-") && !NOT_A_PART.test(name));
  return classes.find((name) => name.includes("__")) ?? classes[0] ?? null;
}

const LABELS: Record<string, string> = {
  b: "Block",
  ann: "Announcement",
  rw: "Rewards",
  cv: "Canvas",
  btn: "Button",
  cards: "Product cards",
  card: "Card",
};

function labelFor(className: string): string {
  const [block, element] = className.replace(/^elx-/, "").split("__");
  const head = LABELS[block] ?? block.replace(/[-_]+/g, " ");
  const words = element ? `${head} ${element.replace(/[-_]+/g, " ")}` : head;
  return words.charAt(0).toUpperCase() + words.slice(1);
}

const attr = (name: string, value: string) => `[${name}="${value.replace(/["\\]/g, "\\$&")}"]`;

/** The layers from the drawer root down to `clicked`. `layerName` names canvas layers. */
export function layersOf(clicked: Element, layerName?: (id: string) => string | undefined): Layer[] {
  const target = clicked instanceof SVGElement ? (clicked.closest("svg") ?? clicked) : clicked;
  const chain: Element[] = [];
  for (let element: Element | null = target; element; element = element.parentElement) {
    chain.unshift(element);
    if (element.classList.contains("elx")) break;
  }
  const layers: Layer[] = [];
  let lastClass: string | null = null;
  chain.forEach((element, index) => {
    const blockId = element.closest<HTMLElement>("[data-elx-block]")?.dataset.elxBlock;
    const scope = blockId ? `${attr("data-elx-block", blockId)} ` : "";
    const layerId = element instanceof HTMLElement ? element.dataset.elxLayer : undefined;
    if (layerId) {
      // A canvas layer: its own id is the selector.
      const selector = attr("data-elx-layer", layerId);
      layers.push({ label: `Layer: ${layerName?.(layerId) ?? layerId}`, all: selector, one: null });
      lastClass = null;
      return;
    }
    const own = partClass(element);
    const isTarget = index === chain.length - 1;
    let all: string | null = null;
    if (own && own !== lastClass) all = `.${own}`;
    else if (isTarget && !own && lastClass) all = `.${lastClass} ${element.tagName.toLowerCase()}`;
    if (!all) return;
    if (own) lastClass = own;
    const isBlockRoot = element instanceof HTMLElement && element.dataset.elxBlock !== undefined;
    layers.push({
      label: own ? labelFor(own) : element.tagName === "svg" ? "Icon" : element.tagName.toLowerCase(),
      all,
      one: isBlockRoot && blockId ? attr("data-elx-block", blockId) : scope ? `${scope}${all}` : null,
    });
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
