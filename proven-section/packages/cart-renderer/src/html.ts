/**
 * HTML/CSS helpers. The design is merchant data: these guards keep a
 * hand-edited or corrupted value from breaking out of an attribute or
 * running script, in the admin preview and on the storefront.
 */
import type { BoxStyle, FontKey, Spacing, TextStyle } from "../../cart-core/src/types";

export function esc(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Escaped text with **bold** support. */
export function text(value: unknown): string {
  return esc(value).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
}

/** A link that can't run script: relative, http(s), mailto or tel. */
export function safeUrl(url: string | null | undefined): string | null {
  const value = String(url ?? "").trim();
  if (!value) return null;
  if (/^(https?:|mailto:|tel:)/i.test(value) || /^[/#?]/.test(value)) return value;
  if (/^[a-z][a-z0-9+.-]*:/i.test(value)) return null;
  return `/${value}`;
}

/** `value` as a number within [min, max]; not a number gives `fallback`. */
export function clamp(value: unknown, min: number, max: number, fallback = min): number {
  const number = Number(value);
  return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
}

/** Only plain CSS color/gradient values go into inline styles. */
export function cssValue(value: string | undefined | null): string {
  return value && /^[#a-zA-Z0-9(),.%\s/-]+$/.test(value) ? value : "";
}

export function spacing(value: Spacing | undefined): string {
  if (value === undefined) return "";
  return Array.isArray(value) ? value.map((part) => `${clamp(part, -200, 400, 0)}px`).join(" ") : `${clamp(value, -200, 400, 0)}px`;
}

const SHADOWS = {
  none: "none",
  soft: "0 1px 3px rgba(0,0,0,.08)",
  medium: "0 4px 14px rgba(0,0,0,.12)",
  strong: "0 10px 30px rgba(0,0,0,.2)",
};

export function boxCss(box: BoxStyle | undefined): string {
  if (!box) return "";
  const parts: string[] = [];
  if (box.background) parts.push(`background-color:${cssValue(box.background)}`);
  if (box.gradient) parts.push(`background-image:${cssValue(box.gradient)}`);
  if (box.padding !== undefined) parts.push(`padding:${spacing(box.padding)}`);
  if (box.margin !== undefined) parts.push(`margin:${spacing(box.margin)}`);
  if (box.radius !== undefined) parts.push(`border-radius:${clamp(box.radius, 0, 200)}px`);
  if (box.borderWidth) {
    const border = `${clamp(box.borderWidth, 0, 20)}px solid ${cssValue(box.borderColor) || "var(--elx-border)"}`;
    parts.push(box.borderBottomOnly ? `border-bottom:${border}` : `border:${border}`);
  }
  if (box.shadow && SHADOWS[box.shadow]) parts.push(`box-shadow:${SHADOWS[box.shadow]}`);
  return parts.join(";");
}

export const FONTS: Record<FontKey, string> = {
  theme: "inherit",
  sans: '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif',
  serif: 'Georgia,"Times New Roman",serif',
  rounded: 'ui-rounded,"SF Pro Rounded",Nunito,"Varela Round",sans-serif',
  mono: "ui-monospace,SFMono-Regular,Menlo,Consolas,monospace",
  display: '"Helvetica Neue",Arial,sans-serif',
};

export function textCss(style: TextStyle | undefined): string {
  if (!style) return "";
  const parts: string[] = [];
  if (style.size) parts.push(`font-size:${clamp(style.size, 8, 96, 14)}px`);
  if (style.weight) parts.push(`font-weight:${clamp(style.weight, 100, 900, 400)}`);
  if (style.color) parts.push(`color:${cssValue(style.color)}`);
  if (style.transform === "uppercase") parts.push("text-transform:uppercase");
  if (style.letterSpacing) parts.push(`letter-spacing:${clamp(style.letterSpacing, -5, 20, 0)}px`);
  if (style.italic) parts.push("font-style:italic");
  if (style.underline) parts.push("text-decoration:underline");
  if (style.font && FONTS[style.font]) parts.push(`font-family:${FONTS[style.font]}`);
  if (style.align) parts.push(`text-align:${style.align === "right" ? "right" : style.align === "center" ? "center" : "left"}`);
  if (style.lineHeight) parts.push(`line-height:${clamp(style.lineHeight, 0.8, 3, 1.4)}`);
  return parts.join(";");
}

type CssPart = string | false | 0 | null | undefined;

export function styleAttr(...parts: CssPart[]): string {
  const value = parts.filter(Boolean).join(";");
  return value ? ` style="${esc(value)}"` : "";
}

/** Adds a width to Shopify CDN image URLs so originals are never downloaded. */
export function sized(url: string, width: number): string {
  if (!url || !/cdn\.shopify\.com|\/cdn\/shop\//.test(url)) return url;
  try {
    const parsed = new URL(url, "https://cdn.shopify.com");
    parsed.searchParams.set("width", String(width));
    const out = parsed.toString();
    return url.startsWith("//") ? out.replace(/^https:/, "") : url.startsWith("/") && !url.startsWith("//") ? parsed.pathname + parsed.search : out;
  } catch {
    return url;
  }
}

export function img(url: string | null | undefined, width: number, alt: string, className: string, part?: string): string {
  const partAttr = part ? ` data-elx-part="${part}"` : "";
  if (!url) return `<span class="${className} elx-img--empty"${partAttr} aria-hidden="true"></span>`;
  const safe = safeUrl(url) ?? "";
  return `<img class="${className}"${partAttr} src="${esc(sized(safe, width))}" srcset="${esc(sized(safe, width))} 1x, ${esc(sized(safe, width * 2))} 2x" alt="${esc(alt)}" loading="lazy" decoding="async" width="${width}" height="${width}">`;
}
