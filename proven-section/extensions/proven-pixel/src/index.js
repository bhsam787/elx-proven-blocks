import { register } from "@shopify/web-pixels-extension";

/**
 * ELX - Proven Section pixel. Counts, per widget code, who saw a section,
 * interacted, added to cart and bought (no personal data). Sections publish
 * `Shopify.analytics.publish("elx_section", { code, type, action, variant })`
 * (see proven-section/docs/ANALYTICS.md). The codes a visitor saw (or was held
 * out from) in the last 7 days are kept in localStorage, so an order can be
 * credited to them.
 *
 * Store-level counts (no widget code): "visit" once per visitor per day
 * (page_viewed) and "seen_visit" once per visitor per day on their first
 * section view, so the dashboard can compare shoppers who saw a section with
 * those who didn't. Interactions count once per visitor, section and day.
 */
const KEY = "elx_ps_seen";
const TTL = 7 * 864e5;
const CODE = /^[A-Z0-9]{2,6}-[A-Z0-9]{3,8}$/;
const ACTIONS = { view: 1, interact: 1, add_to_cart: 1, holdout_view: 1 };

register(({ analytics, browser, settings, init }) => {
  const endpoint = String(settings.endpoint || "").replace(/\/+$/, "");
  const shop = settings.shop || init?.data?.shop?.myshopifyDomain;
  if (!endpoint || !shop) return;

  const today = () => new Date().toISOString().slice(0, 10);
  let queue = [];
  let timer = 0;
  // localStorage is async here: chain every read-modify-write.
  let chain = Promise.resolve();

  const load = () =>
    browser.localStorage.getItem(KEY).then(
      (raw) => {
        try {
          const state = JSON.parse(raw || "{}");
          return { s: state.s || {}, h: state.h || {}, i: state.i || {}, v: state.v || "", sv: state.sv || "" };
        } catch (_) {
          return { s: {}, h: {}, i: {}, v: "", sv: "" };
        }
      },
      () => ({ s: {}, h: {}, i: {}, v: "", sv: "" }),
    );
  const prune = (map) => {
    const out = {};
    const min = Date.now() - TTL;
    for (const code in map) if (map[code] && map[code].t > min) out[code] = map[code];
    return out;
  };
  const todayOnly = (map) => {
    const out = {};
    for (const code in map) if (map[code] === today()) out[code] = map[code];
    return out;
  };
  const save = (state) =>
    browser.localStorage
      .setItem(
        KEY,
        JSON.stringify({ s: prune(state.s), h: prune(state.h), i: todayOnly(state.i), v: state.v, sv: state.sv }),
      )
      .catch(() => {});

  const send = (body) => {
    try {
      fetch(endpoint + "/api/events", {
        method: "POST",
        headers: { "Content-Type": "text/plain" },
        body: JSON.stringify(body),
        keepalive: true,
      }).catch(() => {});
    } catch (_) {
      /* never break the storefront */
    }
  };
  const flush = () => {
    clearTimeout(timer);
    timer = 0;
    if (!queue.length) return;
    send({ shop, events: queue.splice(0, 50) });
    if (queue.length) flush();
  };
  const enqueue = (event, now) => {
    queue.push(event);
    if (now || queue.length >= 20) flush();
    else if (!timer) timer = setTimeout(flush, 800);
  };

  analytics.subscribe("elx_section", (event) => {
    const d = event && event.customData;
    if (!d) return;
    const code = String(d.code || "").trim().toUpperCase();
    const action = String(d.action || "");
    if (!CODE.test(code) || !ACTIONS[action]) return;
    const variant = d.variant === "show" || d.variant === "holdout" ? d.variant : null;
    const item = {
      code,
      type: String(d.type || "").slice(0, 40),
      action,
      day: today(),
      variant: action === "holdout_view" ? "holdout" : variant,
    };
    if (action === "interact") {
      // Once per visitor, code and day: "how many viewers used it".
      chain = chain.then(load).then((state) => {
        if (state.i[code] === item.day) return undefined;
        state.i[code] = item.day;
        enqueue(item);
        return save(state);
      });
      return;
    }
    if (action === "view" || action === "holdout_view") {
      // A view counts once per visitor, code and day; remember it for orders.
      chain = chain.then(load).then((state) => {
        const map = action === "view" ? state.s : state.h;
        const fresh = !map[code] || map[code].d !== item.day;
        map[code] = { t: Date.now(), d: item.day };
        if (fresh) enqueue(item);
        if (action === "view" && state.sv !== item.day) {
          state.sv = item.day;
          enqueue({ code: null, type: "", action: "seen_visit", day: item.day, variant: null });
        }
        return save(state);
      });
      return;
    }
    enqueue(item, action === "add_to_cart");
  });

  // Store visitors: once per visitor per day.
  analytics.subscribe("page_viewed", () => {
    const day = today();
    chain = chain.then(load).then((state) => {
      if (state.v === day) return undefined;
      state.v = day;
      enqueue({ code: null, type: "", action: "visit", day, variant: null });
      return save(state);
    });
  });

  analytics.subscribe("checkout_completed", (event) => {
    const checkout = event && event.data && event.data.checkout;
    if (!checkout) return;
    const id = (checkout.order && checkout.order.id) || checkout.token;
    const price = checkout.totalPrice || {};
    if (!id) return;
    chain = chain.then(load).then((state) => {
      const s = prune(state.s);
      const h = prune(state.h);
      flush();
      send({
        shop,
        events: [],
        order: {
          id: String(id),
          total: Number(price.amount) || 0,
          currency: price.currencyCode || checkout.currencyCode || null,
          shopCurrency: init?.data?.shop?.paymentSettings?.currencyCode || null,
          codesSeen: Object.keys(s).slice(0, 30),
          codesHeld: Object.keys(h).slice(0, 30),
        },
      });
    });
  });
});
