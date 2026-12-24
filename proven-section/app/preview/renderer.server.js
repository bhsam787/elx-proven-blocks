// Renders the theme extension's real Liquid block (blocks/proven-section.liquid,
// the one app block) outside Shopify, so the admin previews (and the QA
// screenshots) show exactly what shoppers get. Each widget type is a Liquid
// snippet (snippets/ps-s-<type>.liquid) or a JS section type
// (assets/ps-<type>.js on top of assets/ps-core.js): docs/SECTION_CONTRACT.md.
// Shopify-only filters and objects are imitated with sample data, or with
// the merchant's own product when the admin passes one in.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Liquid } from "liquidjs";
import { homeSpot, isDocked, ownPage, productSpot } from "../sections/spots.js";

const here = path.dirname(fileURLToPath(import.meta.url));
// Built server code lives elsewhere: look for the extension from the cwd too.
const CANDIDATES = [
  path.resolve(here, "../../extensions/proven-sections"),
  path.resolve(process.cwd(), "extensions/proven-sections"),
];
export const EXTENSION_DIR =
  CANDIDATES.find((dir) => fs.existsSync(dir)) ?? CANDIDATES[1];
const BLOCK_FILE = path.join(EXTENSION_DIR, "blocks", "proven-section.liquid");
const SNIPPETS_DIR = path.join(EXTENSION_DIR, "snippets");
const ASSETS_DIR = path.join(EXTENSION_DIR, "assets");
const DEFS_CANDIDATES = [
  path.resolve(here, "../widgets/defs"),
  path.resolve(process.cwd(), "app/widgets/defs"),
];
const DEFS_DIR = DEFS_CANDIDATES.find((dir) => fs.existsSync(dir)) ?? DEFS_CANDIDATES[1];
/**
 * Development only: extra folders with section types that aren't in the
 * extension yet (PS_EXTRA_DIRS="/a:/b", each with defs/<type>.json and
 * assets/ps-<type>.js|css, optionally snippets/). Lets a new type render in
 * previews and QA before it ships.
 */
const EXTRA_DIRS = (process.env.PS_EXTRA_DIRS ?? "")
  .split(path.delimiter)
  .filter((dir) => dir && fs.existsSync(dir));
const defsDirs = () => [DEFS_DIR, ...EXTRA_DIRS.map((dir) => path.join(dir, "defs"))];
const assetDirs = () => [ASSETS_DIR, ...EXTRA_DIRS.map((dir) => path.join(dir, "assets"))];
const snippetDirs = () => [SNIPPETS_DIR, ...EXTRA_DIRS.map((dir) => path.join(dir, "snippets"))];
const findFile = (dirs, name) => dirs.map((dir) => path.join(dir, name)).find((file) => fs.existsSync(file)) ?? null;

const engine = new Liquid({
  root: snippetDirs(),
  extname: ".liquid",
  cache: process.env.NODE_ENV === "production",
  strictFilters: false,
  strictVariables: false,
  jsTruthy: false,
});

// {% schema %} is read separately; it renders nothing.
engine.registerTag("schema", {
  parse(_token, remainTokens) {
    while (remainTokens.length) {
      const token = remainTokens.shift();
      if (token.name === "endschema") return;
    }
  },
  render() {
    return "";
  },
});

const CURRENCY_LOCALE = { EUR: "de-DE", USD: "en-US", GBP: "en-GB", CHF: "de-CH" };
let currentCurrency = "EUR";

/** The currency of the shop being rendered (renders can overlap). */
function currencyOf(filter) {
  try {
    return filter?.context?.getSync(["shop", "currency"]) ?? currentCurrency;
  } catch {
    return currentCurrency;
  }
}

function money(cents, { code = false, trim = false, currency = currentCurrency } = {}) {
  const amount = Number(cents || 0) / 100;
  const formatter = new Intl.NumberFormat(CURRENCY_LOCALE[currency] ?? "en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: trim && Number.isInteger(amount) ? 0 : 2,
  });
  return formatter.format(amount) + (code ? ` ${currency}` : "");
}

const imageSrc = (image) =>
  !image ? "" : typeof image === "string" ? image : (image.src ?? image.url ?? "");

engine.registerFilter("money", function (value) {
  return money(value, { currency: currencyOf(this) });
});
engine.registerFilter("money_with_currency", function (value) {
  return money(value, { code: true, currency: currencyOf(this) });
});
engine.registerFilter("money_without_trailing_zeros", function (value) {
  return money(value, { trim: true, currency: currencyOf(this) });
});
engine.registerFilter("image_url", (image, ...args) => {
  const src = imageSrc(image);
  if (!src || src.startsWith("data:")) return src;
  const width = args.find((arg) => Array.isArray(arg) && arg[0] === "width")?.[1];
  return width ? `${src}${src.includes("?") ? "&" : "?"}width=${width}` : src;
});
engine.registerFilter("image_tag", (src, ...args) => {
  const attrs = Object.fromEntries(args.filter(Array.isArray));
  const extra = Object.entries(attrs)
    .filter(([key]) => !["widths", "sizes", "preload"].includes(key))
    .map(([key, value]) => `${key}="${String(value).replace(/"/g, "&quot;")}"`)
    .join(" ");
  return `<img src="${src}" ${extra} loading="lazy">`;
});
engine.registerFilter("asset_url", (name) => `ps-asset:${name}`);
// Stylesheets and scripts are inlined into the preview document instead.
engine.registerFilter("stylesheet_tag", () => "");
engine.registerFilter("script_tag", () => "");
engine.registerFilter("t", (key) => String(key));
// Shopify's json escapes "<" and ">", so JSON can sit inside <script>.
engine.registerFilter("json", (value) =>
  (JSON.stringify(value ?? null) ?? "null").replace(/</g, "\\u003c").replace(/>/g, "\\u003e"),
);
engine.registerFilter("handleize", (text) =>
  String(text ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""),
);
engine.registerFilter("placeholder_svg_tag", (name, className = "") => placeholderSvg(String(name), className));
engine.registerFilter("payment_type_svg_tag", (type, className = "") => paymentSvg(String(type), className));
engine.registerFilter("external_video_url", (video) => imageSrc(video));
engine.registerFilter("video_tag", () => "");

const PAYMENT = {
  visa: ["#1a1f71", "#fff", "VISA"],
  master: ["#16161d", "#fff", "●●"],
  american_express: ["#2e77bc", "#fff", "AMEX"],
  paypal: ["#ffffff", "#253b80", "PayPal"],
  apple_pay: ["#000", "#fff", " Pay"],
  google_pay: ["#ffffff", "#3c4043", "G Pay"],
  klarna: ["#ffb3c7", "#17120f", "Klarna."],
  shopify_pay: ["#5a31f4", "#fff", "shop"],
};

function paymentSvg(type, className) {
  const [bg, fg, label] = PAYMENT[type] ?? ["#eee", "#333", type];
  const mastercard =
    type === "master"
      ? `<circle cx="16" cy="12" r="6.5" fill="#eb001b"/><circle cx="22" cy="12" r="6.5" fill="#f79e1b" fill-opacity=".9"/>`
      : `<text x="19" y="15.6" text-anchor="middle" font-family="Arial, sans-serif" font-size="${label.length > 5 ? 7.4 : 8.6}" font-weight="700" fill="${fg}">${label}</text>`;
  return `<svg class="${className}" viewBox="0 0 38 24" width="38" height="24" role="img" aria-label="${type}"><rect x=".5" y=".5" width="37" height="23" rx="3.5" fill="${bg}" stroke="#d9d9d9"/>${mastercard}</svg>`;
}

function placeholderSvg(name, className) {
  const hue = [...name].reduce((sum, char) => sum + char.charCodeAt(0), 0) % 360;
  return `<svg class="${className}" viewBox="0 0 400 400" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><linearGradient id="g${hue}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue} 32% 90%)"/><stop offset="1" stop-color="hsl(${(hue + 40) % 360} 30% 80%)"/></linearGradient></defs><rect width="400" height="400" fill="url(#g${hue})"/><circle cx="200" cy="175" r="62" fill="hsl(${hue} 25% 97% / .7)"/><rect x="118" y="252" width="164" height="22" rx="11" fill="hsl(${hue} 25% 97% / .7)"/></svg>`;
}

/** A soft illustrated product image (data URI), for stores without photos. */
function sampleImage(seed = "product", label = "") {
  const hue = [...seed].reduce((sum, char) => sum + char.charCodeAt(0), 0) % 360;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600"><defs><linearGradient id="a" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue},38%,93%)"/><stop offset="1" stop-color="hsl(${(hue + 30) % 360},34%,84%)"/></linearGradient><linearGradient id="b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="hsl(${hue},30%,46%)"/><stop offset="1" stop-color="hsl(${hue},34%,34%)"/></linearGradient></defs><rect width="600" height="600" fill="url(#a)"/><ellipse cx="300" cy="500" rx="170" ry="22" fill="hsl(${hue},25%,60%)" opacity=".25"/><path d="M215 165c20-22 50-32 85-32s65 10 85 32l70 62-38 52-32-24v210H215V255l-32 24-38-52z" fill="url(#b)"/><path d="M262 140c8 26 22 38 38 38s30-12 38-38" fill="none" stroke="hsl(${hue},30%,80%)" stroke-width="9" stroke-linecap="round"/>${label ? `<text x="300" y="560" text-anchor="middle" font-family="Arial" font-size="26" fill="hsl(${hue},20%,30%)">${label}</text>` : ""}</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/** The generic app block's source (blocks/proven-section.liquid). */
export function blockSource() {
  return fs.readFileSync(BLOCK_FILE, "utf8");
}

/** A Liquid type's snippet (snippets/ps-s-<type>.liquid), or null for JS types. */
function snippetFile(type) {
  return findFile(snippetDirs(), `ps-s-${type}.liquid`);
}

/** True when the type renders in the browser (assets/ps-<type>.js on ps-core.js). */
function isJsType(type) {
  return !snippetFile(type) && !!findFile(assetDirs(), `ps-${type}.js`);
}

/** Every section type that can render: a defs file plus a snippet or a JS renderer. */
function listTypes() {
  const types = new Set();
  for (const dir of defsDirs()) {
    if (!fs.existsSync(dir)) continue;
    for (const file of fs.readdirSync(dir)) if (file.endsWith(".json")) types.add(file.replace(/\.json$/, ""));
  }
  return [...types].filter((type) => snippetFile(type) || isJsType(type)).sort();
}

/** Every section type with its schema-like info (QA scripts). */
export function listBlocks() {
  return listTypes().map((type) => readBlock(type));
}

/**
 * One section type: `source` is its markup source (the Liquid snippet, or the
 * JS renderer for JS types), `schema` names its stylesheet and script, `defs`
 * is its settings form (app/widgets/defs/<type>.json).
 */
export function readBlock(handle) {
  const snippet = snippetFile(handle);
  const script = findFile(assetDirs(), `ps-${handle}.js`);
  const style = findFile(assetDirs(), `ps-${handle}.css`);
  const source = snippet ? fs.readFileSync(snippet, "utf8") : script ? fs.readFileSync(script, "utf8") : "";
  const defsFile = findFile(defsDirs(), `${handle}.json`);
  const defs = defsFile ? JSON.parse(fs.readFileSync(defsFile, "utf8")) : { name: handle, settings: [] };
  const schema = {
    name: defs.name ?? handle,
    stylesheet: style ? `ps-${handle}.css` : undefined,
    javascript: script ? `ps-${handle}.js` : undefined,
    js: !snippet && !!script,
  };
  return { handle, source, schema, defs };
}

/** The block's settings with every default filled in. */
function defaultSettings(schema) {
  const settings = {};
  for (const setting of schema.settings ?? []) {
    if (!setting.id) continue;
    settings[setting.id] =
      setting.default ?? (setting.type === "checkbox" ? false : setting.type === "range" ? setting.min : "");
  }
  return settings;
}

function readAsset(name) {
  const file = findFile(assetDirs(), name);
  return file ? fs.readFileSync(file, "utf8") : "";
}

// Curated sample photos (public/samples), served by the app at /samples/.
const SAMPLES_DIR = [path.resolve(here, "../../public/samples"), path.resolve(process.cwd(), "public/samples")].find((dir) =>
  fs.existsSync(dir),
);
/**
 * The one demo store every preview uses ("Northwind", photos in public/samples).
 * Extra photos for sections live in public/samples/demo/ (prompts in
 * public/samples/IMAGE_PROMPTS.md); until they exist, previews fall back to
 * the product photos.
 */
const DEMO_STORE = {
  shop: "Northwind",
  product: { title: "Everyday Merino Hoodie", type: "Hoodie", price: 5900, compare: 7900, variant: "M", option: ["Size", ["S", "M", "L", "XL"], 1], soldOut: [3] },
  recs: [
    ["Merino Beanie", 2900, null, "rec-beanie.jpg"],
    ["Trail Joggers", 6900, 8900, "rec-joggers.jpg"],
    ["Organic Tee", 3500, null, "rec-tee.jpg"],
    ["Wool Socks 3-pack", 1900, 2400, "rec-socks.jpg"],
  ],
  collections: [
    ["Hoodies", "col-hoodies.jpg"],
    ["T-shirts", "col-tshirts.jpg"],
    ["Joggers", "col-joggers.jpg"],
    ["Accessories", "col-accessories.jpg"],
    ["New in", "col-new-in.jpg"],
    ["Sale", "col-sale.jpg"],
  ],
  description: "Soft, breathable merino you can wear every day. Free shipping over €50 and free 30-day returns.",
};

/** A sample photo's path (relative: previews set <base>), or an illustration. */
function photo(file, seed) {
  const list = Array.isArray(file) ? file : [file];
  const found = SAMPLES_DIR && list.find((name) => fs.existsSync(path.join(SAMPLES_DIR, name)));
  return found ? `samples/${found}` : sampleImage(seed ?? String(list[0]));
}
/** Media settings a sample preview fills in when the merchant left them blank. */
const SAMPLE_MEDIA = {
  // Popular sections
  "chat-button": { avatar: ["avatars/avatar-2.jpg"] },
  "hero-slideshow": { image_1: ["demo/slide-1.jpg"], image_mobile_1: ["demo/slide-1-phone.jpg"], image_2: ["demo/slide-2.jpg"], image_mobile_2: ["demo/slide-2-phone.jpg"], image_3: ["demo/slide-3.jpg"], image_mobile_3: ["demo/slide-3-phone.jpg"] },
  "before-after": { before_image_1: ["demo/before-2.jpg"], after_image_1: ["demo/after-2.jpg"], before_image_2: ["demo/before-1.jpg"], after_image_2: ["demo/after-1.jpg"] },
  "bento-gallery": { image_1: ["demo/scene-2.jpg"], image_2: ["demo/scene-1.jpg"], image_3: ["demo/scene-3.jpg"], image_4: ["demo/finder-4.jpg"], image_5: ["demo/ugc-3.jpg"], image_6: ["demo/scene-4.jpg"] },
  "story-circles": { image_1: "col-new-in.jpg", image_2: "col-hoodies.jpg", image_3: "col-tshirts.jpg", image_4: "col-joggers.jpg", image_5: "col-accessories.jpg", image_6: "col-sale.jpg", image_7: "rec-beanie.jpg", image_8: "rec-socks.jpg" },
  "empty-cart": { link_image_1: ["col-tshirts.jpg"], link_image_2: ["col-new-in.jpg"], link_image_3: ["col-hoodies.jpg"] },
  "video-reels": { poster_1: ["demo/reel-1.jpg"], poster_2: ["demo/reel-2.jpg"], poster_3: ["demo/reel-3.jpg"], poster_4: ["demo/reel-4.jpg"] },
  ingredients: { image_1: ["demo/material-1.jpg"], image_2: ["demo/material-2.jpg"], image_3: ["demo/material-3.jpg"], image_4: ["demo/material-4.jpg"] },
  "video-spotlight": { poster: "video-poster.jpg" },
  "feature-callouts": { image: "callouts.jpg" },
  "why-loved": { image_1: "product-2.jpg", image_2: "product-3.jpg", image_3: "product-4.jpg", image_4: "callouts.jpg" },
  "review-highlights": { avatar_1: "avatars/avatar-5.jpg", avatar_2: "avatars/avatar-2.jpg", avatar_3: "avatars/avatar-3.jpg" },
  "expert-pick": { portrait: ["demo/expert.jpg", "avatars/avatar-5.jpg"] },
  "customer-photos": {
    image_1: ["demo/ugc-1.jpg", "product-2.jpg"],
    image_2: ["demo/ugc-2.jpg", "product-3.jpg"],
    image_3: ["demo/ugc-3.jpg", "callouts.jpg"],
    image_4: ["demo/ugc-4.jpg", "product-4.jpg"],
    image_5: ["demo/ugc-5.jpg", "video-poster.jpg"],
    image_6: ["demo/ugc-6.jpg", "product-1.jpg"],
  },
  "scenario-switcher": {
    image_1: ["demo/scene-1.jpg", "product-2.jpg"],
    image_2: ["demo/scene-2.jpg", "product-3.jpg"],
    image_3: ["demo/scene-3.jpg", "product-4.jpg"],
    image_4: ["demo/scene-4.jpg", "callouts.jpg"],
  },
  "shop-the-look": { image: ["demo/look.jpg", "video-poster.jpg"] },
  "split-hero": { image_1: ["demo/hero-original.jpg", "product-2.jpg"], image_2: ["demo/hero-pro.jpg", "product-4.jpg"] },
  "promo-banner": { image: ["demo/promo-banner.jpg"] },
  "whats-inside": {
    hero_image: ["demo/inside-hero.jpg"],
    image_1: ["demo/inside-1.jpg"],
    image_2: ["demo/inside-2.jpg"],
    image_3: ["demo/inside-3.jpg"],
    image_4: ["demo/inside-4.jpg"],
  },
  "product-finder": {
    tile_1_image: ["demo/finder-1.jpg"],
    tile_2_image: ["demo/finder-2.jpg"],
    tile_3_image: ["demo/finder-3.jpg"],
    tile_4_image: ["demo/finder-4.jpg"],
  },
};

const MONEY_FORMATS = {
  EUR: "{{amount_with_comma_separator}} €",
  USD: "${{amount}}",
  GBP: "£{{amount}}",
  CHF: "CHF {{amount_with_apostrophe_separator}}",
  CAD: "${{amount}}",
  AUD: "${{amount}}",
};

/**
 * Variants for JS section types (Liquid types keep the sample product's
 * empty variant list, so their previews stay as they were).
 */
function sampleVariants(context) {
  const product = context.product;
  const [, values = [], selected = 0] = context.option ?? [];
  const base = product.selected_or_first_available_variant ?? {};
  // Stock like the selected variant (7 left) so stock-aware sections show; sold-out sizes have 0.
  const stock = { inventory_management: base.inventory_management ?? "shopify", inventory_policy: "deny" };
  if (!values.length) return [{ id: base.id ?? 11, title: base.title ?? "Default Title", price: product.price, compare_at_price: product.compare_at_price, available: true, option1: base.title ?? "Default Title", option2: null, option3: null, ...stock, inventory_quantity: base.inventory_quantity ?? 7 }];
  return values.map((value, index) => {
    const soldOut = (DEMO_STORE.product.soldOut ?? []).includes(index) && index !== selected;
    return {
    ...stock,
    inventory_quantity: index === selected ? (base.inventory_quantity ?? 7) : soldOut ? 0 : 12 + index * 5,
    id: index === selected ? (base.id ?? 11) : 20 + index,
    title: value,
    price: product.price,
    compare_at_price: product.compare_at_price,
    available: !soldOut,
    option1: value,
    option2: null,
    option3: null,
    };
  });
}

/** Sample store data; `overrides` swaps in the merchant's own product. */
export function sampleContext(overrides = {}) {
  const store = DEMO_STORE;
  const images = [1, 2, 3, 4].map((n) => ({
    src: photo(`product-${n}.jpg`, `product-${n}`),
    alt: "Product photo",
    width: 600,
    height: 600,
  }));
  const product = {
    id: 1,
    title: store.product.title,
    // Liquid's product.description is HTML (e.g. details-accordion's "use the product description").
    description: `<p>${esc(store.description)}</p>`,
    handle: store.product.title.toLowerCase().replace(/\W+/g, "-"),
    vendor: store.shop,
    type: store.product.type,
    url: "#",
    price: store.product.price,
    compare_at_price: store.product.compare,
    compare_at_price_max: store.product.compare,
    available: true,
    featured_image: images[0],
    images,
    media: images,
    selected_or_first_available_variant: {
      id: 11,
      title: store.product.variant,
      price: store.product.price,
      compare_at_price: store.product.compare,
      available: true,
      inventory_management: "shopify",
      inventory_quantity: 7,
    },
    variants: [],
    ...overrides.product,
  };
  const collections = store.collections.map(
    ([title, file], index) => ({
      id: index + 1,
      title,
      handle: title.toLowerCase().replace(/\W+/g, "-"),
      url: "#",
      products_count: 12 + index * 7,
      featured_image: { src: photo(file, `collection-${title}`), alt: title, width: 800, height: 1000 },
      image: { src: photo(file, `collection-${title}`), alt: title, width: 800, height: 1000 },
    }),
  );
  const recommendations = store.recs
    .map(([title, price, compare, file]) => ({ title, price, compare_at_price: compare, seed: title, file }))
    .map((item, index) => ({
    id: 100 + index,
    title: item.title,
    url: "#",
    price: item.price,
    compare_at_price: item.compare_at_price,
    available: true,
    featured_image: { src: photo(item.file, item.seed), alt: item.title, width: 800, height: 800 },
    selected_or_first_available_variant: { id: 200 + index, available: true },
    ...(overrides.recommendations?.[index] ?? {}),
  }));
  return {
    /** Sample data (not the merchant's store): previews may fill in media. */
    isSample: !overrides.product && !overrides.shopName,
    /** The store's languages: [{ locale, name, primary }] (set by storeContext).
     * @type {import("../utils/languages").ShopLanguage[]} */
    languages: [],
    description: store.description,
    option: store.product.option,
    shop: {
      name: overrides.shopName ?? store.shop,
      currency: overrides.currency ?? "EUR",
      money_format: MONEY_FORMATS[overrides.currency ?? "EUR"] ?? `{{amount}} ${overrides.currency ?? "EUR"}`,
      enabled_payment_types: ["visa", "master", "american_express", "paypal", "apple_pay", "google_pay", "klarna"],
    },
    product,
    collections,
    recommendations: { products: recommendations, products_count: recommendations.length, performed: true },
    cart: {
      item_count: 2,
      total_price: 8800,
      items: [
        { title: product.title, quantity: 1, final_line_price: product.price, image: product.featured_image },
        { title: "Merino Beanie", quantity: 1, final_line_price: 2900, image: recommendations[0].featured_image },
      ],
    },
    request: { page_type: "product", locale: { iso_code: "en" }, design_mode: false },
    routes: { cart_url: "#", cart_add_url: "#", root_url: "/", product_recommendations_url: "/recommendations/products" },
  };
}

/**
 * Media-only sections: a merchant's preview (store data) shows the sample
 * photos too while ALL their media slots are blank (right after "Add to my
 * store"), so every option shows its effect. Once they add one photo or
 * video, only theirs show. Previews only: never saved, never on the storefront.
 */
const MEDIA_ONLY = new Set(["bento-gallery", "before-after", "video-reels", "customer-photos"]);
const MEDIA_KEY = /^(image|poster|video|before_image|after_image)_\d+$/;

function withSampleMedia(handle, settings, context) {
  if (!SAMPLE_MEDIA[handle]) return settings;
  if (!context.isSample) {
    const empty = MEDIA_ONLY.has(handle) && !Object.entries(settings).some(([key, value]) => MEDIA_KEY.test(key) && String(value ?? "").trim());
    if (!empty) return settings;
  }
  const filled = { ...settings };
  for (const [key, file] of Object.entries(SAMPLE_MEDIA[handle])) {
    if (filled[key]) continue;
    const src = photo(file);
    // Optional photos that don't exist yet stay empty (the section's own fallback).
    if (!src.startsWith("data:") || !Array.isArray(file) || file.length > 1) filled[key] = src;
  }
  return filled;
}

/**
 * Example values the sample store (library, section pages, thumbnails) shows for
 * fields that start blank because only the merchant knows the real value
 * (e.g. their average rating). Never used for a merchant's own section.
 */
const SAMPLE_TEXT = {
  "review-highlights": { rating: "4.8" },
  "store-rating": { score: "4.8" },
  // The sample store sells merino basics: its copy matches the demo photos. Real
  // stores get the neutral defaults from the defs (QA 2026-12-23, M3).
  "before-after": {
    text: "Drag the handle to compare. Merino smooths itself out: hang it up after a hot shower and the creases drop away, no iron needed.",
    before_label_1: "Out of the suitcase",
    after_label_1: "After a steamy night",
    caption_1: "Hung in the bathroom during a hot shower. Nothing else.",
    before_label_2: "Pilled",
    after_label_2: "Combed",
    caption_2: "Five minutes with a wooden sweater comb brings the surface back.",
  },
  "bento-gallery": {
    caption_1: "Made for the trail",
    caption_2: "The city commute",
    caption_3: "Work-from-home layers",
    caption_5: "Slow mornings",
    caption_6: "Pack light, travel far",
  },
  "expert-pick": { quote: "I've worn a lot of merino. This one keeps its shape wash after wash and never feels itchy." },
  "product-spotlight": { highlights: "Our team's pick for everyday wear\nThoughtfully made to last\nEasy to care for" },
  "video-reels": {
    caption_1: "On in seconds, warm all day",
    caption_2: "Soft knit with real stretch",
    caption_3: "Made for moving",
    caption_4: "Unboxing, wrapped in paper",
  },
  "hero-slideshow": {
    heading_1: "Merino for every kind of morning",
    text_1: "Soft, breathable layers that keep you warm on the coast and cool in the office.",
    text_2: "Timeless knits in oat, forest and charcoal. Made to mix, made to keep.",
    text_3: "Hoodie, joggers, beanie and socks: one cosy set, ready to wear.",
  },
  "text-marquee": { text_2: "Soft, breathable merino" },
  "stats-counter": { label_1: "Natural merino wool" },
  "video-spotlight": { bullet_3: "Soft merino that keeps its shape" },
  "feature-callouts": { title_1: "Merino blend" },
  "details-accordion": {
    content_1: "<p>Fine merino wool, brushed for a soft hand feel. Breathable, temperature-regulating and naturally odour-resistant.</p>",
    content_2: "<p>Machine wash cold on a wool cycle. Dry flat. No tumble dryer.</p>",
  },
};
/** Sample values fill a field that is blank or still at its default (sample store only). */
function withSampleText(handle, settings, context, defaults = {}) {
  const sample = SAMPLE_TEXT[handle];
  if (!sample || !context.isSample) return settings;
  const filled = { ...settings };
  for (const [key, value] of Object.entries(sample)) {
    const now = String(filled[key] ?? "").trim();
    if (!now || now === String(defaults[key] ?? "").trim()) filled[key] = value;
  }
  return filled;
}

/** The block's markup with the given settings (as saved in the app). */
async function renderBlockHtml(handle, { settings = {}, context = sampleContext(), css = "" } = {}) {
  const { schema, defs } = readBlock(handle);
  currentCurrency = context.shop?.currency ?? "EUR";
  const code = "PREVIEW";
  // What the storefront reads from the app metafield, for this one widget.
  const app = {
    metafields: {
      proven: {
        widgets: {
          value: {
            widgets: {
              [code]: {
                type: handle,
                s: withSampleText(handle, withSampleMedia(handle, { ...defaultSettings(defs), ...settings }, context), context, defaultSettings(defs)),
                css,
              },
            },
          },
        },
      },
    },
  };
  const block = { id: `preview-${handle}`, type: "proven-section", shopify_attributes: "", settings: { widget_id: code } };
  // Liquid's `collections[handle]` (picked collections are stored as handles): the list
  // also answers by handle, like Shopify's global collections object.
  const collections = [...(context.collections ?? [])];
  for (const collection of collections) if (collection?.handle && !(collection.handle in collections)) collections[collection.handle] = collection;
  // `all_products[handle]`: picked products (read from the store), the page product and the recommendations.
  const all_products = {};
  for (const item of [context.product, ...(context.recommendations?.products ?? [])]) if (item?.handle) all_products[item.handle] = item;
  for (const item of context.pickedProducts ?? []) all_products[item.liquid.handle] = item.liquid;
  let scope = { ...context, collections, all_products, app, block };
  // Like the storefront: every type sees the product's variants (pages without a product excepted).
  if (!context.noProduct && !context.product?.variants?.length) {
    scope = { ...scope, product: { ...context.product, variants: sampleVariants(context), options: [context.option?.[0] ?? "Title"], tags: [] } };
  }
  // Shopify objects (shop, cart, request, routes…) are global: snippets see them too.
  const rendered = await engine.parseAndRender(blockSource(), scope, { globals: scope });
  // Stylesheets and scripts are inlined into the preview document instead.
  const html = rendered.replace(/<script src="ps-asset:[^"]*"[^>]*><\/script>/g, "");
  return { html, schema, defs };
}

/** CSS and JS a block needs: base CSS, ps-core.js and the type's own files. */
function blockAssets(schema) {
  const css = readAsset("ps-base.css") + "\n" + (schema.stylesheet ? readAsset(schema.stylesheet) : "");
  const own = schema.javascript ? readAsset(schema.javascript) : "";
  // The storefront block always loads ps-core.js (analytics, PS helpers), Liquid types too.
  const js = `${readAsset("ps-core.js")}\n;\n${own}`;
  return { css, js };
}

const STAGE_CSS = `
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;background:#fff;color:#1c1b1f;font-family:Inter,ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;font-size:15px;line-height:1.5}
body.is-demo{min-height:560px}
a{color:inherit}
.stage{display:block;padding:28px 32px}
.stage--bare{padding:20px}
.demo-head{border-bottom:1px solid #eeedf0;background:#fff}
.demo-head__in{display:flex;align-items:center;gap:28px;max-width:1120px;margin:0 auto;padding:14px 32px}
.demo-logo{font-weight:800;font-size:19px;letter-spacing:-.03em;text-decoration:none;color:#14231b}
.demo-logo--sm{font-size:15px}
.demo-nav{display:flex;gap:22px;font-size:13.5px;color:#56525e}
.demo-nav a{text-decoration:none}
.demo-nav a:hover{color:#1c1b1f}
.demo-head__icons{display:flex;gap:4px;margin-left:auto}
.demo-icon{position:relative;display:inline-grid;place-items:center;width:36px;height:36px;padding:0;border:0;border-radius:50%;background:none;color:#1c1b1f;cursor:pointer;text-decoration:none;font:inherit}
.demo-icon:hover{background:#f3f3f1}
.demo-head__menu{display:none}
.demo-cart__count{position:absolute;top:2px;right:0;min-width:17px;height:17px;padding:0 4px;border-radius:9px;background:#14231b;color:#fff;font-size:10.5px;font-weight:700;line-height:17px;text-align:center}
.demo-cart__count[hidden]{display:none}
.demo-cart__count.is-bump{animation:demo-bump .45s cubic-bezier(.3,1.6,.5,1)}
@keyframes demo-bump{40%{transform:scale(1.45)}}
.demo-foot{border-top:1px solid #eeedf0;background:#faf9f7;color:#77737f;font-size:12.5px}
.demo-foot__in{display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px 20px;max-width:1120px;margin:0 auto;padding:16px 32px}
.pdp{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:36px;max-width:1040px;margin:0 auto;align-items:start}
.pdp__media{border-radius:14px;overflow:hidden;background:#f3f3f1;aspect-ratio:1}
.pdp__media img{width:100%;height:100%;object-fit:cover;display:block;transition:opacity .2s}
.pdp__thumbs{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-top:8px}
.pdp__thumb{padding:0;border:2px solid transparent;border-radius:10px;background:none;cursor:pointer;overflow:hidden;transition:border-color .15s}
.pdp__thumb.is-on{border-color:#1c1b1f}
.pdp__thumbs img{width:100%;height:auto;aspect-ratio:1;object-fit:cover;border-radius:8px;display:block}
.pdp__info{display:flex;flex-direction:column;gap:10px;min-width:0}
.pdp__vendor{font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#77737f}
.pdp__title{margin:0;font-size:27px;line-height:1.15;letter-spacing:-.02em;font-weight:650}
.pdp__stars{display:flex;align-items:center;gap:6px;font-size:13px;color:#56525e}
.pdp__stars b{color:#e0a100;letter-spacing:1px}
.pdp__price{display:flex;align-items:baseline;gap:10px;font-size:20px;font-weight:600}
.pdp__price s{font-size:15px;color:#8d8994;font-weight:400}
.pdp__form{display:flex;flex-direction:column;gap:10px;margin:0}
.pdp__opts{margin:0;padding:0;border:0;min-width:0}
.pdp__label{padding:0;margin-bottom:8px;font-size:13px;font-weight:600}
.pdp__label span{font-weight:400;color:#56525e}
.pdp__pills{display:flex;gap:8px;flex-wrap:wrap}
.pdp__pill{position:relative;cursor:pointer}
.pdp__pill input{position:absolute;opacity:0;pointer-events:none}
.pdp__pill span{display:inline-block;min-width:44px;padding:7px 14px;border:1px solid #d8d6dc;border-radius:999px;font-size:13px;text-align:center;transition:border-color .15s,background .15s,color .15s}
.pdp__pill:hover span{border-color:#1c1b1f}
.pdp__pill input:checked+span{border-color:#1c1b1f;background:#1c1b1f;color:#fff}
.pdp__pill input:focus-visible+span{outline:2px solid #1c1b1f;outline-offset:2px}
.pdp__pill.is-out span{color:#a19ea8;text-decoration:line-through}
.pdp__buy{display:flex;gap:10px;margin-top:6px}
.pdp__qty{display:flex;align-items:center;border:1px solid #d8d6dc;border-radius:10px}
.pdp__qty button{width:36px;height:100%;border:0;background:none;font-size:17px;cursor:pointer;color:#1c1b1f}
.pdp__qty input{width:34px;border:0;background:none;font:inherit;font-weight:600;text-align:center;-moz-appearance:textfield}
.pdp__qty input::-webkit-inner-spin-button{display:none}
.pdp__atc{display:block;flex:1;padding:14px;border:0;border-radius:10px;background:#1c1b1f;color:#fff;text-align:center;font:inherit;font-weight:600;font-size:15px;text-decoration:none;cursor:pointer;transition:opacity .15s,transform .1s}
.pdp__atc:active{transform:scale(.99)}
.pdp__atc:disabled{background:#c9c7cd;cursor:not-allowed}
.pdp__atc.is-busy{opacity:.6}
.pdp__desc{color:#6a6672;font-size:13.5px}
.cart{max-width:760px;margin:0 auto;display:grid;gap:14px}
.plp{max-width:1100px;margin:0 auto;display:grid;gap:16px}
.plp h1{margin:0;font-size:26px;letter-spacing:-.02em}
.plp__count{margin:-10px 0 0;color:#6a6672;font-size:13.5px}
.plp__grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,170px),1fr));gap:18px}
@media (max-width:749px){.plp__grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:16px 12px}}
@media (min-width:750px){.plp__grid--row{grid-template-columns:repeat(4,minmax(0,1fr))}}
.plp__card{display:grid;gap:4px;text-decoration:none;font-size:14px}
.plp__card img{width:100%;height:auto;aspect-ratio:1;object-fit:cover;border-radius:10px;background:#f4f3f5}
.plp__card s{color:#8b8792}
.plp__info{display:grid;gap:4px}
.plp__info small{opacity:.7;font-size:12.5px}
.plp__stars{color:#e3a008;opacity:1!important}
.plp__card--card{padding:10px;border-radius:10px;background:rgba(255,255,255,.6)}
.plp__card--card .plp__info{padding:6px 4px}
.plp__card--center{text-align:center}.plp__card--center .plp__info{justify-items:center}
.plp__card--right{text-align:right}.plp__card--right .plp__info{justify-items:end}
.plp__quick{margin-top:8px;padding:10px 12px;border:1px solid currentColor;border-radius:var(--demo-btn-radius,6px);text-align:center;font-size:14px}
.plp__qty{display:flex;justify-content:space-between;align-items:center;margin-top:8px;padding:8px 14px;border:1px solid currentColor;border-radius:var(--demo-btn-radius,6px)}
.plp__qty i,.plp__qty em{font-style:normal}
.plp__bar{display:flex;flex-wrap:wrap;justify-content:space-between;gap:10px 24px;font-size:14px;opacity:.85}
.plp__filters{display:flex;flex-wrap:wrap;align-items:center;gap:8px 22px}
.demo-switch{display:inline-flex;align-items:center;gap:6px;font-size:14px;white-space:nowrap;padding:0 6px}
.demo-head__icons{align-items:center}
@media (max-width:749px){.demo-switch{display:none}.plp__bar .demo-switch,.demo-lang .demo-switch{display:inline-flex}}
.demo-lang{position:relative}
.demo-lang summary{min-height:36px;border-radius:6px;cursor:pointer;list-style:none;user-select:none}
.demo-lang summary::-webkit-details-marker{display:none}
.demo-lang summary:hover{text-decoration:underline;text-underline-offset:3px}
.demo-lang__code{display:none}
.demo-lang__menu{position:absolute;z-index:60;top:calc(100% + 6px);right:0;display:grid;min-width:160px;max-height:260px;overflow:auto;padding:6px;border:1px solid #e3e3e3;border-radius:10px;background:#fff;box-shadow:0 10px 30px rgba(0,0,0,.14)}
.demo-lang__menu button{padding:9px 12px;border:0;border-radius:6px;background:none;color:#1c1b1f;font:inherit;font-size:14px;text-align:left;cursor:pointer}
.demo-lang__menu button:hover{background:#f3f3f1}
.demo-lang__menu button[aria-current]{font-weight:700}
@media (max-width:749px){.demo-lang__name{display:none}.demo-lang__code{display:inline}}
.home__hero{display:grid;align-items:end;min-height:300px;padding:32px;border-radius:14px;background:#2b2a2e center/cover no-repeat;color:#fff}
.home__hero>div{display:grid;gap:10px;justify-items:start;max-width:420px}
.home__hero small{text-transform:uppercase;letter-spacing:.12em;font-size:12px}
.home__hero h1{margin:0;font-size:34px;letter-spacing:-.02em;text-shadow:0 2px 12px rgba(0,0,0,.25)}
.home__hero .pdp__atc{padding:12px 22px;text-decoration:none}
.home__h2{margin:8px 0 0;font-size:20px}
.search__box{display:flex;justify-content:space-between;align-items:center;max-width:520px;padding:10px 12px 10px 16px;border:1px solid #d9d7dc;border-radius:10px}
.search__box b{padding:6px 14px;border-radius:8px;background:#1c1b1f;color:#fff;font-size:13px}
.blog__grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,240px),1fr));gap:20px}
.blog__card{display:grid;gap:6px;text-decoration:none;font-size:14px}
.blog__card img{width:100%;height:auto;aspect-ratio:3/2;object-fit:cover;border-radius:10px;background:#f4f3f5}
.blog__card small{color:#6a6672}
.blog__card span{color:#6a6672}
.article{max-width:720px;margin:0 auto;display:grid;gap:14px;font-size:15.5px;line-height:1.65}
.article small{color:#6a6672}
.article h1{margin:0;font-size:30px;line-height:1.2;letter-spacing:-.02em}
.article img{width:100%;height:auto;aspect-ratio:21/9;object-fit:cover;border-radius:12px}
.article p{margin:0}
.cart h1{margin:0;font-size:24px;letter-spacing:-.02em}
.cart__head{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:baseline;gap:8px 16px}
.cart__head a{font-size:14px;text-underline-offset:3px}
.plp--search>h1,.plp--search>.plp__count{text-align:center}
.plp--search>.search__box{width:100%;margin:0 auto;box-sizing:border-box}
.cart__line{display:grid;grid-template-columns:64px minmax(0,1fr) auto;gap:14px;align-items:center;padding:12px 0;border-bottom:1px solid #eeedf0;font-size:14px}
.cart__line>span{display:grid;gap:2px}
.cart__line small{color:#77737f}
.cart__line img{width:64px;height:64px;border-radius:8px;object-fit:cover}
.cart__qty{display:inline-flex;align-items:center;gap:6px;margin-top:4px}
.cart__qty button{width:26px;height:26px;border:1px solid #d8d6dc;border-radius:50%;background:#fff;cursor:pointer;font:inherit;line-height:1}
.cart__qty em{min-width:16px;font-style:normal;text-align:center}
.cart__total{display:flex;justify-content:space-between;font-weight:650;font-size:16px}
.demo-empty{margin:18px 0;color:#77737f;text-align:center}
.demo-drawer{position:fixed;inset:0;z-index:30}
.demo-drawer[hidden]{display:none}
.demo-drawer__scrim{position:absolute;inset:0;background:rgba(20,20,24,.4);opacity:0;transition:opacity .2s}
.demo-drawer__panel{position:absolute;top:0;right:0;bottom:0;display:flex;flex-direction:column;width:min(380px,92%);background:#fff;box-shadow:-20px 0 40px -20px rgba(0,0,0,.35);transform:translateX(100%);transition:transform .22s cubic-bezier(.2,.8,.2,1)}
.demo-drawer.is-open .demo-drawer__scrim{opacity:1}
.demo-drawer.is-open .demo-drawer__panel{transform:none}
.demo-drawer__head{display:flex;align-items:center;justify-content:space-between;padding:16px 18px;border-bottom:1px solid #eeedf0;font-size:16px}
.demo-drawer__lines{flex:1;overflow:auto;padding:0 18px;max-height:420px}
.demo-drawer__foot{display:grid;gap:10px;padding:16px 18px;border-top:1px solid #eeedf0}
.demo-drawer__view{text-align:center;font-size:13px;color:#56525e}
.demo-toast{position:absolute;left:50%;z-index:40;max-width:min(420px,90%);padding:10px 16px;border-radius:999px;background:#14231b;color:#fff;font-size:13px;box-shadow:0 10px 30px -12px rgba(0,0,0,.5);transform:translate(-50%,8px);opacity:0;pointer-events:none;transition:opacity .2s,transform .2s}
.demo-toast.is-on{opacity:1;transform:translate(-50%,0)}
.ps-highlight{position:relative;outline:1.5px dashed rgba(252,76,2,.45);outline-offset:6px;border-radius:10px}
.ps-highlight--flush{outline-offset:-2px;border-radius:0}
.plp--below{margin-top:44px;gap:28px}@media (max-width:749px){.plp--below{margin-top:28px;gap:18px}}
.pdp__slot{min-width:0}
.pdp__form[hidden]{display:none}
.pdp__part{display:grid;gap:6px;padding-bottom:22px;border-bottom:1px solid #eeedf0}
.pdp__part p{margin:0;color:#6a6672}
/* Pop-ups: open over the page. */
.demo-popup{position:relative;min-height:640px}
.demo-popup__layer{position:absolute;inset:0;z-index:25;display:grid}
.demo-popup__layer .ps{min-height:100%;border-radius:0}
.demo-popup__layer :where(.ps-addp,.ps-exit){place-items:start center;padding-top:70px}
@media (max-width:700px){.demo-popup{height:780px;overflow:hidden}}
/* Bars and buttons that stay at the bottom of the screen. */
.demo-dock{position:sticky;bottom:0;z-index:20}
.demo-dock.ps-highlight{outline-offset:-2px;border-radius:0}
.demo-dock--float{height:0;outline:0!important;pointer-events:none}
.demo-dock--float>.ps.ps{position:absolute;right:16px;bottom:16px;left:16px}
.demo-dock--float .ps-chat__stage{min-height:0;padding:0;border:0;background:none;box-shadow:none}
.demo-dock--float .ps-chat__stage:before,.demo-dock--float .ps-chat__stage:after{display:none}
.demo-dock--float .ps-chat__dock{pointer-events:auto}
.mini{display:grid;grid-template-columns:150px minmax(0,1fr);gap:20px;align-items:start}
.mini__img{width:150px;aspect-ratio:1;object-fit:cover;border-radius:12px;display:block}
.mini .pdp__info{gap:8px}
.mini .pdp__atc{flex:none}
.mini__block{position:relative;margin-top:4px;padding:8px;border-radius:12px;background:#fff;box-shadow:0 0 0 2px #fc4c02,0 12px 26px -14px rgba(252,76,2,.55)}
@media (max-width:700px){.stage{padding:16px}.pdp{grid-template-columns:1fr;gap:18px}.demo-head__in{gap:10px;padding:10px 12px}.demo-nav,.demo-head__user{display:none}.demo-head__menu{display:inline-grid}.demo-logo{font-size:17px}.demo-foot__in{padding:14px 16px}.pdp__title{font-size:22px}}
@media (prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important}}
`;

const esc = (text) => String(text ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

/** The demo product's variants (the same ids the section types see). */
function demoVariants(context) {
  return context.product.variants?.length ? context.product.variants : sampleVariants(context);
}

/** @param spot where the block sits (app/sections/spots.js productSpot) */
function productStage(context, blockHtml, highlight, spot = "atc", id = "") {
  const at = (name) => (blockHtml && spot === name ? `<div class="pdp__slot${highlight ? " ps-highlight" : ""}">${blockHtml}</div>` : "");
  const p = context.product;
  const money = (cents) => moneyIn(context, cents);
  const [optionName = "Size", values = ["S", "M", "L", "XL"], selected = 1] = context.option ?? [];
  const variants = demoVariants(context);
  const current = variants[selected] ?? variants[0];
  const images = p.images.slice(0, 4);
  return `<div class="pdp">
  <div class="pdp__gallery"><div class="pdp__media"><img data-demo-main src="${imageSrc(p.featured_image)}" alt="${esc(p.title)}" width="800" height="800"></div><div class="pdp__thumbs">${images
    .map(
      (image, index) =>
        `<button type="button" class="pdp__thumb${index === 0 ? " is-on" : ""}" data-demo-thumb="${imageSrc(image)}" aria-label="Photo ${index + 1}"><img src="${imageSrc(image)}" alt="" width="200" height="200"></button>`,
    )
    .join("")}</div></div>
  <div class="pdp__info">
    <div class="pdp__vendor">${esc(p.vendor ?? "")}</div>
    ${at("badge")}
    <h1 class="pdp__title">${esc(p.title)}</h1>
    ${context.isSample ? `<div class="pdp__stars"><b>★★★★★</b> 4.8 · 1,284 reviews</div>` : ""}
    ${at("title")}
    <div class="pdp__price" data-demo-price>${money(current?.price ?? p.price)}${p.compare_at_price > p.price ? ` <s>${money(p.compare_at_price)}</s>` : ""}</div>
    ${at("price")}
      ${context.option === null ? "" : `<fieldset class="pdp__opts" data-variant-picker>
        <legend class="pdp__label">${esc(optionName)}: <span data-demo-option>${esc(values[selected] ?? "")}</span></legend>
        <div class="pdp__pills">${values
          .map((value, index) => {
            const variant = variants[index];
            const out = variant && variant.available === false;
            return `<label class="pdp__pill${out ? " is-out" : ""}"><input type="radio" form="demo-product-form" name="${esc(optionName)}" value="${esc(value)}" data-variant="${variant?.id ?? ""}"${index === selected ? " checked" : ""}><span>${esc(value)}</span></label>`;
          })
          .join("")}</div>
      </fieldset>`}
    ${at("options")}
    ${at("buy")}
    <form class="pdp__form"${spot === "buy" && blockHtml ? " hidden" : ""} id="demo-product-form" action="/cart/add" method="post" data-demo-form>
      <input type="hidden" name="id" value="${current?.id ?? 11}">
      <div class="pdp__buy">
        <div class="pdp__qty"><button type="button" data-demo-qty="-1" aria-label="Fewer">−</button><input name="quantity" type="number" min="1" value="1" aria-label="Quantity"><button type="button" data-demo-qty="1" aria-label="More">+</button></div>
        <button type="submit" name="add" class="pdp__atc" data-demo-atc>Add to cart</button>
      </div>
    </form>
    ${at("atc")}
    <p class="pdp__desc">${esc(context.description ?? "Thoughtfully made and built to last. Free shipping on orders over €50 and free 30-day returns.")}</p>
    ${at("desc")}
  </div>
</div>${spot === "below" && blockHtml ? belowProduct(context, pageBlock(blockHtml, highlight), id) : `<div class="plp plp--below"><h2 class="home__h2">You may also like</h2>${productGrid(context, 4)}</div>`}`;
}

/** Under the main product: the block, then "You may also like" (recently viewed goes after it). */
function belowProduct(context, block, id) {
  const more = `<h2 class="home__h2">You may also like</h2>${productGrid(context, 4)}`;
  // The jump links need parts of the page to jump to.
  const parts = [
    ["Details", "The fabric, the fit and everything that goes into this product."],
    ["Care", "How to wash and store it so it lasts."],
    ["Shipping & returns", "Delivery times, costs and how to send something back."],
    ["Reviews", "What customers say after wearing it."],
  ];
  const content = id === "jump-nav" ? parts.map(([title, text]) => `<div class="pdp__part"><h2 class="home__h2">${esc(title)}</h2><p>${esc(text)}</p></div>`).join("") : "";
  return `<div class="plp plp--below">${id === "recently-viewed" ? more + block : block + content + more}</div>`;
}

/** The buy box alone (title, price, button) with the block: library cards. */
function miniStage(context, blockHtml) {
  const p = context.product;
  const money = (cents) => moneyIn(context, cents);
  return `<div class="mini"><img class="mini__img" src="${imageSrc(p.featured_image)}" alt=""><div class="pdp__info">
    <h1 class="pdp__title" style="font-size:20px">${p.title}</h1>
    <div class="pdp__price" style="font-size:17px">${money(p.price)}${p.compare_at_price > p.price ? ` <s>${money(p.compare_at_price)}</s>` : ""}</div>
    <div class="pdp__atc" style="padding:11px">Add to cart</div>
    <div class="mini__block">${blockHtml}</div>
  </div></div>`;
}

function cartLines(context) {
  const money = (cents) => moneyIn(context, cents);
  return context.cart.items
    .map(
      (item, index) =>
        `<div class="cart__line"><img src="${imageSrc(item.image)}" alt="" width="64" height="64"><span><b>${esc(item.title)}</b><small>${esc(item.variant_title ?? "")}</small><span class="cart__qty"><button type="button" data-demo-line="${index + 1}" data-demo-step="-1" aria-label="Fewer">−</button><em>${item.quantity}</em><button type="button" data-demo-line="${index + 1}" data-demo-step="1" aria-label="More">+</button></span></span><b>${money(item.final_line_price)}</b></div>`,
    )
    .join("");
}

/** Page types the editor can preview a section on, and the stage each uses. */
const PAGE_STAGES = { product: "product", collection: "collection", cart: "cart", index: "home", search: "search", blog: "blog", article: "article", page: "page" };

/** Demo product cards (collection, search, home), drawn like the theme's cards when known. */
function productGrid(context, count) {
  const money = (cents) => moneyIn(context, cents);
  const pool = context.recommendations?.products ?? [];
  const items = [...pool, ...pool].slice(0, count);
  const card = context.theme?.card;
  const cls = card ? ` plp__card--${card.style} plp__card--${card.align}` : "";
  const quick = (item, index) => {
    if (!card || card.quickAdd === "none") return "";
    if (card.quickAdd === "bulk") return `<span class="plp__qty"><i>−</i><em>0</em><i>+</i></span>`;
    return `<span class="plp__quick">${index % 2 ? "Choose options" : "Add to cart"}</span>`;
  };
  return `<div class="plp__grid${count === 4 ? " plp__grid--row" : ""}">${items
    .map(
      (item, index) =>
        `<a class="plp__card${cls}" href="#"><img src="${imageSrc(item.featured_image)}" alt="" width="400" height="400"><span class="plp__info">${card?.vendor ? `<small>${esc(context.shop?.name ?? "")}</small>` : ""}<b>${esc(item.title)}</b>${card?.rating ? `<small class="plp__stars">★★★★★</small>` : ""}<span>${money(item.price)}${item.compare_at_price > item.price ? ` <s>${money(item.compare_at_price)}</s>` : ""}</span>${quick(item, index)}</span></a>`,
    )
    .join("")}</div>`;
}

/** The collection page's filter and sort bar, when the theme shows one. */
function filterBar(context) {
  const grid = context.theme?.collection;
  if (!grid || (!grid.filtering && !grid.sorting)) return "";
  const filters = grid.filtering
    ? `<span class="plp__filters"><span>Filter:</span><span class="demo-switch">Availability${CHEVRON}</span><span class="demo-switch">Price${CHEVRON}</span></span>`
    : "<span></span>";
  const sort = grid.sorting ? `<span class="plp__filters"><span>Sort by:</span><span class="demo-switch">Most relevant${CHEVRON}</span><span>8 products</span></span>` : "";
  return `<div class="plp__bar">${filters}${sort}</div>`;
}

const pageBlock = (blockHtml, highlight) => (blockHtml ? `<div class="${highlight ? "ps-highlight" : ""}">${blockHtml}</div>` : "");

/** A collection page (PLP): title, the section, then a product grid. */
function collectionStage(context, blockHtml, highlight) {
  const title = context.collection?.title ?? "All products";
  const bar = filterBar(context);
  return `<div class="plp"><h1>${esc(title)}</h1>${bar ? "" : `<p class="plp__count">8 products</p>`}${pageBlock(blockHtml, highlight)}${bar}${productGrid(context, 8)}</div>`;
}

/**
 * Photos for the demo pages: the sample store's own, or the merchant's store
 * photos (products, then collections) when previewing with their store.
 */
function storePhotos(context) {
  return [...(context.recommendations?.products ?? []).map((item) => item.featured_image), ...(context.collections ?? []).map((item) => item.image)]
    .filter(Boolean)
    .map(imageSrc);
}

/** The home page: hero banner, the section, best sellers. */
function homeStage(context, blockHtml, highlight, id = "") {
  const spot = homeSpot(id);
  const block = pageBlock(blockHtml, highlight);
  const hero = context.isSample ? photo(["demo/slide-1.jpg"], "home-hero") : (storePhotos(context)[0] ?? "");
  const [eyebrow, title, cta] = context.isSample ? ["New season", "Merino for every day", "Shop new in"] : ["New in", `Welcome to ${context.shop?.name ?? "our store"}`, "Shop now"];
  const banner = `<div class="home__hero" style="background-image:linear-gradient(90deg,rgba(0,0,0,.38),transparent 70%),url('${hero}')"><div><small>${esc(eyebrow)}</small><h1>${esc(title)}</h1><a href="#" class="pdp__atc">${esc(cta)}</a></div></div>`;
  // The product tabs are the best sellers themselves.
  const products = id === "product-tabs" ? "" : `<h2 class="home__h2">Best sellers</h2>${productGrid(context, 4)}`;
  const parts = { hero: [block, products], top: [block, banner, products], low: [banner, products, block], under: [banner, block, products] }[spot];
  return `<div class="plp plp--home">${parts.join("")}</div>`;
}

/** Search results: the query, the section, matching products. */
function searchStage(context, blockHtml, highlight) {
  const first = context.recommendations?.products?.[0]?.title ?? "";
  const query = context.isSample ? "merino" : (first.split(/\s+/).find((word) => word.length > 2) ?? first).toLowerCase();
  return `<div class="plp plp--search"><h1>Search results</h1><div class="search__box"><span>${esc(query)}</span><b>Search</b></div><p class="plp__count">6 results for “${esc(query)}”</p>${pageBlock(blockHtml, highlight)}${productGrid(context, 6)}</div>`;
}

const SAMPLE_POSTS = [
  ["How to care for merino", "demo/blog-1.jpg", "Wash cold, dry flat and your merino keeps its shape for years."],
  ["Layering for cold mornings", "demo/blog-2.jpg", "Three layers that keep you warm without the bulk."],
  ["Where our wool comes from", "demo/blog-3.jpg", "A visit to the farms behind every Northwind piece."],
];
const STORE_POSTS = [
  ["How to choose the right size", "Our quick guide to finding your perfect fit, first time."],
  ["New arrivals this season", "A first look at the pieces we are most excited about."],
  ["Behind the scenes", "How we pick, test and pack every order."],
];

/** Blog posts with photos: the sample journal, or neutral posts with the merchant's photos. */
function posts(context) {
  if (context.isSample) return SAMPLE_POSTS.map(([title, file, text], index) => ({ title, text, image: photo([file], `post-${index}`) }));
  const photos = storePhotos(context);
  return STORE_POSTS.map(([title, text], index) => ({ title, text, image: photos[index % Math.max(1, photos.length)] ?? "" }));
}

/** A blog page: the blog title, the section, post cards. */
function blogStage(context, blockHtml, highlight) {
  return `<div class="plp"><h1>${context.isSample ? "Journal" : "Blog"}</h1><p class="plp__count">Stories, guides and tips</p>${pageBlock(blockHtml, highlight)}<div class="blog__grid">${posts(context)
    .map(
      (post, index) =>
        `<a class="blog__card" href="#">${post.image ? `<img src="${post.image}" alt="" width="600" height="400">` : ""}<small>${index + 3} min read</small><b>${esc(post.title)}</b><span>${esc(post.text)}</span></a>`,
    )
    .join("")}</div></div>`;
}

/** An article: title, byline, text, the section in the flow of the text. */
function articleStage(context, blockHtml, highlight, id = "") {
  // A summary opens the article; everything else sits in the flow of the text.
  const first = id === "article-summary";
  const [post] = posts(context);
  const text = context.isSample
    ? ["Merino is naturally soft, breathable and resists odour, so it needs less washing than you might think. A good airing between wears is often enough.", "When it is time to wash, use a cold, gentle cycle with a wool detergent, then dry it flat in the shade.", "Store your knits folded rather than hung, and they keep their shape season after season."]
    : ["Finding the right fit starts with a few simple measurements. Take them in the morning, over light clothing, with a soft tape.", "Compare them with the size chart on each product page. Between two sizes? Pick the larger one for a relaxed fit.", "Still not sure? Our team is happy to help, and exchanges are easy."];
  return `<article class="article"><small>${context.isSample ? "Journal" : "Blog"} · 4 min read</small><h1>${esc(post.title)}</h1>${post.image ? `<img src="${post.image}" alt="" width="900" height="500">` : ""}${first ? pageBlock(blockHtml, highlight) : ""}<p>${esc(text[0])}</p><p>${esc(text[1])}</p>${first ? "" : pageBlock(blockHtml, highlight)}<p>${esc(text[2])}</p></article>`;
}

/** A content page (About us, FAQ…): title and text with the section. */
function contentPageStage(context, blockHtml, highlight) {
  const name = esc(context.shop?.name ?? "Northwind");
  const text = context.isSample
    ? [`${name} makes everyday basics from merino wool: soft, warm in winter, cool in summer, and made to last.`, "We work with a small number of farms and mills, and we ship every order carbon-neutral."]
    : [`Welcome to ${name}. We choose every product with care, so you get quality you can rely on.`, "We pack and ship your order quickly, and our team is here if you need anything."];
  return `<article class="article"><h1>About us</h1><p>${text[0]}</p><p>${esc(text[1])}</p>${pageBlock(blockHtml, highlight)}<p>Questions? Our team answers within one working day.</p></article>`;
}

/**
 * The merchant's live theme look over the demo page (app/services/theme-style.server.ts):
 * fonts, page colours, header and announcement bar colours, buttons, page width.
 * The theme's CSS variables are set too, so sections that read them (e.g.
 * --font-heading-family) pick them up as on the store.
 */
function themeStyleCss(theme) {
  if (!theme) return { head: "", css: "" };
  const font = (item, fallback) => (item ? `"${item.family.replace(/"/g, "")}",${fallback}` : "");
  const body = font(theme.bodyFont, 'ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif');
  const heading = font(theme.headingFont, body || "inherit");
  const width = theme.pageWidth;
  const rules = [];
  const vars = [];
  if (body) vars.push(`--font-body-family:${body}`);
  if (heading) vars.push(`--font-heading-family:${heading}`);
  if (vars.length) rules.push(`:root{${vars.join(";")}}`);
  const bodyRule = [body && `font-family:${body}`, theme.background && `background:${theme.background}`, theme.text && `color:${theme.text}`, theme.bodySize && `font-size:${theme.bodySize}px`].filter(Boolean);
  if (bodyRule.length) rules.push(`body{${bodyRule.join(";")}}`);
  const headingRule = [heading && `font-family:${heading}`, theme.headingFont && `font-weight:${theme.headingFont.weight}`, theme.headingFont?.italic && "font-style:italic", theme.heading && `color:${theme.heading}`].filter(Boolean);
  // Type selectors, like the theme's own: a section's heading styles still win, as on the store.
  if (headingRule.length) rules.push(`h1,h2,h3,h4,h5{${headingRule.join(";")}}`);
  if (headingRule.length) rules.push(`.stage .pdp__title,.stage .home__h2,.demo-logo{${headingRule.join(";")}}`);
  // Page titles at the theme's size (Dawn-style h1: 40px × heading scale on desktop).
  const scale = theme.headingScale ?? 1;
  rules.push(`.plp h1,.cart h1,.article h1{font-size:${Math.round(40 * scale)}px;letter-spacing:0;line-height:1.2}`);
  rules.push(`.stage .pdp__title{font-size:${Math.round(32 * scale)}px;letter-spacing:0}`);
  rules.push(`@media (max-width:749px){.plp h1,.cart h1,.article h1{font-size:${Math.round(30 * scale)}px}.stage .pdp__title{font-size:${Math.round(26 * scale)}px}}`);
  if (theme.text) rules.push(`.demo-nav,.plp__count,.pdp__desc,.demo-foot{color:${theme.text};opacity:.85}`);
  if (theme.background) rules.push(`.demo-head,.demo-foot{background:${theme.background}}`);
  if (theme.header?.background || theme.header?.text) {
    rules.push(`.demo-head{${[theme.header.background && `background:${theme.header.background}`, "border-color:transparent"].filter(Boolean).join(";")}}`);
    if (theme.header.text) rules.push(`.demo-head,.demo-head a,.demo-head .demo-logo,.demo-nav,.demo-nav a,.demo-icon{color:${theme.header.text};opacity:1}`);
  }
  const announce = theme.announcement;
  if (announce) rules.push(`.demo-announce{padding:9px 16px;text-align:center;font-size:13px;letter-spacing:.04em;background:${announce.background ?? theme.header?.background ?? "#1c1b1f"};color:${announce.color ?? theme.header?.text ?? "#fff"}}`);
  if (theme.buttonBackground || theme.buttonText || theme.buttonRadius !== undefined) {
    rules.push(`.pdp__atc{${[theme.buttonBackground && `background:${theme.buttonBackground}`, theme.buttonText && `color:${theme.buttonText}`, theme.buttonRadius !== undefined && `border-radius:${theme.buttonRadius}px`].filter(Boolean).join(";")}}`);
  }
  // Theme product grids: the collection template's products per row (4 / 2 by default).
  const columns = theme.collection?.columns ?? 4;
  const columnsMobile = theme.collection?.columnsMobile ?? 2;
  rules.push(`.plp__grid{grid-template-columns:repeat(${columns},minmax(0,1fr))}@media (max-width:749px){.plp__grid{grid-template-columns:repeat(${columnsMobile},minmax(0,1fr))}}`);
  if (theme.buttonRadius !== undefined) rules.push(`:root{--demo-btn-radius:${theme.buttonRadius}px}`);
  rules.push(`.plp__card b{font-weight:${theme.headingFont?.weight ?? 400}}`);
  rules.push(`.demo-logo{font-size:24px;letter-spacing:0}`);
  if (theme.cardRadius !== undefined) rules.push(`.plp__card img,.blog__card img{border-radius:${theme.cardRadius}px}`);
  // One page-width box for header, content and footer (Dawn's .page-width: border-box,
  // 50px side padding from 750px, 15px below), so their left edges line up as on the store.
  const pageWidth = width ?? 1200;
  rules.push(`.stage:not(.stage--bare){padding-left:0;padding-right:0;overflow-x:clip}`);
  rules.push(`.demo-head__in,.demo-foot__in,.plp,.pdp,.cart{max-width:${pageWidth}px;margin-left:auto;margin-right:auto;box-sizing:border-box;padding-left:50px;padding-right:50px}`);
  rules.push(`.article{box-sizing:border-box;max-width:826px;padding-left:50px;padding-right:50px}`);
  rules.push(`@media (max-width:749px){.demo-head__in,.demo-foot__in,.plp,.pdp,.cart,.article{padding-left:15px;padding-right:15px}}`);
  // Cart: full page width, summary and checkout on the right (Dawn's cart footer).
  rules.push(`.cart__total,.cart>.pdp__atc{justify-self:end;box-sizing:border-box;width:min(100%,360px)}`);
  // Home: the image banner runs edge to edge, right under the header.
  rules.push(`.home__hero{border-radius:0;margin:-28px calc(50% - 50vw) 0;min-height:420px;padding:56px max(15px,calc(50vw - ${pageWidth / 2}px + 50px))}`);
  // Theme buttons use the body weight, not bold.
  rules.push(`.pdp__atc,.search__box b{font-weight:${theme.bodyFont?.weight ?? 400};letter-spacing:.06em}`);
  if (theme.footer?.background || theme.footer?.text) {
    rules.push(`.demo-foot{${[theme.footer.background && `background:${theme.footer.background}`, theme.footer.text && `color:${theme.footer.text}`, "opacity:1", "border-color:transparent"].filter(Boolean).join(";")}}`);
    if (theme.footer.text) rules.push(`.demo-foot .demo-logo{color:${theme.footer.text}}`);
  }
  rules.push(`.demo-logo--sm{font-size:18px}`);
  const head = theme.fontsHref
    ? `<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="${esc(theme.fontsHref)}">`
    : "";
  return { head, css: rules.join("\n") };
}

/** Builders of the demo pages the editor's page picker adds. */
const PAGE_BUILDERS = { collection: collectionStage, home: homeStage, search: searchStage, blog: blogStage, article: articleStage, page: contentPageStage };

function cartStage(context, blockHtml, highlight, id = "") {
  if (id === "empty-cart") return `<div class="cart cart--empty"><div class="cart__head"><h1>Your cart is empty</h1></div>${pageBlock(blockHtml, highlight)}</div>`;
  const money = (cents) => moneyIn(context, cents);
  return `<div class="cart"><div class="cart__head"><h1>Your cart</h1><a href="/collections/all">Continue shopping</a></div><div data-demo-lines>${cartLines(context)}</div><div class="${highlight ? "ps-highlight" : ""}">${blockHtml}</div><div class="cart__total"><span>Subtotal</span><span data-demo-subtotal>${money(context.cart.total_price)}</span></div><a href="/checkout" class="pdp__atc" data-demo-checkout>Check out</a></div>`;
}

const moneyIn = (context, cents) => money(cents, { currency: context.shop?.currency ?? "EUR" });

const ICONS = {
  search: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/></svg>',
  user: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20c1.3-3.6 4.2-5.4 7.5-5.4s6.2 1.8 7.5 5.4"/></svg>',
  bag: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M5 8h14l-1.2 12H6.2z"/><path d="M9 8V6.5a3 3 0 0 1 6 0V8" stroke-linecap="round"/></svg>',
  menu: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg>',
};

const PAGE_HEAD = (context) =>
  `${context.theme?.announcement ? `<div class="demo-announce">${esc(context.theme.announcement.text)}</div>` : ""}<header class="demo-head"><div class="demo-head__in"><button type="button" class="demo-icon demo-head__menu" aria-label="Menu">${ICONS.menu}</button><a href="/" class="demo-logo">${esc(context.shop.name)}</a><nav class="demo-nav">${
    // The theme's own header menu when the app may read it; else the store's collections.
    context.theme?.menu?.length
      ? context.theme.menu.map((title) => `<a href="#">${esc(title)}</a>`).join("")
      : (context.collections ?? [])
          .slice(0, 4)
          .map((collection) => `<a href="/collections/${collection.handle}">${esc(collection.title)}</a>`)
          .join("")
  }</nav><div class="demo-head__icons">${headerSwitchers(context)}<button type="button" class="demo-icon" aria-label="Search">${ICONS.search}</button><button type="button" class="demo-icon demo-head__user" aria-label="Account">${ICONS.user}</button><a href="/cart" class="demo-icon demo-cart" data-demo-cart-open aria-label="Cart">${ICONS.bag}<span class="demo-cart__count" data-demo-count>${context.cart.item_count}</span></a></div></div></header>`;

const CURRENCY_SIGNS = { USD: "$", CAD: "$", AUD: "$", NZD: "$", EUR: "€", GBP: "£", JPY: "¥", INR: "₹", CHF: "CHF", SEK: "kr", DKK: "kr", NOK: "kr", BDT: "৳" };
const CHEVRON = '<svg viewBox="0 0 10 6" width="10" height="6" aria-hidden="true"><path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.4"/></svg>';

/** Country/currency and language switchers, when the theme shows them in its header. */
function headerSwitchers(context) {
  const on = context.theme?.switchers;
  const currency = context.shop?.currency ?? "USD";
  const parts = [];
  if (on?.country) parts.push(`<span class="demo-switch">${esc(currency)} ${esc(CURRENCY_SIGNS[currency] ?? "")}${CHEVRON}</span>`);
  const languages = context.languages ?? [];
  const current = languages.find((item) => item.locale === context.request.locale.iso_code) ?? languages.find((item) => item.primary);
  // The editors' previews: a working switcher, also when the theme hides its own.
  if (context.languageMenu && current && languages.length > 1) parts.push(languageMenu(languages, current));
  else if (on?.language) parts.push(`<span class="demo-switch">${esc(current?.name ?? "English")}${CHEVRON}</span>`);
  return parts.join("");
}

function languageMenu(languages, current) {
  const items = languages
    .map((item) => `<button type="button" data-demo-lang="${esc(item.locale)}"${item === current ? ' aria-current="true"' : ""}>${esc(item.name)}</button>`)
    .join("");
  return `<details class="demo-lang"><summary class="demo-switch" aria-label="Language: ${esc(current.name)}"><span class="demo-lang__name">${esc(current.name)}</span><span class="demo-lang__code">${esc(current.locale.split("-")[0].toUpperCase())}</span>${CHEVRON}</summary><div class="demo-lang__menu">${items}</div></details>`;
}

/** Tells the editor which language was picked: it re-renders the preview (PREVIEW_LANGUAGE_MESSAGE in utils/languages.ts, components/PreviewLanguage.tsx). */
const LANGUAGE_SCRIPT = `<script>document.addEventListener("click",function(e){var t=e.target.closest?e.target:null,b=t&&t.closest("[data-demo-lang]"),d=document.querySelector(".demo-lang");if(b){parent.postMessage({type:"elx:preview-language",locale:b.getAttribute("data-demo-lang")},location.origin==="null"?"*":location.origin);d.open=false}else if(d&&d.open&&!(t&&t.closest(".demo-lang")))d.open=false},true);document.addEventListener("keydown",function(e){var d=document.querySelector(".demo-lang");if(e.key==="Escape"&&d)d.open=false})</script>`;

const PAGE_FOOT = (context) =>
  `<footer class="demo-foot"><div class="demo-foot__in"><span class="demo-logo demo-logo--sm">${esc(context.shop.name)}</span><span>${
    context.isSample ? "Free shipping over €50 · 30-day returns · Secure checkout" : `© ${new Date().getFullYear()}, ${esc(context.shop.name)} · Powered by Shopify`
  }</span></div></footer>`;

/** Static previews have no store: answer store URLs with a local 404 (same result for sections, no network request or console error). */
const STORE_FETCH_STUB = `<script>(()=>{const f=window.fetch;window.fetch=(u,o)=>{const p=new URL(String(u&&u.url||u),location.href).pathname;return /^\\/(products|cart|recommendations|collections|search)\\b/.test(p)?Promise.resolve(new Response("{}",{status:404,headers:{"Content-Type":"application/json"}})):f(u,o)}})()</script>`;

/**
 * Static previews (thumbnails): store URLs answer a local 404, except the products and
 * collections the merchant picked, so JS sections still show them.
 */
function staticFetchStub(context, absolute = (text) => text) {
  const picked = context.pickedProducts ?? [];
  if (!picked.length) return STORE_FETCH_STUB;
  const products = Object.fromEntries(picked.map((item) => [item.demo.handle, { ...item.demo, price_min: item.liquid.price, price_max: item.liquid.price }]));
  const data = absolute(JSON.stringify({ products, collections: context.collectionProducts ?? {} }).replace(/</g, "\\u003c"));
  return `<script>(()=>{const D=${data};const f=window.fetch;const j=(b,s=200)=>Promise.resolve(new Response(JSON.stringify(b),{status:s,headers:{"Content-Type":"application/json"}}));window.fetch=(u,o)=>{const p=new URL(String(u&&u.url||u),location.href).pathname;let m=p.match(/^\\/products\\/([^/.?]+)(\\.js|\\.json)?$/);if(m){const x=D.products[m[1]];return x?j(m[2]===".json"?{product:x}:x):j({},404)}m=p.match(/^\\/collections\\/([^/]+)\\/products\\.json$/);if(m&&D.collections[m[1]]){const d=v=>v==null?null:(v/100).toFixed(2);return j({products:D.collections[m[1]].map(h=>D.products[h]).filter(Boolean).map(x=>({id:x.id,title:x.title,handle:x.handle,vendor:x.vendor,product_type:x.type,tags:[],variants:x.variants.map(v=>({...v,price:d(v.price),compare_at_price:d(v.compare_at_price)})),images:x.images.map(s=>({src:s}))}))})}return /^\\/(products|cart|recommendations|collections|search)\\b/.test(p)?j({},404):f(u,o)}})()</script>`;
}

/** The cart drawer of the interactive demo (filled by the demo runtime). */
const CART_DRAWER = `<div class="demo-drawer cart-drawer" id="CartDrawer" hidden><div class="demo-drawer__scrim" data-demo-close></div><aside class="demo-drawer__panel" role="dialog" aria-modal="true" aria-label="Your cart"><div class="demo-drawer__head"><strong>Your cart</strong><button type="button" class="demo-icon" data-demo-close aria-label="Close">✕</button></div><div class="demo-drawer__lines" data-demo-drawer-lines></div><div class="demo-drawer__foot"><div class="cart__total"><span>Subtotal</span><span data-demo-subtotal></span></div><a href="/checkout" class="pdp__atc" data-demo-checkout>Check out</a><a href="/cart" class="demo-drawer__view" data-demo-close>Continue shopping</a></div></aside></div><div class="demo-toast" data-demo-toast role="status" aria-live="polite"></div>`;

/**
 * A complete HTML document showing the block, for an iframe's srcdoc.
 * stage: "product" (beside a product), "cart", "section" (a page section),
 * "header" (above the page header), "popup" (open over the product page) or
 * "bare" (the block alone). Where it sits on the page: app/sections/spots.js.
 */
/**
 * @param {string} handle
 * @param {{ settings?: Record<string, unknown>, context?: ReturnType<typeof sampleContext>, stage?: string, page?: string, highlight?: boolean, assetBase?: string, css?: string, interactive?: boolean, thumb?: boolean, state?: string, locale?: string, raw?: { html: string, asset: string } | null }} [options]
 *   css: the widget's custom CSS, already scoped to data-ps-widget="PREVIEW".
 */
export async function previewDocument(handle, { settings = {}, context: given = sampleContext(), stage: givenStage = "product", page = "", highlight = false, assetBase = "/", css = "", interactive = false, thumb = false, state = "", locale, raw = null } = {}) {
  // `page`: preview on another page type (editor's page picker). Like the
  // storefront, pages other than product pages have no product.
  let context = given;
  let stage = givenStage;
  if (page && PAGE_STAGES[page]) {
    stage = PAGE_STAGES[page];
    const collection = page === "collection" ? (given.pageCollection ?? given.collections?.[0] ?? { handle: "all", title: "All products" }) : undefined;
    context = {
      ...given,
      // The spotlight brings its own product: its sample falls back to the page's.
      ...(page === "product" || handle === "product-spotlight" ? {} : { product: undefined, noProduct: true }),
      ...(collection ? { collection } : {}),
      request: { ...given.request, page_type: page },
    };
  }
  // The page's language, like the storefront's request.locale; `locale` given = the header's switcher works.
  const languages = context.languages ?? [];
  const language = languages.find((item) => item.locale === locale) ?? languages.find((item) => item.primary);
  const iso = language?.locale ?? "en";
  context = { ...context, languageMenu: locale !== undefined, request: { ...context.request, locale: { iso_code: iso } } };
  // `raw`: ready-made block HTML plus one extension asset (ELX Bundles: the storefront widget on the store's page).
  // A page section's own demo: the page it belongs on, with the page around it.
  if (stage === "section") stage = PAGE_STAGES[ownPage(handle, "section")];
  const { html, schema } = raw ? { html: raw.html, schema: null } : await renderBlockHtml(handle, { settings, context, css });
  const { css: assetCss, js } = raw ? { css: "", js: readAsset(raw.asset) } : blockAssets(schema);
  const head = PAGE_HEAD(context);
  const foot = PAGE_FOOT(context);
  // Pop-ups open over the page and docked bars stick to its bottom: neither takes a spot in it.
  const popup = givenStage === "popup";
  if (stage === "popup") stage = "product";
  const docked = !raw && !popup && stage !== "bare" && isDocked(handle);
  const block = popup || docked ? "" : html;
  let body;
  if (stage === "product") body = `${head}<main class="stage">${productStage(context, block, highlight, raw ? "atc" : productSpot(handle, givenStage), handle)}</main>${foot}`;
  else if (stage === "mini") body = `<div class="stage stage--bare">${miniStage(context, html)}</div>`;
  else if (PAGE_BUILDERS[stage]) body = `${head}<main class="stage">${PAGE_BUILDERS[stage](context, block, highlight, handle)}</main>${foot}`;
  else if (stage === "cart") body = `${head}<main class="stage">${cartStage(context, block, highlight, handle)}</main>${foot}`;
  else if (stage === "header") body = `<div class="${highlight ? "ps-highlight ps-highlight--flush" : ""}">${html}</div>${head}<main class="stage">${productStage(context, "", false)}</main>${foot}`;
  else body = `<div class="stage stage--bare">${html}</div>`;
  if (popup) body = `<div class="demo-popup">${body}<div class="demo-popup__layer">${html}</div></div>`;
  if (docked) body += `<div class="demo-dock${handle === "chat-button" ? " demo-dock--float" : ""}${highlight ? " ps-highlight" : ""}">${html}</div>`;
  if (interactive) body += CART_DRAWER;
  // Blocks that load data in the browser (product recommendations, the cart)
  // read it from here in previews instead of the store's endpoints.
  const cartItems = context.cart.items.map((item) => ({
    title: item.title,
    product_title: item.title,
    quantity: item.quantity,
    price: item.final_line_price / (item.quantity || 1),
    final_line_price: item.final_line_price,
    image: imageSrc(item.image),
  }));
  const previewData = {
    currency: context.shop.currency,
    recommendations: context.recommendations.products.map((item) => ({
      id: item.id,
      title: item.title,
      url: item.url,
      price: item.price,
      compare_at_price: item.compare_at_price,
      image: imageSrc(item.featured_image),
      variant_id: item.selected_or_first_available_variant?.id,
    })),
    cart: { item_count: context.cart.item_count, total_price: context.cart.total_price, items: cartItems },
  };
  const data = JSON.stringify(previewData).replace(/</g, "\\u003c");
  // Sample photos are "samples/…": make them absolute against assetBase, so
  // they never depend on how the frame resolves <base> (an about:srcdoc frame
  // can fall back to the admin page's URL, e.g. /app/samples/…).
  // Served by app/routes/preview-img.$.tsx (browser-cached); thumbnails get the small copies.
  const imgBase = assetBase.startsWith("file:") ? `${assetBase}samples/${thumb ? "_t/" : ""}` : `${assetBase}preview-img/${thumb ? "t" : "f"}/`;
  const absolute = (text) => text.replace(/(["'(\s,])samples\//g, `$1${imgBase}`);
  body = absolute(body);
  const previewJson = absolute(data);
  const demo = interactive ? `<script>window.PS_DEMO=${absolute(JSON.stringify(demoData(given)).replace(/</g, "\\u003c"))};</script><script>${readDemoRuntime()}</script>` : staticFetchStub(given, absolute);
  const theme = themeStyleCss(context.theme);
  return `<!doctype html><html lang="${esc(iso)}"><head><meta charset="utf-8"><base href="${assetBase}"><meta name="viewport" content="width=device-width,initial-scale=1">${theme.head}<style>${STAGE_CSS}${theme.css}</style><style>${assetCss}</style></head><body class="${interactive ? "is-demo" : ""}">${body}<script>window.PS_PREVIEW_DATA=${previewJson};${state ? `window.PS_PREVIEW_STATE=${JSON.stringify(String(state))};` : ""}</script>${demo}${context.languageMenu ? LANGUAGE_SCRIPT : ""}<script>${js}</script></body></html>`;
}

/** First of each product id (and handle): the page product wins over a picked copy. */
function uniqueProducts(list) {
  const seen = new Set();
  return list.filter((item) => {
    const keys = [`id:${item.id}`, item.handle && `h:${item.handle}`].filter(Boolean);
    if (keys.some((key) => seen.has(key))) return false;
    keys.forEach((key) => seen.add(key));
    return true;
  });
}

/** The demo store's catalog and cart for the runtime (app/preview/demo-store.js). */
function demoData(context) {
  const p = context.product;
  const variants = demoVariants(context);
  const handleOf = (title) => String(title).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const main = {
    id: p.id ?? 1,
    handle: p.handle || handleOf(p.title),
    title: p.title,
    vendor: p.vendor,
    type: p.type,
    featured_image: imageSrc(p.featured_image),
    images: p.images.map(imageSrc),
    options: [context.option?.[0] ?? "Title"],
    available: true,
    variants: variants.map((variant) => ({ ...variant, price: variant.price ?? p.price, compare_at_price: variant.compare_at_price ?? p.compare_at_price })),
  };
  const recs = context.recommendations.products.map((item) => ({
    id: item.id,
    handle: handleOf(item.title),
    title: item.title,
    vendor: context.shop.name,
    type: "",
    featured_image: imageSrc(item.featured_image),
    images: [imageSrc(item.featured_image)],
    options: ["Title"],
    available: true,
    variants: [
      { id: item.selected_or_first_available_variant?.id ?? item.id + 100, title: "Default Title", option1: "Default Title", price: item.price, compare_at_price: item.compare_at_price, available: true },
    ],
  }));
  const selected = variants[context.option?.[2] ?? 0] ?? variants[0];
  return {
    currency: context.shop.currency ?? "EUR",
    locale: CURRENCY_LOCALE[context.shop.currency ?? "EUR"] ?? "en-US",
    // `extraProducts`: more products the cart must know (ELX Bundles: set items, gifts, box picks).
    products: uniqueProducts([main, ...recs, ...(context.extraProducts ?? []), ...(context.pickedProducts ?? []).map((item) => item.demo)]),
    // Picked collections: handle → their product handles (/collections/<h>/products.json).
    collections: context.collectionProducts ?? {},
    // Starts like the sample cart: the hoodie and a beanie.
    cart: [
      { id: selected.id, quantity: 1 },
      ...(recs[0] ? [{ id: recs[0].variants[0].id, quantity: 1 }] : []),
    ],
  };
}

const RUNTIME_CANDIDATES = [path.resolve(here, "demo-store.js"), path.resolve(process.cwd(), "app/preview/demo-store.js")];
function readDemoRuntime() {
  const file = RUNTIME_CANDIDATES.find((candidate) => fs.existsSync(candidate));
  return file ? fs.readFileSync(file, "utf8").replace(/<\/script/gi, "<\\/script") : "";
}

/** The configured Liquid engine (tests). */
export { engine as liquid };
