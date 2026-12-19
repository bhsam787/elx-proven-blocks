/** Small DOM helpers: escaping, image URLs, a keyed morph (no flicker on re-render), colours. */

const ESC: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const esc = (value: unknown) => String(value ?? "").replace(/[&<>"']/g, (c) => ESC[c]);

/** Shopify CDN image at a width (other URLs unchanged). */
export function sized(url: string | null | undefined, width: number): string {
  if (!url) return "";
  let out = url.startsWith("//") ? `https:${url}` : url;
  if (/cdn\.shopify\.com|\/cdn\/shop\//.test(out) && !/[?&]width=/.test(out)) out += `${out.includes("?") ? "&" : "?"}width=${width}`;
  return out;
}

const sameNode = (a: Node, b: Node) =>
  a.nodeType === b.nodeType &&
  a.nodeName === b.nodeName &&
  (a.nodeType !== 1 || (a as Element).getAttribute("data-k") === (b as Element).getAttribute("data-k"));

/**
 * Updates `from` in place to match `to` (same tag): attributes, form state and
 * children by position (elements with a different `data-k` are replaced).
 * Elements that stay keep focus, scroll and loaded images.
 */
export function morph(from: Element, to: Element) {
  for (const { name } of [...from.attributes]) if (!to.hasAttribute(name)) from.removeAttribute(name);
  for (const { name, value } of [...to.attributes]) if (from.getAttribute(name) !== value) from.setAttribute(name, value);
  const a = [...from.childNodes];
  const b = [...to.childNodes];
  b.forEach((node, i) => {
    const old = a[i];
    if (!old) from.appendChild(node);
    else if (!sameNode(old, node)) from.replaceChild(node, old);
    else if (node.nodeType === 1) morph(old as Element, node as Element);
    else if (old.nodeValue !== node.nodeValue) old.nodeValue = node.nodeValue;
  });
  for (let i = b.length; i < a.length; i++) a[i].remove();
  if (from instanceof HTMLInputElement) {
    from.checked = to.hasAttribute("checked");
    from.disabled = to.hasAttribute("disabled");
  } else if (from instanceof HTMLSelectElement) {
    const selected = to.querySelector("option[selected]") as HTMLOptionElement | null;
    if (selected) from.value = selected.value;
  }
}

/** Parses #rgb, #rrggbb and rgb()/rgba() into [r, g, b] (0–255), or null. */
export function rgb(color: string | undefined | null): [number, number, number] | null {
  const value = String(color || "").trim();
  let m = value.match(/^#([0-9a-f]{3,8})$/i);
  if (m) {
    const hex = m[1].length < 6 ? m[1].slice(0, 3).replace(/./g, "$&$&") : m[1].slice(0, 6);
    return [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
  }
  m = value.match(/^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

/** Relative luminance 0 (black) … 1 (white); null when the colour can't be read. */
export function luminance(color: string | undefined | null): number | null {
  const c = rgb(color);
  if (!c) return null;
  const [r, g, b] = c.map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Scopes merchant CSS to `scope` (selectors prefixed; @media/@supports/@container kept; @import and the like dropped). */
export function scopeCss(css: string | undefined, scope: string): string {
  const source = String(css || "")
    .slice(0, 20000)
    .replace(/\/\*[\s\S]*?(\*\/|$)/g, "")
    .replace(/@import[^;]*;?/gi, "")
    .replace(/expression\s*\(|javascript\s*:|</gi, "");
  const block = (text: string): string => {
    let out = "";
    let i = 0;
    while (i < text.length) {
      const open = text.indexOf("{", i);
      if (open < 0) break;
      const prelude = text.slice(i, open).trim();
      let depth = 1;
      let close = open + 1;
      while (close < text.length && depth) {
        if (text[close] === "{") depth++;
        else if (text[close] === "}") depth--;
        close++;
      }
      const body = text.slice(open + 1, close - 1);
      if (prelude.startsWith("@")) {
        const name = prelude.slice(1).split(/[\s(]/)[0].toLowerCase();
        if (/^(media|supports|container|layer)$/.test(name)) out += `${prelude}{${block(body)}}`;
        else if (/keyframes$/.test(name)) out += `${prelude}{${body}}`;
      } else if (prelude) {
        out += `${prelude
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
          .map((s) => (/^(:root|:host|&)/.test(s) ? `${scope}${s.replace(/^(:root|:host|&)/, "")}` : s.startsWith(".elx-bd") ? `${scope}${s}, ${scope} ${s}` : `${scope} ${s}`))
          .join(",")}{${body}}`;
      }
      i = close;
    }
    return out;
  };
  return source.trim() ? block(source) : "";
}
