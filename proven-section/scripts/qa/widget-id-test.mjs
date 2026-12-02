// QA: the storefront's widget lookup in the real Liquid block
// (blocks/proven-section.liquid). Two delivery widgets + one countdown.
import { blockSource, liquid, sampleContext } from "../../app/preview/renderer.server.js";
const source = blockSource();
const base = { ...sampleContext() };
const store = {
  defaults: { "delivery-promise": "DLV-AAAA", "sale-countdown": "CNT-CCCC" },
  widgets: {
    "DLV-AAAA": { type: "delivery-promise", s: { message: "FIRST {date}", layout: "card" } },
    "DLV-BBBB": { type: "delivery-promise", s: { message: "SECOND {date}", layout: "card" }, l: { de: { message: "ZWEITE {date}", layout: "card" } } },
    "CNT-CCCC": { type: "sale-countdown", s: { message: "WRONG TYPE" } },
  },
};
const render = async (widgetId, extra = {}) => {
  const scope = {
    ...base,
    request: { locale: { iso_code: extra.locale ?? "en" }, design_mode: extra.design ?? false },
    app: { metafields: { proven: { widgets: { value: store } } } },
    block: { id: "t", settings: { widget_id: widgetId }, shopify_attributes: "" },
  };
  const html = await liquid.parseAndRender(source, scope, { globals: scope });
  if (html.includes("ps-sale") || html.includes("ps-count")) return "COUNTDOWN";
  return (html.match(/data-template="([^"]*)"/)?.[1] ?? (html.includes("ps-missing") ? "MISSING-NOTE" : "EMPTY")).replace(/&#123;|&#125;/g, "");
};
const cases = [
  ["blank → nothing (store)", await render(""), "EMPTY"],
  ["blank → paste-ID note (theme editor)", await render("", { design: true }), "MISSING-NOTE"],
  ["explicit first", await render("DLV-AAAA"), "FIRST {date}"],
  ["explicit second", await render("DLV-BBBB"), "SECOND {date}"],
  ["lowercase + spaces", await render("  dlv-bbbb "), "SECOND {date}"],
  ["translated (de)", await render("DLV-BBBB", { locale: "de" }), "ZWEITE {date}"],
  ["unknown id (store)", await render("DLV-ZZZZ"), "EMPTY"],
  ["unknown id (theme editor)", await render("DLV-ZZZZ", { design: true }), "MISSING-NOTE"],
  ["a countdown's id renders the countdown", await render("CNT-CCCC"), "COUNTDOWN"],
];
let failed = 0;
for (const [name, got, want] of cases) {
  const ok = got === want;
  if (!ok) failed++;
  console.log(`${ok ? "✓" : "✗"} ${name}: ${got}${ok ? "" : `  (want ${want})`}`);
}
process.exit(failed ? 1 : 0);
