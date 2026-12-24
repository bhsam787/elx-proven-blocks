// QA: the storefront block (blocks/proven-section.liquid) with metafields like
// the app publishes them: ID lookup, language, Custom data, drafts, tokens.
import { withHtml } from "../../app/preview/prepare.server.js";
import { blockSource, liquid, sampleContext } from "../../app/preview/renderer.server.js";
const source = blockSource();
const base = { ...sampleContext() };
const bar = (text, more = {}) => ({ mode: "rotate", text_size: "medium", interval: 4, icon_1: "truck", text_1: text, amount: 50, ...more });
const section = (type, copy) => ({ value: { type, ...withHtml(type, copy) } });
const proven = {
  w_AAAA: section("announcement-bar", { s: bar("FIRST {amount}") }),
  w_BBBB: section("announcement-bar", { s: bar("SECOND"), l: { de: bar("ZWEITE") } }),
  w_CCCC: section("store-rating", { s: { score: "4.8", rating_label: "RATED" } }),
  w_DRAF: { value: { type: "announcement-bar", x: 1 } },
  w_BARE: { value: { type: "announcement-bar", s: bar("NO HTML") } },
};
const rows = { value: { AAAA: withHtml("announcement-bar", { s: bar("THIS PRODUCT"), l: { de: bar("DIESES PRODUKT") } }) } };
const render = async (widgetId, extra = {}) => {
  const scope = {
    ...base,
    product: { ...base.product, ...(extra.rows ? { metafields: { "$app:proven": { sections: rows } } } : {}) },
    request: { locale: { iso_code: extra.locale ?? "en" }, design_mode: extra.design ?? false },
    app: { metafields: { proven } },
    block: { id: "t", settings: { widget_id: widgetId }, shopify_attributes: "" },
  };
  const html = await liquid.parseAndRender(source, scope, { globals: scope });
  if (html.includes("ps-missing")) return html.includes("is a draft") ? "DRAFT-NOTE" : "MISSING-NOTE";
  if (!html.includes("data-ps-type")) return "EMPTY";
  const drawn = html.replace(/<script[\s\S]*?<\/script>/g, "");
  if (/\[\[/.test(drawn)) return `TOKEN LEFT: ${drawn}`;
  return drawn.match(/ps-bar__msg[^>]*>.*?<span>(.*?)<\/span>/)?.[1] ?? drawn.match(/ps-rtg__word">(.*?)</)?.[1] ?? "MOUNT";
};
const cases = [
  ["blank → nothing (store)", await render(""), "EMPTY"],
  ["blank → paste-ID note (theme editor)", await render("", { design: true }), "MISSING-NOTE"],
  ["explicit first, money filled in", await render("AAAA"), "FIRST 50,00\u00a0€"],
  ["explicit second", await render("BBBB"), "SECOND"],
  ["lowercase + spaces", await render("  bbbb "), "SECOND"],
  ["translated (de)", await render("BBBB", { locale: "de" }), "ZWEITE"],
  ["not translated (fr)", await render("BBBB", { locale: "fr" }), "SECOND"],
  ["Custom data of the product", await render("AAAA", { rows: true }), "THIS PRODUCT"],
  ["Custom data, translated", await render("AAAA", { rows: true, locale: "de" }), "DIESES PRODUKT"],
  ["Custom data of another section doesn't leak", await render("BBBB", { rows: true }), "SECOND"],
  ["published without HTML → an empty mount", await render("BARE"), "MOUNT"],
  ["another type", await render("CCCC"), "RATED"],
  ["draft (store)", await render("DRAF"), "EMPTY"],
  ["draft (theme editor)", await render("DRAF", { design: true }), "DRAFT-NOTE"],
  ["unknown id (store)", await render("ZZZZ"), "EMPTY"],
  ["unknown id (theme editor)", await render("ZZZZ", { design: true }), "MISSING-NOTE"],
];
let failed = 0;
for (const [name, got, want] of cases) {
  const ok = got === want;
  if (!ok) failed++;
  console.log(`${ok ? "✓" : "✗"} ${name}: ${got}${ok ? "" : `  (want ${want})`}`);
}
process.exit(failed ? 1 : 0);
