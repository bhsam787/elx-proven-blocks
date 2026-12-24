/**
 * Scopes a merchant's custom CSS to one widget on the storefront: every
 * selector X becomes `[data-ps-widget="CODE"]X, [data-ps-widget="CODE"] X`
 * (the section's root and anything inside it). Inside @media/@supports the
 * rules are scoped the same way; @keyframes and @font-face are kept as they
 * are; @import and anything that could run code is dropped.
 */
import { CUSTOM_CSS_MAX } from "./cssTools";

const stripComments = (css: string) => css.replace(/\/\*[\s\S]*?(\*\/|$)/g, "");

/** The selectors of a list; commas inside brackets (`:is(a, b)`) belong to their selector. */
function splitSelectors(list: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let start = 0;
  for (let index = 0; index < list.length; index++) {
    const char = list[index];
    if (char === "(" || char === "[") depth++;
    else if (char === ")" || char === "]") depth--;
    else if (char === "," && depth <= 0) {
      out.push(list.slice(start, index));
      start = index + 1;
    }
  }
  return [...out, list.slice(start)];
}

function scopeSelector(selector: string, scope: string): string {
  return splitSelectors(selector)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      // The section's own root, written as .ps or :root / :host / &.
      const rest = part.replace(/^(:root|:host|&)\s*/, "");
      if (rest !== part) return rest ? `${scope} ${rest}` : scope;
      // A .ps… class can be on the root itself as well as inside it.
      return part.startsWith(".ps") ? `${scope}${part}, ${scope} ${part}` : `${scope} ${part}`;
    })
    .join(", ");
}

function scopeBlock(css: string, scope: string): string {
  let out = "";
  let index = 0;
  while (index < css.length) {
    const open = css.indexOf("{", index);
    if (open < 0) break;
    const prelude = css.slice(index, open).trim();
    // Find the matching close brace.
    let depth = 1;
    let close = open + 1;
    while (close < css.length && depth > 0) {
      if (css[close] === "{") depth++;
      else if (css[close] === "}") depth--;
      close++;
    }
    const body = css.slice(open + 1, close - 1);
    if (prelude.startsWith("@")) {
      const name = prelude.slice(1).split(/[\s(]/)[0].toLowerCase();
      if (["media", "supports", "container", "layer"].includes(name))
        out += `${prelude}{${scopeBlock(body, scope)}}`;
      else if (["keyframes", "-webkit-keyframes", "font-face"].includes(name))
        out += `${prelude}{${body}}`;
      // Anything else (@import, @page, …) is left out.
    } else if (prelude) {
      out += `${scopeSelector(prelude, scope)}{${body.trim()}}`;
    }
    index = close;
  }
  return out;
}

export function scopeCss(css: string, code: string): string {
  if (!css.trim()) return "";
  const safe = stripComments(css.slice(0, CUSTOM_CSS_MAX))
    .replace(/@import[^;]*;?/gi, "")
    .replace(/expression\s*\(/gi, "")
    .replace(/javascript\s*:/gi, "")
    // Never close the <style> tag it's written into.
    .replace(/</g, "");
  return scopeBlock(safe, `[data-ps-widget="${code.replace(/[^A-Z0-9-]/gi, "")}"]`);
}
