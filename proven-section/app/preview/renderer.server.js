// Renders the theme extension's real Liquid blocks outside Shopify, so the
// admin previews (and the QA screenshots) show exactly what shoppers get.
// Shopify-only filters and objects are imitated with sample data, or with
// the merchant's own product when the admin passes one in.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Liquid } from "liquidjs";

const here = path.dirname(fileURLToPath(import.meta.url));
// Built server code lives elsewhere: look for the extension from the cwd too.
const CANDIDATES = [
  path.resolve(here, "../../extensions/proven-sections"),
  path.resolve(process.cwd(), "extensions/proven-sections"),
];
export const EXTENSION_DIR =
  CANDIDATES.find((dir) => fs.existsSync(dir)) ?? CANDIDATES[1];
const BLOCKS_DIR = path.join(EXTENSION_DIR, "blocks");
const ASSETS_DIR = path.join(EXTENSION_DIR, "assets");
const DEFS_CANDIDATES = [
  path.resolve(here, "../widgets/defs"),
  path.resolve(process.cwd(), "app/widgets/defs"),
];
const DEFS_DIR = DEFS_CANDIDATES.find((dir) => fs.existsSync(dir)) ?? DEFS_CANDIDATES[1];

const SCHEMA_RE = /{%-?\s*schema\s*-?%}([\s\S]*?){%-?\s*endschema\s*-?%}/;

const engine = new Liquid({
  root: [path.join(EXTENSION_DIR, "snippets")],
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
export function sampleImage(seed = "product", label = "") {
  const hue = [...seed].reduce((sum, char) => sum + char.charCodeAt(0), 0) % 360;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600"><defs><linearGradient id="a" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue},38%,93%)"/><stop offset="1" stop-color="hsl(${(hue + 30) % 360},34%,84%)"/></linearGradient><linearGradient id="b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="hsl(${hue},30%,46%)"/><stop offset="1" stop-color="hsl(${hue},34%,34%)"/></linearGradient></defs><rect width="600" height="600" fill="url(#a)"/><ellipse cx="300" cy="500" rx="170" ry="22" fill="hsl(${hue},25%,60%)" opacity=".25"/><path d="M215 165c20-22 50-32 85-32s65 10 85 32l70 62-38 52-32-24v210H215V255l-32 24-38-52z" fill="url(#b)"/><path d="M262 140c8 26 22 38 38 38s30-12 38-38" fill="none" stroke="hsl(${hue},30%,80%)" stroke-width="9" stroke-linecap="round"/>${label ? `<text x="300" y="560" text-anchor="middle" font-family="Arial" font-size="26" fill="hsl(${hue},20%,30%)">${label}</text>` : ""}</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/** Every block in the extension with its parsed schema. */
export function listBlocks() {
  return fs
    .readdirSync(BLOCKS_DIR)
    .filter((file) => file.endsWith(".liquid"))
    .map((file) => readBlock(file.replace(/\.liquid$/, "")));
}

export function readBlock(handle) {
  const file = path.join(BLOCKS_DIR, `${handle}.liquid`);
  const source = fs.readFileSync(file, "utf8");
  const match = source.match(SCHEMA_RE);
  const schema = match ? JSON.parse(match[1]) : { name: handle, settings: [] };
  // The real settings live in the app (app/widgets/defs); the theme block
  // itself only has a widget ID.
  const defsFile = path.join(DEFS_DIR, `${handle}.json`);
  const defs = fs.existsSync(defsFile)
    ? JSON.parse(fs.readFileSync(defsFile, "utf8"))
    : { name: schema.name, settings: schema.settings ?? [] };
  return { handle, source, schema, defs };
}

/** The block's settings with every default filled in. */
export function defaultSettings(schema) {
  const settings = {};
  for (const setting of schema.settings ?? []) {
    if (!setting.id) continue;
    settings[setting.id] =
      setting.default ?? (setting.type === "checkbox" ? false : setting.type === "range" ? setting.min : "");
  }
  return settings;
}

function readAsset(name) {
  const file = path.join(ASSETS_DIR, name);
  return fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
}

// Curated sample photos (public/samples), served by the app at /samples/.
const SAMPLES_DIR = [path.resolve(here, "../../public/samples"), path.resolve(process.cwd(), "public/samples")].find((dir) =>
  fs.existsSync(dir),
);
/**
 * The sample stores merchants can preview sections in (photos in
 * public/samples[/<store>]). Fashion is the default.
 */
export const SAMPLE_STORES = {
  fashion: {
    label: "Fashion",
    shop: "Northwind",
    dir: "",
    product: { title: "Everyday Merino Hoodie", type: "Hoodie", price: 5900, compare: 7900, variant: "M / Forest", option: ["Size", ["S", "M", "L", "XL"], 1] },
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
    callouts: null,
  },
  beauty: {
    label: "Beauty",
    shop: "Lumea",
    dir: "beauty/",
    product: { title: "Glow Renewal Serum", type: "Serum", price: 4200, compare: 5600, variant: "30 ml", option: ["Size", ["15 ml", "30 ml", "50 ml"], 1] },
    recs: [
      ["Barrier Repair Cream", 3800, null, "rec-1.jpg"],
      ["Pink Clay Mask", 2600, 3200, "rec-2.jpg"],
      ["Tinted Lip Balm Duo", 1800, null, "rec-3.jpg"],
      ["Jade Facial Roller", 2400, null, "rec-4.jpg"],
    ],
    collections: [
      ["Serums", "col-1.jpg"],
      ["Moisturisers", "col-2.jpg"],
      ["Masks", "col-3.jpg"],
      ["Body care", "col-4.jpg"],
      ["New in", "col-5.jpg"],
      ["Gift sets", "col-6.jpg"],
    ],
    description: "15% vitamin C with hyaluronic acid for brighter, plumper skin in four weeks. Vegan and cruelty-free.",
    callouts: {
      eyebrow: "Made to work",
      heading: "Every detail, designed for your skin",
      spots: [
        [48, 15, "Precision dropper", "One squeeze, exactly the right dose. No waste."],
        [56, 30, "Airtight collar", "Keeps the vitamin C fresh for months after opening."],
        [37, 53, "UV-filter glass", "Frosted glass protects the formula from light."],
        [58, 72, "Fully recyclable", "Glass, cap and box all go in household recycling."],
      ],
    },
  },
  home: {
    label: "Home",
    shop: "Haven",
    dir: "home/",
    product: { title: "Sage Ceramic Table Lamp", type: "Lamp", price: 8900, compare: 11900, variant: "Sage / EU plug", option: ["Colour", ["Sage", "Oat", "Terracotta"], 0] },
    recs: [
      ["Linen Cushion", 3900, null, "rec-1.jpg"],
      ["Terracotta Vase", 4500, 5900, "rec-2.jpg"],
      ["Amber Soy Candle", 2800, null, "rec-3.jpg"],
      ["Chunky Knit Throw", 7900, null, "rec-4.jpg"],
    ],
    collections: [
      ["Lighting", "col-1.jpg"],
      ["Textiles", "col-2.jpg"],
      ["Ceramics", "col-3.jpg"],
      ["Candles", "col-4.jpg"],
      ["New in", "col-5.jpg"],
      ["Sale", "col-6.jpg"],
    ],
    description: "Hand-thrown stoneware with a speckled sage glaze and a natural linen shade. Each one is unique.",
    callouts: {
      eyebrow: "Made by hand",
      heading: "Every detail, designed to last",
      spots: [
        [47, 21, "Natural linen shade", "Diffuses a warm, soft glow that's easy on the eyes."],
        [67, 26, "Tapered drum", "Throws light down onto the table and up to the ceiling."],
        [41, 63, "Glazed stoneware", "Thrown by hand with a speckled glaze: no two are alike."],
        [68, 88, "Inline dimmer", "Set the mood with the dimmer on the cord."],
      ],
    },
  },
};

/** A sample photo's path (relative: previews set <base>), or an illustration. */
function photo(file, seed) {
  return SAMPLES_DIR && fs.existsSync(path.join(SAMPLES_DIR, file)) ? `samples/${file}` : sampleImage(seed);
}
/** Media settings a sample preview fills in when the merchant left them blank. */
const SAMPLE_MEDIA = {
  "video-spotlight": { poster: "video-poster.jpg" },
  "feature-callouts": { image: "callouts.jpg" },
  "review-highlights": { avatar_1: "avatars/avatar-5.jpg", avatar_2: "avatars/avatar-2.jpg", avatar_3: "avatars/avatar-3.jpg" },
};

/** Sample store data; `overrides` swaps in the merchant's own product. */
export function sampleContext(overrides = {}) {
  const store = SAMPLE_STORES[overrides.store] ?? SAMPLE_STORES.fashion;
  const images = [1, 2, 3, 4].map((n) => ({
    src: photo(`${store.dir}product-${n}.jpg`, `product-${n}`),
    alt: "Product photo",
    width: 600,
    height: 600,
  }));
  const product = {
    id: 1,
    title: store.product.title,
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
      featured_image: { src: photo(`${store.dir}${file}`, `collection-${title}`), alt: title, width: 800, height: 1000 },
      image: { src: photo(`${store.dir}${file}`, `collection-${title}`), alt: title, width: 800, height: 1000 },
    }),
  );
  const recommendations = store.recs
    .map(([title, price, compare, file]) => ({ title, price, compare_at_price: compare, seed: title, file: `${store.dir}${file}` }))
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
    sampleStore: overrides.store && SAMPLE_STORES[overrides.store] ? overrides.store : "fashion",
    description: store.description,
    option: store.product.option,
    shop: {
      name: overrides.shopName ?? store.shop,
      currency: overrides.currency ?? "EUR",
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
    routes: { cart_url: "#", cart_add_url: "#", root_url: "/" },
  };
}

function withSampleMedia(handle, settings, context, defaults = {}) {
  if (!context.isSample || !SAMPLE_MEDIA[handle]) return settings;
  const store = SAMPLE_STORES[context.sampleStore] ?? SAMPLE_STORES.fashion;
  const filled = { ...settings };
  for (const [key, file] of Object.entries(SAMPLE_MEDIA[handle])) {
    const shared = file.startsWith("avatars/");
    if (!filled[key]) filled[key] = photo(shared ? file : `${store.dir}${file}`, file);
  }
  // Callout dots and texts that the merchant hasn't changed follow the
  // sample store's photo.
  if (handle === "feature-callouts" && store.callouts) {
    const untouched = (key) => filled[key] === defaults[key];
    if (untouched("eyebrow")) filled.eyebrow = store.callouts.eyebrow;
    if (untouched("heading")) filled.heading = store.callouts.heading;
    store.callouts.spots.forEach(([x, y, title, text], index) => {
      const n = index + 1;
      if (untouched(`x_${n}`) && untouched(`y_${n}`)) {
        filled[`x_${n}`] = x;
        filled[`y_${n}`] = y;
      }
      if (untouched(`title_${n}`)) filled[`title_${n}`] = title;
      if (untouched(`text_${n}`)) filled[`text_${n}`] = text;
    });
  }
  return filled;
}

/** The block's markup with the given settings (as saved in the app). */
export async function renderBlockHtml(handle, { settings = {}, context = sampleContext(), css = "" } = {}) {
  const { source, schema, defs } = readBlock(handle);
  currentCurrency = context.shop?.currency ?? "EUR";
  const code = "PREVIEW";
  // What the storefront reads from the app metafield, for this one widget.
  const app = {
    metafields: {
      proven: {
        widgets: {
          value: {
            defaults: { [handle]: code },
            widgets: {
              [code]: {
                type: handle,
                s: withSampleMedia(handle, { ...defaultSettings(defs), ...settings }, context, defaultSettings(defs)),
                css,
              },
            },
          },
        },
      },
    },
  };
  const block = { id: `preview-${handle}`, type: handle, shopify_attributes: "", settings: { widget_id: "" } };
  const html = await engine.parseAndRender(source, { ...context, app, block });
  return { html, schema, defs };
}

/** CSS and JS a block needs (base + its own files). */
export function blockAssets(schema) {
  const css = readAsset("ps-base.css") + "\n" + (schema.stylesheet ? readAsset(schema.stylesheet) : "");
  const js = schema.javascript ? readAsset(schema.javascript) : "";
  return { css, js };
}

const STAGE_CSS = `
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;background:#fff;color:#1c1b1f;font-family:Inter,ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;font-size:15px;line-height:1.5}
.stage{padding:28px 32px}
.stage--bare{padding:20px}
.pdp{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:36px;max-width:1040px;margin:0 auto;align-items:start}
.pdp__media{border-radius:14px;overflow:hidden;background:#f3f3f1;aspect-ratio:1}
.pdp__media img{width:100%;height:100%;object-fit:cover;display:block}
.pdp__thumbs{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-top:8px}
.pdp__thumbs img{width:100%;aspect-ratio:1;object-fit:cover;border-radius:8px;display:block}
.pdp__info{display:flex;flex-direction:column;gap:10px}
.pdp__vendor{font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#77737f}
.pdp__title{margin:0;font-size:27px;line-height:1.15;letter-spacing:-.02em;font-weight:650}
.pdp__stars{display:flex;align-items:center;gap:6px;font-size:13px;color:#56525e}
.pdp__stars b{color:#e0a100;letter-spacing:1px}
.pdp__price{display:flex;align-items:baseline;gap:10px;font-size:20px;font-weight:600}
.pdp__price s{font-size:15px;color:#8d8994;font-weight:400}
.pdp__label{font-size:13px;font-weight:600;margin-top:4px}
.pdp__pills{display:flex;gap:8px;flex-wrap:wrap}
.pdp__pills span{padding:7px 14px;border:1px solid #d8d6dc;border-radius:999px;font-size:13px}
.pdp__pills span.on{border-color:#1c1b1f;background:#1c1b1f;color:#fff}
.pdp__atc{margin-top:6px;padding:14px;border-radius:10px;background:#1c1b1f;color:#fff;text-align:center;font-weight:600;font-size:15px}
.pdp__desc{color:#6a6672;font-size:13.5px}
.page-head{display:flex;justify-content:space-between;align-items:center;padding:14px 32px;border-bottom:1px solid #eeedf0;font-weight:700;letter-spacing:-.01em}
.page-head span{display:flex;gap:18px;font-weight:500;font-size:13px;color:#6a6672}
.cart{max-width:760px;margin:0 auto;display:grid;gap:14px}
.cart h1{margin:0;font-size:24px;letter-spacing:-.02em}
.cart__line{display:grid;grid-template-columns:64px 1fr auto;gap:14px;align-items:center;padding:12px 0;border-bottom:1px solid #eeedf0;font-size:14px}
.cart__line img{width:64px;height:64px;border-radius:8px;object-fit:cover}
.cart__total{display:flex;justify-content:space-between;font-weight:650;font-size:16px}
.ps-highlight{position:relative;outline:2px dashed color-mix(in srgb,#7c5cff 55%,transparent);outline-offset:6px;border-radius:10px}
.section-page{max-width:1120px;margin:0 auto}
.mini{display:grid;grid-template-columns:150px minmax(0,1fr);gap:20px;align-items:start}
.mini__img{width:150px;aspect-ratio:1;object-fit:cover;border-radius:12px;display:block}
.mini .pdp__info{gap:8px}
.mini__block{position:relative;margin-top:4px;padding:8px;border-radius:12px;background:#fff;box-shadow:0 0 0 2px #fc4c02,0 12px 26px -14px rgba(252,76,2,.55)}
@media (max-width:700px){.stage{padding:16px}.pdp{grid-template-columns:1fr;gap:18px}.page-head{padding:12px 16px}.page-head span{display:none}.pdp__title{font-size:22px}}
`;

function productStage(context, blockHtml, highlight) {
  const p = context.product;
  const money = (cents) => moneyIn(context, cents);
  const img = (image) => `<img src="${imageSrc(image)}" alt="">`;
  return `<div class="pdp">
  <div><div class="pdp__media">${img(p.featured_image)}</div><div class="pdp__thumbs">${p.images.slice(0, 4).map(img).join("")}</div></div>
  <div class="pdp__info">
    <div class="pdp__vendor">${p.vendor ?? ""}</div>
    <h1 class="pdp__title">${p.title}</h1>
    <div class="pdp__stars"><b>★★★★★</b> 4.8 · 1,284 reviews</div>
    <div class="pdp__price">${money(p.price)}${p.compare_at_price > p.price ? ` <s>${money(p.compare_at_price)}</s>` : ""}</div>
    <div class="pdp__label">${(context.option ?? ["Size"])[0]}</div>
    <div class="pdp__pills">${((context.option ?? ["Size", ["S", "M", "L", "XL"], 1])[1])
      .map((value, index) => `<span${index === (context.option ?? [0, 0, 1])[2] ? ' class="on"' : ""}>${value}</span>`)
      .join("")}</div>
    <div class="pdp__atc">Add to cart</div>
    <div class="${highlight ? "ps-highlight" : ""}">${blockHtml}</div>
    <p class="pdp__desc">${context.description ?? "Thoughtfully made and built to last. Free shipping on orders over €50 and free 30-day returns."}</p>
  </div>
</div>`;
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

function cartStage(context, blockHtml, highlight) {
  const money = (cents) => moneyIn(context, cents);
  const lines = context.cart.items
    .map(
      (item) =>
        `<div class="cart__line"><img src="${imageSrc(item.image)}" alt=""><span>${item.title}<br><small style="color:#77737f">Qty ${item.quantity}</small></span><b>${money(item.final_line_price)}</b></div>`,
    )
    .join("");
  return `<div class="cart"><h1>Your cart</h1>${lines}<div class="${highlight ? "ps-highlight" : ""}">${blockHtml}</div><div class="cart__total"><span>Subtotal</span><span>${money(context.cart.total_price)}</span></div><div class="pdp__atc">Check out</div></div>`;
}

const moneyIn = (context, cents) => money(cents, { currency: context.shop?.currency ?? "EUR" });

const PAGE_HEAD = (context) =>
  `<div class="page-head">${context.shop.name}<span>${(context.collections ?? [])
    .slice(0, 4)
    .map((collection) => `<a>${collection.title}</a>`)
    .join("")}</span></div>`;

/**
 * A complete HTML document showing the block, for an iframe's srcdoc.
 * stage: "product" (beside a product), "cart", "section" (a page section),
 * "header" (above the page header) or "bare" (the block alone).
 */
/**
 * @param {string} handle
 * @param {{ settings?: Record<string, unknown>, context?: ReturnType<typeof sampleContext>, stage?: string, highlight?: boolean, assetBase?: string, css?: string }} [options]
 *   css: the widget's custom CSS, already scoped to data-ps-widget="PREVIEW".
 */
export async function previewDocument(handle, { settings = {}, context = sampleContext(), stage = "product", highlight = false, assetBase = "/", css = "" } = {}) {
  const { html, schema } = await renderBlockHtml(handle, { settings, context, css });
  const { css: assetCss, js } = blockAssets(schema);
  let body;
  if (stage === "product") body = `<div class="stage">${productStage(context, html, highlight)}</div>`;
  else if (stage === "mini") body = `<div class="stage stage--bare">${miniStage(context, html)}</div>`;
  else if (stage === "cart") body = `<div class="stage">${cartStage(context, html, highlight)}</div>`;
  else if (stage === "header") body = `${html}${PAGE_HEAD(context)}<div class="stage">${productStage(context, "", false)}</div>`;
  else if (stage === "section") body = `${PAGE_HEAD(context)}<div class="stage"><div class="section-page">${html}</div></div>`;
  else body = `<div class="stage stage--bare">${html}</div>`;
  // Blocks that load data in the browser (product recommendations, the cart)
  // read it from here in previews instead of the store's endpoints.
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
    cart: { item_count: context.cart.item_count, total_price: context.cart.total_price },
  };
  const data = JSON.stringify(previewData).replace(/</g, "\\u003c");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><base href="${assetBase}"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${STAGE_CSS}</style><style>${assetCss}</style></head><body>${body}<script>window.PS_PREVIEW_DATA=${data};<\/script><script>${js}<\/script></body></html>`;
}

/** The configured Liquid engine (tests). */
export { engine as liquid };
