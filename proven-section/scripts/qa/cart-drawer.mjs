// Storefront QA for the ELX cart drawer embed (read-only on the store: only a guest cart changes).
//   node scripts/qa/cart-drawer.mjs [themeId,themeId…]
// Per theme × (desktop 1440, phone 390): add to cart → our drawer opens (theme drawer hidden),
// + / − / remove follow /cart.js, discount code, cart icon opens the drawer, checkout link,
// phone look (data-device), console errors. Screenshots + report in scripts/qa/out/cart-drawer/.
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";

const STORE = "https://shiam-dev-05.myshopify.com";
const PASSWORD = "sam";
const CODE = process.env.CODE || "ELXTEST10";
const THEMES = (process.argv[2] || "195721920880,195722019184,195721953648,195721986416").split(",");
const NAMES = { 195721920880: "Dawn", 195722019184: "Savor", 195721953648: "Tinker", 195721986416: "Dwell" };
const OUT = path.resolve("scripts/qa/out/cart-drawer");
fs.mkdirSync(OUT, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// CDP=1: use the logged-in QA Chromium on :9333 (a real browser passes Cloudflare's check; headless often gets 429).
const launch = () => (process.env.CDP ? chromium.connectOverCDP("http://127.0.0.1:9333") : chromium.launch());
const results = [];

async function unlock(page) {
  await page.goto(`${STORE}/`, { waitUntil: "domcontentloaded" });
  for (let i = 0; i < 20 && /Just a moment/i.test(await page.title()); i++) await sleep(1500);
  if (!new URL(page.url()).pathname.startsWith("/password")) return; // already unlocked (cookie)
  const input = page.locator('input[type="password"]').first();
  if (!(await input.isVisible())) await page.locator('summary, button, a').filter({ hasText: /password/i }).first().click().catch(() => {});
  await input.fill(PASSWORD, { timeout: 8000 });
  await Promise.all([page.waitForLoadState("domcontentloaded"), input.press("Enter")]);
}

const cartJs = (page) => page.evaluate(() => fetch("/cart.js").then((r) => r.json()));
/** Runs inside the drawer's shadow root. */
const inDrawer = (page, fn, arg) =>
  page.evaluate(
    ([src, a]) => {
      const root = document.querySelector("elx-cart-drawer")?.shadowRoot;
      if (!root) return { error: "no elx-cart-drawer" };
      return new Function("root", "arg", src)(root, a);
    },
    [fn, arg],
  );

async function waitOpen(page, ms = 8000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const open = await inDrawer(page, "const e=root.querySelector('.elx');return !!e && e.classList.contains('is-open')");
    if (open === true) return true;
    await sleep(200);
  }
  return false;
}

async function themeDrawerVisible(page) {
  return page.evaluate(() => {
    const sel = ["cart-drawer", "#CartDrawer", ".cart-drawer", "cart-drawer-component", "#cart-drawer", ".drawer--cart"];
    return sel.some((s) => [...document.querySelectorAll(s)].some((el) => {
      const r = el.getBoundingClientRect();
      const st = getComputedStyle(el);
      return r.width > 50 && r.height > 50 && st.visibility !== "hidden" && st.display !== "none" && Number(st.opacity) > 0.1 && r.right > 0 && r.left < innerWidth;
    }));
  });
}

async function run(themeId, viewport, product) {
  const label = `${NAMES[themeId] || themeId}-${viewport.width}`;
  const r = { label, checks: [], errors: [] };
  const check = (name, ok, info = "") => r.checks.push({ name, ok: !!ok, info: String(info ?? "") });
  const browser = await launch();
  // CDP: the browser's own context (its Cloudflare clearance cookie); otherwise a fresh phone/desktop context.
  const ctx = process.env.CDP ? browser.contexts()[0] : await browser.newContext({ viewport, deviceScaleFactor: 1, isMobile: viewport.width < 500, hasTouch: viewport.width < 500 });
  const page = await ctx.newPage();
  if (process.env.CDP) {
    await page.setViewportSize(viewport);
    // A fresh cart per run.
    await page.goto(`${STORE}/cart/clear`, { waitUntil: "domcontentloaded" }).catch(() => {});
  }
  page.on("console", (m) => m.type() === "error" && /elx|ELX/i.test(m.text()) && r.errors.push(m.text().slice(0, 200)));
  page.on("pageerror", (e) => r.errors.push(`pageerror: ${String(e.message).slice(0, 200)}`));
  try {
    await unlock(page);
    await page.goto(`${STORE}/products/${product}?preview_theme_id=${themeId}`, { waitUntil: "load" });
    await sleep(2500);
    const loaded = await page.evaluate(() => !!document.getElementById("elx-cart-data"));
    check("embed on the page", loaded);
    if (!loaded) throw new Error("embed missing");

    // Add to cart through the theme's own button.
    const before = (await cartJs(page)).item_count;
    const btn = page.locator('form[action*="/cart/add"] [type="submit"]:not([disabled]), form[action*="/cart/add"] button[name="add"]').first();
    await btn.scrollIntoViewIfNeeded();
    await btn.click({ timeout: 8000 });
    const opened = await waitOpen(page);
    check("add to cart opens ELX drawer", opened);
    await sleep(1200);
    const after = (await cartJs(page)).item_count;
    check("item added (cart.js)", after === before + 1, `${before} → ${after}`);
    check("theme drawer stays hidden", !(await themeDrawerVisible(page)));
    const dev = await inDrawer(page, "return root.querySelector('.elx')?.dataset.device");
    check("device matches viewport", dev === (viewport.width < 750 ? "phone" : "desktop"), dev);
    const lines = await inDrawer(page, "return root.querySelectorAll('[data-elx-action=inc]').length");
    check("drawer lists the line", lines >= 1, `${lines} lines`);
    const box = await inDrawer(page, "const d=root.querySelector('.elx-drawer').getBoundingClientRect();return [Math.round(d.left),Math.round(d.right),Math.round(d.width),innerWidth]");
    check("drawer inside the viewport", box[0] >= -1 && box[1] <= box[3] + 1, box.join(","));
    await page.screenshot({ path: `${OUT}/${label}-1-open.png` });

    // + then −.
    await inDrawer(page, "root.querySelector('[data-elx-action=inc]').click()");
    await sleep(2200);
    const plus = (await cartJs(page)).item_count;
    check("+ adds one", plus === after + 1, `${after} → ${plus}`);
    await inDrawer(page, "root.querySelector('[data-elx-action=dec]').click()");
    await sleep(2200);
    const minus = (await cartJs(page)).item_count;
    check("− removes one", minus === plus - 1, `${plus} → ${minus}`);

    // Discount code.
    const hasDc = await inDrawer(page, "return !!root.querySelector('[data-elx-action=discount-toggle], [data-elx-form=discount]')");
    if (hasDc) {
      await inDrawer(page, "const t=root.querySelector('[data-elx-action=discount-toggle]'); if(t && !root.querySelector('[data-elx-form=discount] input')) t.click()");
      await sleep(400);
      await inDrawer(
        page,
        "const f=root.querySelector('[data-elx-form=discount]'); const i=f.querySelector('input'); i.value=arg; i.dispatchEvent(new Event('input',{bubbles:true})); f.requestSubmit ? f.requestSubmit() : f.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}))",
        CODE,
      );
      await sleep(3500);
      const codes = (await cartJs(page)).discount_codes || [];
      check("discount code applies", codes.some((c) => c.code.toUpperCase() === CODE && c.applicable), JSON.stringify(codes));
      const chip = await inDrawer(page, "return !!root.querySelector('[data-elx-action=discount-remove]')");
      check("drawer shows the applied code", chip);
      await page.screenshot({ path: `${OUT}/${label}-2-discount.png` });
      if (chip) {
        await inDrawer(page, "root.querySelector('[data-elx-action=discount-remove]').click()");
        await sleep(2500);
        const left = ((await cartJs(page)).discount_codes || []).filter((c) => c.applicable);
        check("code can be removed", left.length === 0, JSON.stringify(left));
      }
    } else check("discount block (skipped: not in this drawer)", true);

    const checkout = await inDrawer(page, "const b=root.querySelector('[data-elx-action=checkout]');return b? (b.getAttribute('href')||b.tagName):null");
    check("checkout button", !!checkout, checkout);

    // Close, then open from the theme's cart icon.
    await inDrawer(page, "root.querySelector('[data-elx-action=close]').click()");
    await sleep(800);
    check("close button closes", !(await inDrawer(page, "return root.querySelector('.elx').classList.contains('is-open')")));
    const icon = page.locator('#cart-icon-bubble:visible').or(page.locator('header button[aria-label*="cart" i]:visible, header a[href$="/cart"]:visible, cart-icon a:visible, .header__icon--cart:visible')).first();
    if (await icon.count()) {
      await icon.click({ timeout: 5000 }).catch((e) => r.errors.push(`icon click: ${e.message.slice(0, 80)}`));
      check("cart icon opens ELX drawer", await waitOpen(page, 5000));
      check("still on the product page (no /cart nav)", !/\/cart(\?|$)/.test(new URL(page.url()).pathname), page.url());
    } else check("cart icon found", false);

    // Remove the line.
    const pre = (await cartJs(page)).item_count;
    await inDrawer(page, "root.querySelector('[data-elx-action=remove]')?.click()");
    await sleep(2500);
    const post = (await cartJs(page)).item_count;
    check("remove deletes the line", post < pre, `${pre} → ${post}`);
    await page.screenshot({ path: `${OUT}/${label}-3-after-remove.png` });
    if (post === 0) {
      const emptyShown = await inDrawer(page, "return !!root.querySelector('.elx-body.is-empty')");
      check("empty state shows", emptyShown);
    }
  } catch (e) {
    r.errors.push(`run: ${e.message.slice(0, 200)}`);
    await page.screenshot({ path: `${OUT}/${label}-fail.png` }).catch(() => {});
  }
  if (process.env.CDP) await page.close();
  else await browser.close();
  return r;
}

const probe = await launch();
const probeCtx = process.env.CDP ? probe.contexts()[0] : await probe.newContext();
const pp = await probeCtx.newPage();
await unlock(pp);
// Cloudflare may show a check first: give it time.
for (let i = 0; i < 20 && /Just a moment/i.test(await pp.title()); i++) await sleep(1500);
const products = await pp.evaluate(() => fetch("/products.json?limit=50").then((r) => r.json()));
await pp.close();
if (!process.env.CDP) await probe.close();
const product = (products.products.find((p) => p.variants.some((v) => v.available) && p.variants.length === 1) || products.products.find((p) => p.variants.some((v) => v.available))).handle;
console.log("product:", product);

for (const theme of THEMES)
  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    const r = await run(theme, viewport, product);
    results.push(r);
    const bad = r.checks.filter((c) => !c.ok);
    console.log(`\n${r.label}: ${r.checks.length - bad.length}/${r.checks.length} ok${r.errors.length ? `, ${r.errors.length} errors` : ""}`);
    for (const c of r.checks) console.log(`  ${c.ok ? "✓" : "✗"} ${c.name}${c.info ? `  (${c.info})` : ""}`);
    for (const e of r.errors) console.log(`  ! ${e}`);
  }
fs.writeFileSync(`${OUT}/report.json`, JSON.stringify(results, null, 2));
