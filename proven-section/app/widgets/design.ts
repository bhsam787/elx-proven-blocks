/**
 * Visual design for one widget, on top of its own settings: the whole section
 * and each of its parts (heading, card, button…) can be styled one by one,
 * like a page builder (typography, spacing, background, border, shadow, hover,
 * device visibility, entrance animation). Stored in the widget's settings
 * under `__design`; compiled to CSS that is scoped to the widget like custom
 * CSS (custom CSS still wins). Shared by the server (storefront + previews)
 * and the editor (instant preview).
 */

export const DESIGN_KEY = "__design";

export type StyleValue = string | number | boolean;
/** One part's style. Missing keys keep the section's own look. */
export type PartStyle = Partial<Record<StyleKey, StyleValue>> & {
  /** Phone overrides (≤749px) of the size and spacing keys; the rest is shared. */
  m?: Partial<Record<StyleKey, StyleValue>>;
  /** Desktop overrides (≥750px) of the same keys (user 2026-12-24: All devices | Desktop | Mobile). */
  d?: Partial<Record<StyleKey, StyleValue>>;
};
export interface Design {
  /** The whole section. */
  root?: PartStyle;
  /** By part class, e.g. ".ps-alt__title". */
  parts?: Record<string, PartStyle>;
}

export type StyleKey =
  // text
  | "font"
  | "size"
  | "weight"
  | "italic"
  | "color"
  | "transform"
  | "align"
  | "ls"
  | "lh"
  // box
  | "bg"
  | "padY"
  | "padX"
  | "gap"
  | "radius"
  | "bw"
  | "bs"
  | "bc"
  | "shadow"
  | "opacity"
  // size (images, icons)
  | "w"
  | "h"
  | "fit"
  /** Size of the icons inside a part (svg / uploaded icon), px. */
  | "isz"
  /** Height of the photos inside a part (not its icons), px. */
  | "imgh"
  // hover
  | "hoverBg"
  | "hoverColor"
  | "hoverBc"
  | "hoverLift"
  // visibility
  | "hide"
  | "hideMobile"
  | "hideDesktop"
  // whole section only
  | "mt"
  | "mb"
  | "maxw"
  | "place"
  | "accent"
  | "text"
  | "muted"
  | "line"
  | "anim"
  /** Gap in every item list of the section at once (Whole section, user 2026-12-24). */
  | "itemGap";

/** What can differ per device (desktop or phone): sizes, spacing, alignment. Colors and fonts are shared. */
export const MOBILE_KEYS = new Set<StyleKey>(["size", "ls", "lh", "align", "padY", "padX", "gap", "radius", "bw", "w", "h", "isz", "imgh", "mt", "mb", "maxw", "place", "itemGap"]);
const PHONE_MEDIA = "(max-width: 749px)";
const DESKTOP_MEDIA = "(min-width: 750px)";

export type PartKind = "section" | "text" | "button" | "media" | "box" | "layout";

export const FONTS: { value: string; label: string; css: string }[] = [
  { value: "heading", label: "Theme heading font", css: "var(--font-heading-family, var(--font-heading--family, inherit))" },
  { value: "body", label: "Theme body font", css: "var(--font-body-family, var(--font-body--family, inherit))" },
  { value: "system", label: "System sans", css: 'system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif' },
  { value: "rounded", label: "Rounded", css: 'ui-rounded, "SF Pro Rounded", "Nunito", system-ui, sans-serif' },
  { value: "serif", label: "Serif", css: 'Georgia, "Times New Roman", serif' },
  { value: "mono", label: "Monospace", css: "ui-monospace, Menlo, Consolas, monospace" },
];

export const SHADOWS: { value: string; label: string; css: string }[] = [
  { value: "none", label: "None", css: "none" },
  { value: "soft", label: "Soft", css: "0 2px 10px rgba(15, 23, 42, 0.08)" },
  { value: "medium", label: "Medium", css: "0 10px 28px -6px rgba(15, 23, 42, 0.18)" },
  { value: "strong", label: "Strong", css: "0 22px 48px -12px rgba(15, 23, 42, 0.32)" },
  { value: "glow", label: "Glow", css: "0 0 0 4px color-mix(in srgb, var(--ps-accent, #111) 18%, transparent)" },
];

export const ANIMATIONS: { value: string; label: string }[] = [
  { value: "", label: "None" },
  { value: "fade", label: "Fade in" },
  { value: "up", label: "Slide up" },
  { value: "zoom", label: "Zoom in" },
];

/* ---------- Parts: friendly names and kinds from the class name ---------- */

const KIND_BY_SUFFIX: Record<string, PartKind> = {};
const mark = (kind: PartKind, words: string) => words.split(/\s+/).forEach((word) => (KIND_BY_SUFFIX[word] = kind));
mark(
  "button",
  "add btn button go cta apply claim shop close x toggle more all play choose pick clear back restart arrow chev nav tab chip pill radio opt link copy-btn submit next prev buy view see",
);
mark(
  "text",
  "title heading text msg label note sub eyebrow price name quote count code info hint tip term unit time num value word answer question stat rating author by date meta cap cred worth was now amount verdict status error ok lbl ptitle empty summary why intro story who source desc description lead days ends timer copy",
);
mark("media", "media img image thumb photo poster avatar logo art icon ico mark seal stars face initials dot check tick swatch flag");
mark(
  "box",
  "box card panel item tile dialog pop cell field input select form badge tag track fill bar progress ring step offer feature fact callout hero result drawer tier quiz addon slot pane player",
);

const NAMES: Record<string, string> = {
  add: "Add button",
  btn: "Button",
  go: "Go button",
  cta: "Call to action",
  claim: "Claim button",
  close: "Close button",
  x: "Close (×)",
  chev: "Arrow icon",
  ico: "Icon",
  img: "Image",
  msg: "Message",
  sub: "Subtitle",
  eyebrow: "Small label above",
  note: "Small print",
  box: "Card",
  bar: "Bar",
  track: "Progress track",
  fill: "Progress fill",
  opt: "Option",
  opts: "Options",
  num: "Number",
  lbl: "Label",
  ptitle: "Product title",
  cp: "Copy label",
  qty: "Quantity",
  pop: "Popup",
  toc: "Contents list",
  q: "Question box",
  n: "Number",
  i: "Icon",
  xi: "Icon",
  ph: "Placeholder",
  cred: "Credentials",
  freq: "Frequency",
  addon: "Add-on",
  addons: "Add-ons",
  dot: "Dot",
  tick: "Tick",
};

const LAYOUT_SUFFIX = new Set(
  "list grid wrap inner row rows top head body main foot actions items tiles chips cards steps points tabs cols col left right side stage viewport scroll content details fields facts lines labels options products answers slides stores titles units sizes benefits tiers quotes dots outer layer base backdrop".split(
    " ",
  ),
);

/** ".ps-alt__add-text" → "add-text". */
function partSuffix(selector: string) {
  return selector.replace(/^\.ps-[a-z0-9-]+?__/, "");
}

/**
 * An icon as a part of its own (user 2026-12-30: "the icons can't be selected"): most sections draw
 * icons with the shared `ps-icon` / `ps-icon-badge` classes, no class of their own, so the part is
 * "the icon inside <part>": ".ps-benefits__item .ps-icon-badge" (the round badge) or
 * ".ps-benefits__item .ps-icon" (a bare icon).
 */
export const ICON_PART = /^(\.ps-[a-z0-9-]+__[a-z0-9-]+) \.(ps-icon-badge|ps-icon)$/;
/** Raises a selector's weight: every compound of it repeated (".a .b" → ".a.a .b.b"). */
export const boost = (selector: string, times: number) =>
  selector
    .split(" ")
    .map((piece) => piece.repeat(Math.max(1, times)))
    .join(" ");

export function partKind(selector: string): PartKind {
  if (ICON_PART.test(selector)) return "media";
  const suffix = partSuffix(selector);
  if (LAYOUT_SUFFIX.has(suffix)) return "layout";
  const words = suffix.split("-");
  // "shop-price" is a price (text), "addon-name" a name: the last word decides.
  for (const word of [words[words.length - 1], ...words]) {
    if (KIND_BY_SUFFIX[word]) return KIND_BY_SUFFIX[word];
  }
  return "box";
}

/** Generic per-item parts get the section's own item word: "title" → "Benefit title". */
const ITEM_PART: Record<string, string> = {
  item: "card", card: "card", tile: "card", step: "card", box: "card",
  title: "title", name: "title", ptitle: "title",
  text: "text", desc: "text", description: "text", copy: "text block",
  icon: "icon", ico: "icon", i: "icon", xi: "icon",
  img: "photo", image: "photo", photo: "photo", media: "photo", thumb: "photo",
  num: "number", n: "number",
};

/** The section's item word from its settings ("Benefit 1" → "Benefit"), for part names. */
export function itemNoun(settings: { type: string; content?: string }[] = []): string | null {
  for (const setting of settings) {
    const match = setting.type === "header" ? /^(.*\S)\s+1$/.exec(setting.content ?? "") : null;
    if (match) return match[1];
  }
  return null;
}

export function partLabel(selector: string, noun?: string | null): string {
  const icon = ICON_PART.exec(selector);
  if (icon) {
    // "Benefit card" → "Benefit icon", "Section heading" → "Heading icon".
    const owner = partLabel(icon[1], noun).replace(/^Section /, "").replace(/ (card|row|item|box|tile|panel|point|block|text block|button)$/i, "");
    return `${capital(owner)} icon`;
  }
  const suffix = partSuffix(selector);
  if (suffix === "heading") return "Section heading";
  // "Photo" + "photo" is just "Photo" (not "Photo photo").
  if (noun && ITEM_PART[suffix]) return noun.toLowerCase() === ITEM_PART[suffix] ? noun : `${noun} ${ITEM_PART[suffix]}`;
  if (suffix === "item") return "Item card";
  if (suffix === "copy") return "Text block";
  if (NAMES[suffix]) return NAMES[suffix];
  const text = suffix.replace(/-/g, " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** A second part with the same name gets a role word for its class (no class names in brackets). */
const ALT_ROLE: Record<string, string> = {
  item: "row", box: "box", card: "panel", tile: "tile", step: "step box",
  text: "description", desc: "description", name: "name", copy: "text block",
  img: "image", image: "image", media: "media frame", photo: "picture", thumb: "thumbnail",
  question: "question", code: "code", xi: "small icon", i: "small icon", ico: "small icon",
};
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * Two parts can map to the same name ("Benefit card" for both __item and __box):
 * the later ones get a role word ("Benefit row"), then a number if still equal.
 * `noun` is the section's item word (itemNoun), if any.
 */
export function uniqueLabels<T extends { selector: string; label: string }>(parts: T[], noun?: string | null): T[] {
  const seen = new Map<string, number>();
  const counts = new Map<string, number>();
  parts.forEach((part) => counts.set(part.label, (counts.get(part.label) ?? 0) + 1));
  const taken = new Set(parts.map((part) => part.label));
  return parts.map((part) => {
    if ((counts.get(part.label) ?? 0) < 2) return part;
    const index = seen.get(part.label) ?? 0;
    seen.set(part.label, index + 1);
    if (index === 0) return part;
    const suffix = partSuffix(part.selector);
    const role = ALT_ROLE[suffix];
    let label = "";
    if (role) {
      const owner = noun && part.label.startsWith(noun) ? noun : "";
      const ownerWord = owner.toLowerCase();
      // "Step" + "step box" is "Step box"; "Tile" + "tile" is "Tile".
      label = owner ? (role === ownerWord || role.startsWith(`${ownerWord} `) ? capital(role) : `${owner} ${role}`) : capital(role);
    }
    if (!label || taken.has(label)) label = `${part.label} ${index + 1}`;
    taken.add(label);
    return { ...part, label };
  });
}

/**
 * The fields that make sense for a part (user, 2026-12-26: "always keep relevant
 * customization fields", nothing twice): text parts get text styling only, buttons
 * text + button box + hover, photos and icons size + frame, cards their box (badges
 * and fields also their text: the text sits in them), lists the spacing around and
 * between their items. The editor still shows a field that already has a value.
 */
const SHOW_KEYS: StyleKey[] = ["hide", "hideMobile", "hideDesktop"];
const BORDER_KEYS: StyleKey[] = ["bw", "bs", "bc"];
const TEXT_KEYS: StyleKey[] = ["font", "weight", "size", "color", "transform", "align", "ls", "lh", "italic"];
const LABEL_KEYS: StyleKey[] = ["font", "weight", "size", "color", "transform", "ls"];
/** Boxes whose text sits right in them (no text part of their own). */
const BOX_WITH_TEXT = new Set("badge tag field input select cell".split(" "));
export function partFields(selector: string, kind: PartKind): Set<StyleKey> {
  const icon = ICON_PART.exec(selector);
  // A bare icon: its size and colour; an icon badge also its round box.
  if (icon) return new Set<StyleKey>(icon[2] === "ps-icon" ? ["isz", "color", "opacity", ...SHOW_KEYS] : ["isz", "color", "bg", "radius", ...BORDER_KEYS, "shadow", "opacity", ...SHOW_KEYS]);
  const words = selector.replace(/^\.[a-z0-9-]+?__/, "").split("-");
  const keys: StyleKey[] = (() => {
    switch (kind) {
      case "text":
        return [...TEXT_KEYS, ...SHOW_KEYS];
      case "button":
        return [...LABEL_KEYS, "bg", "radius", "padY", "padX", ...BORDER_KEYS, "shadow", "hoverBg", "hoverColor", "hoverBc", "hoverLift", ...SHOW_KEYS];
      case "media":
        return ["w", "h", "fit", "color", "bg", "radius", ...BORDER_KEYS, "shadow", "opacity", ...SHOW_KEYS];
      case "layout":
        return ["gap", "padY", "padX", "bg", "radius", ...BORDER_KEYS, ...SHOW_KEYS];
      default:
        return [
          "bg", "radius", "padY", "padX", "gap", ...BORDER_KEYS, "shadow",
          ...(words.some((word) => BOX_WITH_TEXT.has(word)) ? LABEL_KEYS : []),
          ...SHOW_KEYS,
        ];
    }
  })();
  return new Set(keys);
}

/** The order of a part's control groups; `partFields` decides which fields (and so groups) show. */
export function groupsFor(kind: PartKind): ("text" | "box" | "size" | "hover" | "show")[] {
  switch (kind) {
    case "text":
      return ["text", "size", "box", "hover", "show"];
    case "button":
      return ["text", "box", "size", "hover", "show"];
    case "media":
      return ["size", "box", "hover", "show"];
    default:
      return ["box", "size", "text", "hover", "show"];
  }
}

/* ---------- CSS ---------- */

const num = (value: StyleValue | undefined) =>
  value === undefined || value === "" || value === null || Number.isNaN(Number(value)) ? null : Number(value);
const str = (value: StyleValue | undefined) => (typeof value === "string" && value.trim() ? value.trim() : null);
/** Only safe CSS values reach the stylesheet. */
const color = (value: StyleValue | undefined) => {
  const text = str(value);
  return text && /^(#[0-9a-f]{3,8}|rgba?\([\d\s.,%]+\)|hsla?\([\d\s.,%deg]+\)|transparent|[a-z]{3,20})$/i.test(text) ? text : null;
};

function declarations(style: PartStyle): string[] {
  const out: string[] = [];
  const add = (prop: string, value: string | number | null, unit = "") => {
    if (value !== null && value !== undefined) out.push(`${prop}:${value}${unit}`);
  };
  const font = FONTS.find((item) => item.value === style.font);
  if (font) add("font-family", font.css);
  add("font-size", num(style.size), "px");
  add("font-weight", num(style.weight));
  if (style.italic) add("font-style", "italic");
  add("color", color(style.color));
  if (["uppercase", "lowercase", "capitalize", "none"].includes(String(style.transform))) add("text-transform", String(style.transform));
  if (["left", "center", "right"].includes(String(style.align))) add("text-align", String(style.align));
  add("letter-spacing", num(style.ls), "em");
  add("line-height", num(style.lh));
  const bg = color(style.bg);
  if (bg) add("background", bg);
  const padY = num(style.padY);
  const padX = num(style.padX);
  if (padY !== null) {
    add("padding-top", padY, "px");
    add("padding-bottom", padY, "px");
  }
  if (padX !== null) {
    add("padding-left", padX, "px");
    add("padding-right", padX, "px");
  }
  add("gap", num(style.gap), "px");
  add("border-radius", num(style.radius), "px");
  const bw = num(style.bw);
  if (bw !== null) {
    add("border-width", bw, "px");
    add("border-style", ["solid", "dashed", "dotted"].includes(String(style.bs)) ? String(style.bs) : "solid");
  } else if (["solid", "dashed", "dotted"].includes(String(style.bs))) add("border-style", String(style.bs));
  add("border-color", color(style.bc));
  const shadow = SHADOWS.find((item) => item.value === style.shadow);
  if (shadow) add("box-shadow", shadow.css);
  const opacity = num(style.opacity);
  if (opacity !== null) add("opacity", Math.max(0, Math.min(100, opacity)) / 100);
  const w = num(style.w);
  if (w !== null) {
    add("width", w, "px");
    add("max-width", "100%");
    add("flex-basis", w, "px");
  }
  const h = num(style.h);
  if (h !== null) {
    add("height", h, "px");
    // A set height wins over a fixed shape (cards, photos): the width stays where the layout puts it.
    add("aspect-ratio", "auto");
  }
  if (["cover", "contain"].includes(String(style.fit))) add("object-fit", String(style.fit));
  if (style.hide) add("display", "none !important");
  return out;
}

const SECTION_VARS: [StyleKey, string][] = [
  ["accent", "--ps-accent"],
  ["text", "--ps-text"],
  ["muted", "--ps-muted"],
  ["line", "--ps-line"],
];

function rootDeclarations(style: PartStyle, vars: [StyleKey, string][] = SECTION_VARS): string[] {
  const out = declarations({ ...style, hide: false });
  for (const [key, name] of vars) {
    const value = color(style[key]);
    if (value) out.push(`${name}:${value} !important`);
  }
  const mt = num(style.mt);
  const mb = num(style.mb);
  if (mt !== null) out.push(`margin-top:${mt}px !important`);
  if (mb !== null) out.push(`margin-bottom:${mb}px !important`);
  const maxw = num(style.maxw);
  if (maxw !== null) {
    out.push(`max-width:${maxw}px`);
    const place = String(style.place ?? "center");
    out.push(place === "left" ? "margin-left:0;margin-right:auto" : place === "right" ? "margin-left:auto;margin-right:0" : "margin-left:auto;margin-right:auto");
  }
  if (style.anim && ANIMATIONS.some((item) => item.value === style.anim)) out.push(`animation:psd-${style.anim} .7s cubic-bezier(.2,.8,.2,1) both`);
  return out;
}

/** The section's item lists (".ps-x__list", "__grid", "__items"…): what "Space between items" spaces out. */
const ITEM_LISTS = ["list", "grid", "items", "tiles", "cards", "chips", "steps", "points", "benefits", "slides", "options", "products", "answers", "quotes", "tiers", "row", "rows"];
/**
 * One selector per list class, as the class's last word or followed by another class (no :is(): scopeCss splits on
 * commas). Doubled attribute = the specificity of a part rule, which comes later and so still wins for that part.
 */
const ITEM_LIST_SELECTOR = ITEM_LISTS.flatMap((word) => [
  `:root [class$="__${word}"][class$="__${word}"]`,
  `:root [class*="__${word} "][class*="__${word} "]`,
]).join(",");
const itemGapRule = (value: StyleValue | undefined) => {
  const gap = num(value);
  return gap === null ? "" : `${ITEM_LIST_SELECTOR}{gap:${gap}px}`;
};

/** The entrance animations' keyframes (also kept alive by the editor while it measures with the design off). */
export const KEYFRAMES = `@keyframes psd-fade{from{opacity:0}}@keyframes psd-up{from{opacity:0;transform:translateY(18px)}}@keyframes psd-zoom{from{opacity:0;transform:scale(.94)}}`;

/** Text settings a part passes down to the text inside it (size and colour keep the inner hierarchy). */
const INHERITED: [StyleKey, string][] = [
  ["lh", "line-height"],
  ["ls", "letter-spacing"],
  ["font", "font-family"],
  ["transform", "text-transform"],
  ["italic", "font-style"],
  ["align", "text-align"],
];

/** Selector parts must be plain section classes (never anything a merchant typed). */
const SAFE_PART = /^\.ps-[a-z0-9-]+__[a-z0-9-]+( \.ps-icon(-badge)?)?$/;

/**
 * The design as CSS for one widget, written for `scopeCss` (`:root` is the
 * section itself). Part selectors are doubled so they win over the section's
 * own rules without !important.
 */
export function designCss(
  design: unknown,
  {
    part = SAFE_PART,
    vars = SECTION_VARS,
    repeat = 4,
  }: {
    /** Which part selectors are allowed (default: the sections' `.ps-x__y` classes). */
    part?: RegExp;
    /** Whole-section colours → the custom properties they set. */
    vars?: [StyleKey, string][];
    /** How often a part selector is repeated (raises its specificity over the base CSS). */
    repeat?: number;
  } = {},
): string {
  if (!design || typeof design !== "object") return "";
  const { root = {}, parts = {} } = design as Design;
  const rules: string[] = [];
  const rootDecl = rootDeclarations(root, vars);
  if (rootDecl.length) rules.push(`:root{${rootDecl.join(";")}}`);
  const phone: string[] = [];
  const desktop: string[] = [];
  const gapAll = itemGapRule(root.itemGap);
  if (gapAll) rules.push(gapAll);
  const gapPhone = itemGapRule(root.m?.itemGap);
  if (gapPhone) phone.push(gapPhone);
  const gapDesktop = itemGapRule(root.d?.itemGap);
  if (gapDesktop) desktop.push(gapDesktop);
  // Position only works with a max width, and a border width needs its style: one device's value goes with the shared other half.
  const rootOver = (o: PartStyle["m"]) => {
    if (!o) return [];
    const pair = o.maxw !== undefined || o.place !== undefined ? { maxw: o.maxw ?? root.maxw, place: o.place ?? root.place } : {};
    return rootDeclarations({ ...deviceStyle(o, root), ...pair }, vars);
  };
  const rootPhone = rootOver(root.m);
  if (rootPhone.length) phone.push(`:root{${rootPhone.join(";")}}`);
  const rootDesktop = rootOver(root.d);
  if (rootDesktop.length) desktop.push(`:root{${rootDesktop.join(";")}}`);
  if (root.hideMobile) rules.push(`@media (max-width: 749px){:root{display:none !important}}`);
  if (root.hideDesktop) rules.push(`@media (min-width: 750px){:root{display:none !important}}`);
  // Text settings on a part that wraps other text (e.g. a title + description block) reach that text:
  // inner elements usually set their own line height / font, which would win over the inherited value.
  // Written before every part rule, so a setting made on an inner part itself still wins (same specificity).
  const inherit: string[] = [];
  for (const [selector, style] of Object.entries(parts)) {
    if (!part.test(selector) || !style) continue;
    const props = INHERITED.filter(([key]) => [style, style.m, style.d].some((s) => s && s[key] !== undefined && s[key] !== "" && s[key] !== false)).map(([, prop]) => `${prop}:inherit`);
    if (props.length) inherit.push(`${boost(selector, repeat)} *{${props.join(";")}}`);
  }
  if (inherit.length) rules.unshift(...inherit);
  for (const [selector, style] of Object.entries(parts)) {
    if (!part.test(selector) || !style) continue;
    const doubled = boost(selector, repeat);
    const decl = declarations(style);
    if (decl.length) rules.push(`${doubled}{${decl.join(";")}}`);
    rules.push(...mediaRules(doubled, style, selector));
    const declPhone = style.m ? declarations(deviceStyle(style.m, style)) : [];
    if (declPhone.length) phone.push(`${doubled}{${declPhone.join(";")}}`);
    if (style.m) phone.push(...mediaRules(doubled, deviceStyle(style.m, style), selector));
    const declDesktop = style.d ? declarations(deviceStyle(style.d, style)) : [];
    if (declDesktop.length) desktop.push(`${doubled}{${declDesktop.join(";")}}`);
    if (style.d) desktop.push(...mediaRules(doubled, deviceStyle(style.d, style), selector));
    const hover = [
      color(style.hoverBg) && `background:${color(style.hoverBg)}`,
      color(style.hoverColor) && `color:${color(style.hoverColor)}`,
      color(style.hoverBc) && `border-color:${color(style.hoverBc)}`,
      style.hoverLift && "transform:translateY(-2px)",
    ].filter(Boolean);
    if (hover.length) rules.push(`${doubled}:hover{${hover.join(";")};transition:all .18s ease}`);
    if (style.hideMobile) rules.push(`@media (max-width: 749px){${doubled}{display:none !important}}`);
    if (style.hideDesktop) rules.push(`@media (min-width: 750px){${doubled}{display:none !important}}`);
  }
  // After the "all devices" rules, so the device values win on their own screens.
  if (desktop.length) rules.push(`@media ${DESKTOP_MEDIA}{${desktop.join("")}}`);
  if (phone.length) rules.push(`@media ${PHONE_MEDIA}{${phone.join("")}}`);
  if (!rules.length) return "";
  if (root.anim) rules.unshift(KEYFRAMES);
  if (root.anim) rules.push(`@media (prefers-reduced-motion: reduce){:root{animation:none !important}}`);
  return rules.join("\n");
}

/**
 * Icon size and photo height reach the icons / photos INSIDE a part (a button's arrow, a card's
 * icon, a benefit's tick, a tile's photo), or the part itself when it is the svg / img. A round
 * icon badge around the icon grows with it. No :is(): scopeCss splits selector lists on commas.
 */
function mediaRules(doubled: string, style: PartStyle, selector = ""): string[] {
  const out: string[] = [];
  const icon = num(style.isz);
  if (icon !== null) {
    const px = Math.max(6, Math.min(200, icon));
    if (/ \.ps-icon$/.test(selector)) out.push(`${doubled}{width:${px}px;height:${px}px;min-width:${px}px;max-width:none;flex:none}`);
    out.push(`${doubled} svg,svg${doubled},${doubled} .ps-icon--img,${doubled}.ps-icon--img{width:${px}px;height:${px}px;min-width:${px}px;max-width:none;flex:none}`);
    out.push(`${doubled} .ps-icon-badge,${doubled}.ps-icon-badge{width:${Math.round(px * 1.8)}px;height:${Math.round(px * 1.8)}px}`);
    // A box that holds just the icon (a round arrow button, an icon tile) grows with a bigger icon, never shrinks.
    const box = Math.round(px * 1.6);
    out.push(`${doubled} :has(> svg:only-child),${doubled}:has(> svg:only-child),${doubled} :has(> .ps-icon--img:only-child),${doubled}:has(> .ps-icon--img:only-child){min-width:${box}px;min-height:${box}px}`);
  }
  // A set height also frees the boxes right around the part from a fixed height of their own
  // (e.g. a row of panels at 460px), so a shorter card doesn't leave an empty band under it.
  if (num(style.h) !== null) out.push(`:root :has(> ${doubled}),:root :has(> * > ${doubled}){height:auto;min-height:0}`);
  // Fill / Fit reaches the photo or video inside a frame part (object-fit does nothing on the frame itself).
  if (["cover", "contain"].includes(String(style.fit))) out.push(`${doubled} :is(img,video):not(.ps-icon--img){object-fit:${style.fit}}`);
  const photo = num(style.imgh);
  if (photo !== null) {
    const px = Math.max(16, Math.min(900, photo));
    out.push(`${doubled} img:not(.ps-icon--img),img${doubled}:not(.ps-icon--img){height:${px}px;max-height:none;aspect-ratio:auto;object-fit:cover}`);
  }
  return out;
}

/** One device's own values (the keys that may differ); a border width keeps the shared line style. */
function deviceStyle(own: PartStyle["m"], shared: PartStyle): PartStyle {
  const out: PartStyle = {};
  for (const [key, value] of Object.entries(own ?? {})) if (MOBILE_KEYS.has(key as StyleKey)) out[key as StyleKey] = value;
  if (out.bw !== undefined) out.bs = shared.bs;
  return out;
}

const counted = (value: unknown) => value !== "" && value !== undefined && value !== null && value !== false && typeof value !== "object";

/** How many settings a style has (for the "edited" dots); phone overrides not included. */
export function styleCount(style: PartStyle | undefined) {
  return style ? Object.values(style).filter(counted).length : 0;
}

/** How many phone overrides a style has. */
export function phoneCount(style: PartStyle | undefined) {
  return style?.m ? Object.values(style.m).filter(counted).length : 0;
}

/** How many desktop-only overrides a style has. */
export function desktopCount(style: PartStyle | undefined) {
  return style?.d ? Object.values(style.d).filter(counted).length : 0;
}
