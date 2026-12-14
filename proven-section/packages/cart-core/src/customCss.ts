/**
 * The merchant's own CSS for the cart drawer. It lives inside the drawer's
 * shadow root, so theme CSS can't reach in and this CSS can't reach out;
 * here it is only made safe and made to win:
 *
 * - nothing that loads other files or runs code (@import, expression(),
 *   javascript:, -moz-binding, behavior), no "<" (it can't close <style>);
 * - `:root`, `html` and `body` mean the drawer itself (`:host`);
 * - every declaration gets !important, so it beats the inline styles the
 *   editor's settings produce (not inside @keyframes / @font-face, where
 *   browsers ignore !important).
 *
 * Cleaning twice gives the same CSS (compile, then the storefront again).
 */

/** Longest custom CSS a drawer may have (it travels in the `proven.cart` metafield). */
export const CART_CSS_MAX = 20_000;

/** Safety bound: cleaned CSS is longer than what was typed (every !important). */
const CLEAN_LIMIT = CART_CSS_MAX * 4;

const BLOCKED_AT_RULES: [RegExp, string][] = [
  [/@import\b[^;{}]*;?/gi, "/* blocked */"],
  // An escaped at-rule name ("@\\69mport") is read as @import by browsers.
  [/@\\[^;{}]*;?/g, "/* blocked */"],
];

const BLOCKED: [RegExp, string][] = [
  [/expression\s*\(/gi, "/* blocked */("],
  [/javascript\s*:/gi, "blocked:"],
  [/-moz-binding\s*:/gi, "/* blocked */:"],
  // Not scroll-behavior / overscroll-behavior.
  [/(^|[;{\s])behavior\s*:/gi, "$1/* blocked */:"],
];

const STRING = /"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g;
// eslint-disable-next-line no-control-regex -- NUL marks a placeholder.
const PLACEHOLDER = /\u0000(\d+)\u0000/g;

/** The merchant's CSS, safe to put into the drawer's shadow root. */
export function cleanCartCss(css: string | undefined | null): string {
  if (!css) return "";
  const strings: string[] = [];
  let clean = css
    .slice(0, CLEAN_LIMIT)
    // eslint-disable-next-line no-control-regex -- NUL is our placeholder marker.
    .replace(/\u0000/g, "")
    .replace(/</g, "\\3C ")
    .replace(STRING, (match) => `\u0000${strings.push(match) - 1}\u0000`);
  for (const [pattern, replacement] of BLOCKED_AT_RULES) clean = clean.replace(pattern, replacement);
  clean = clean.replace(PLACEHOLDER, (_, index: string) => strings[+index]);
  for (const [pattern, replacement] of BLOCKED) clean = clean.replace(pattern, replacement);
  return withPriority(hostSelectors(clean));
}

/**
 * `:root`, `html`, `body` (alone or starting a selector) become `:host`, the
 * drawer's shadow host. Only in selector preludes, never in values.
 */
function hostSelectors(css: string): string {
  const masked = mask(css);
  let out = "";
  let start = 0;
  for (let index = 0; index < masked.length; index++) {
    if (masked[index] !== "{") continue;
    // The prelude runs from the last ; { or } to here.
    let from = index - 1;
    while (from >= start && !";{}".includes(masked[from])) from--;
    from++;
    const prelude = css.slice(from, index);
    out += css.slice(start, from);
    out += prelude.trim().startsWith("@")
      ? prelude
      : prelude
          .split(",")
          .map((part) => part.replace(/^(\s*)(?::root|html|body)(?![\w-])/i, "$1:host"))
          .join(",");
    start = index;
  }
  return out + css.slice(start);
}

/** Comments, strings and url(...) blanked out (same length) to find the real syntax. */
function mask(css: string): string {
  return css
    .replace(/\/\*[\s\S]*?(\*\/|$)/g, (match) => " ".repeat(match.length))
    .replace(/"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g, (match) => "x".repeat(match.length))
    .replace(/url\([^)]*\)/gi, (match) => "x".repeat(match.length));
}

/** Every declaration marked !important (not in @keyframes, @font-face, @property, @counter-style). */
function withPriority(css: string): string {
  const masked = mask(css);
  const inserts: number[] = [];
  const blocks: { plain: boolean }[] = [];
  let start = 0;
  const declaration = (end: number) => {
    const body = masked.slice(start, end);
    if (blocks.length && !blocks.some((block) => block.plain) && body.includes(":") && !/!important\s*$/i.test(body.trim()))
      inserts.push(start + body.trimEnd().length);
  };
  for (let index = 0; index < masked.length; index++) {
    const char = masked[index];
    if (char === "{") {
      const prelude = masked.slice(start, index);
      blocks.push({ plain: /@((-\w+-)?keyframes|font-face|property|counter-style)\b/i.test(prelude) });
      start = index + 1;
    } else if (char === ";" || char === "}") {
      if (masked.slice(start, index).trim()) declaration(index);
      if (char === "}") blocks.pop();
      start = index + 1;
    }
  }
  let out = css;
  for (const position of inserts.reverse()) out = `${out.slice(0, position)} !important${out.slice(position)}`;
  return out;
}
