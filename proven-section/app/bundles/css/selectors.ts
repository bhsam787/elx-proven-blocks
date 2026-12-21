/**
 * Click-to-select for the bundle's CSS studio: from the element clicked in the
 * preview up to the bundle, the parts worth styling, each with a selector for
 * every one like it ("All alike") and one for only this pack / item ("This one
 * only", by the widget's `data-part`).
 */
import { bundlePartClass, bundlePartInfo } from "../style";

export interface Layer {
  label: string;
  all: string;
  one: string | null;
}

const attr = (name: string, value: string) => `[${name}="${value.replace(/["\\]/g, "\\$&")}"]`;

/** The layers from the bundle root down to `clicked`. */
export function layersOf(clicked: Element): Layer[] {
  const target = clicked.tagName.toLowerCase() === "path" ? (clicked.closest("svg") ?? clicked) : clicked;
  const chain: Element[] = [];
  for (let element: Element | null = target; element; element = element.parentElement) {
    chain.unshift(element);
    if (element.classList.contains("elx-bd")) break;
  }
  if (!chain[0]?.classList.contains("elx-bd")) return [];
  const layers: Layer[] = [{ label: "Whole bundle", all: ".elx-bd", one: null }];
  let last: string | null = null;
  chain.slice(1).forEach((element, index, list) => {
    const own = bundlePartClass(element);
    const isTarget = index === list.length - 1;
    let all: string | null = null;
    if (own && own !== last) all = `.${own}`;
    else if (isTarget && !own && last) all = `.${last} ${element.tagName.toLowerCase()}`;
    if (!all) return;
    if (own) last = own;
    // "This one only": the nearest pack / item / step with its own id.
    const holder = element.closest<HTMLElement>("[data-part]");
    const id = holder?.dataset.part;
    const one = id && holder ? (holder === element ? `${all}${attr("data-part", id)}` : `${attr("data-part", id)} ${all}`) : null;
    layers.push({ label: own ? bundlePartInfo(`.${own}`).label : element.tagName === "svg" ? "Icon" : element.tagName.toLowerCase(), all, one });
  });
  return layers;
}

export function countMatches(root: ParentNode, selector: string): number {
  try {
    return root.querySelectorAll(`.elx-bd ${selector}, ${selector}.elx-bd`).length;
  } catch {
    return 0;
  }
}
