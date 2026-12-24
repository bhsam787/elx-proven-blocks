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
 *
 * ELX Bundles: the bundle block publishes
 * `Shopify.analytics.publish("elx_bundle", { code, variant, type: "view" | "select" | "add", value?, units? })`.
 * Views, selections and adds each count once per visitor, bundle and day, and a
 * selection or an add also counts as a view, so the funnel never passes 100%.
 * Orders are credited from
 * the checkout's line item properties (`_elx_b`, `_elx_v`); when a checkout
 * doesn't expose them, from the bundles this visitor added in the last 7 days
 * (their added value and units: an estimate).
 *
 * Every batch says which device it comes from ("mobile" | "tablet" | "desktop").
 * The storefront scripts know best (they can ask for a touch screen) and send it
 * with their events; it's remembered. Until then: screen size and browser name.
 */
const KEY = "elx_ps_seen";
const TTL = 7 * 864e5;
const CODE = /^[A-Z0-9]{2,6}-[A-Z0-9]{3,8}$/;
const ACTIONS = { view: 1, interact: 1, add_to_cart: 1, holdout_view: 1 };
const BUNDLE = /^BND-[A-Z0-9]{3,8}$/;
const BUNDLE_TYPES = { view: 1, select: 1, add: 1 };
const DEVICES = { m: "mobile", t: "tablet", d: "desktop" };
const guessDevice = (context) => {
  const nav = (context && context.navigator) || {};
  const screen = (context && context.window && context.window.screen) || {};
  const agent = String(nav.userAgent || "");
  const side = Math.min(screen.width || 0, screen.height || 0);
  if (side ? side < 600 : /iPhone|Android.+Mobile/i.test(agent)) return "mobile";
  // An iPad calls itself a Mac, but its screen is always reported upright.
  if (/iPad|Android|Tablet|Silk/i.test(agent) || (/Macintosh/.test(agent) && screen.width < screen.height)) return "tablet";
  return "desktop";
};
const cleanVariant = (v) => {
  const s = String(v || "main").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 40);
  return s || "main";
};
const intOf = (v, max) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n > 0 ? Math.min(n, max) : 0;
};

register(({ analytics, browser, settings, init }) => {
  const endpoint = String(settings.endpoint || "").replace(/\/+$/, "");
  const shop = settings.shop || init?.data?.shop?.myshopifyDomain;
  if (!endpoint || !shop) return;

  const today = () => new Date().toISOString().slice(0, 10);
  let device = guessDevice(init && init.context);
  // The storefront script's word on the device, kept for pages without one of our blocks (checkout).
  const learn = (state, d) => {
    if (DEVICES[d.device]) state.dv = d.device;
    if (DEVICES[state.dv]) device = DEVICES[state.dv];
  };
  let queue = [];
  let timer = 0;
  // localStorage is async here: chain every read-modify-write.
  let chain = Promise.resolve();

  const load = () =>
    browser.localStorage.getItem(KEY).then(
      (raw) => {
        try {
          const state = JSON.parse(raw || "{}");
          return {
            s: state.s || {},
            h: state.h || {},
            i: state.i || {},
            v: state.v || "",
            sv: state.sv || "",
            bv: state.bv || {},
            bs: state.bs || {},
            bd: state.bd || {},
            ba: state.ba || {},
            dv: state.dv || "",
          };
        } catch (_) {
          return { s: {}, h: {}, i: {}, v: "", sv: "", bv: {}, bs: {}, bd: {}, ba: {}, dv: "" };
        }
      },
      () => ({ s: {}, h: {}, i: {}, v: "", sv: "", bv: {}, bs: {}, bd: {}, ba: {}, dv: "" }),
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
        JSON.stringify({
          s: prune(state.s),
          h: prune(state.h),
          i: todayOnly(state.i),
          v: state.v,
          sv: state.sv,
          bv: todayOnly(state.bv),
          bs: todayOnly(state.bs),
          bd: todayOnly(state.bd),
          ba: prune(state.ba),
          dv: state.dv,
        }),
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
    send({ shop, device, events: queue.splice(0, 50) });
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
        learn(state, d);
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
        learn(state, d);
        const map = action === "view" ? state.s : state.h;
        const fresh = !map[code] || map[code].d !== item.day;
        // v: seen as part of a test's "show" group (not before the test, nor on a device outside it).
        map[code] = { t: Date.now(), d: item.day, ...(variant === "show" ? { v: 1 } : {}) };
        if (fresh) enqueue(item);
        if (action === "view" && state.sv !== item.day) {
          state.sv = item.day;
          enqueue({ code: null, type: "", action: "seen_visit", day: item.day, variant: null });
        }
        return save(state);
      });
      return;
    }
    chain = chain.then(load).then((state) => {
      learn(state, d);
      enqueue(item, true);
    });
  });

  // ELX Bundles: view, select, add (each once per visitor, bundle and day).
  analytics.subscribe("elx_bundle", (event) => {
    const d = event && event.customData;
    if (!d) return;
    const code = String(d.code || "").trim().toUpperCase();
    const type = String(d.type || "");
    if (!BUNDLE.test(code) || !BUNDLE_TYPES[type]) return;
    const item = {
      code,
      type: "bundle",
      action: "bundle_" + type,
      day: today(),
      variant: cleanVariant(d.variant),
      value: intOf(d.value, 1e9),
      units: intOf(d.units, 1000),
    };
    chain = chain.then(load).then((state) => {
      learn(state, d);
      // Whoever picked or added something has seen the bundle, even when its view never fired
      // (added within a second, or the widget is taller than the screen).
      if (state.bv[code] !== item.day) {
        state.bv[code] = item.day;
        enqueue({ ...item, action: "bundle_view", value: 0, units: 0 });
      } else if (type === "view") return undefined;
      if (type === "select" && state.bs[code] !== item.day) {
        state.bs[code] = item.day;
        enqueue(item);
      }
      if (type === "add") {
        // Every add is remembered for the order (fallback when line properties aren't visible).
        const prev = state.ba[code];
        state.ba[code] = {
          t: Date.now(),
          v: item.variant,
          val: (prev && prev.val ? prev.val : 0) + item.value,
          u: (prev && prev.u ? prev.u : 0) + item.units,
        };
        if (state.bd[code] !== item.day) {
          state.bd[code] = item.day;
          enqueue(item, true);
        }
      }
      return save(state);
    });
  });

  // Store visitors: once per visitor per day.
  analytics.subscribe("page_viewed", () => {
    const day = today();
    chain = chain.then(load).then((state) => {
      learn(state, {});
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
    // Bundle lines: from line item properties when the checkout shows them.
    const bundles = {};
    const items = checkout.lineItems || [];
    for (let i = 0; i < items.length; i++) {
      const line = items[i] || {};
      const props = line.properties || [];
      let code = "";
      let variant = "main";
      let gift = false;
      for (let j = 0; j < props.length; j++) {
        const key = props[j] && props[j].key;
        if (key === "_elx_b") code = String(props[j].value || "").toUpperCase();
        else if (key === "_elx_v") variant = cleanVariant(props[j].value);
        else if (key === "_elx_gift") gift = true;
      }
      if (!BUNDLE.test(code)) continue;
      const k = code + "|" + variant;
      const entry = bundles[k] || (bundles[k] = { code, variant, revenue: 0, units: 0 });
      const price = line.finalLinePrice && Number(line.finalLinePrice.amount);
      if (Number.isFinite(price)) entry.revenue += Math.round(price * 100);
      if (!gift) entry.units += Number(line.quantity) || 0;
    }
    chain = chain.then(load).then((state) => {
      learn(state, {});
      const s = prune(state.s);
      const h = prune(state.h);
      let list = Object.keys(bundles).map((k) => bundles[k]);
      if (!list.length) {
        const added = prune(state.ba);
        list = Object.keys(added).map((code) => ({
          code,
          variant: cleanVariant(added[code].v),
          revenue: intOf(added[code].val, 1e9),
          units: intOf(added[code].u, 1000),
          estimated: true,
        }));
      }
      state.ba = {};
      save(state);
      flush();
      send({
        shop,
        device,
        events: [],
        order: {
          id: String(id),
          total: Number(price.amount) || 0,
          currency: price.currencyCode || checkout.currencyCode || null,
          shopCurrency: init?.data?.shop?.paymentSettings?.currencyCode || null,
          codesSeen: Object.keys(s).slice(0, 30),
          codesShown: Object.keys(s).filter((code) => s[code].v).slice(0, 30),
          codesHeld: Object.keys(h).slice(0, 30),
          bundles: list.slice(0, 20),
        },
      });
    });
  });
});
