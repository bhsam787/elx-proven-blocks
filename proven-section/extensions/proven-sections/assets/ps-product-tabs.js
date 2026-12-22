/* Tabbed product slider: builds the tabs and arrows over the panels the
   block renders, switches tabs without a reload and quick-adds products.
   Products with several variants open a small size/option chooser. */
(() => {
  // Loaded once per page, even when several blocks of this type add the script.
  const loaded = (window.__psLoaded = window.__psLoaded || {});
  if (loaded["product-tabs"]) return;
  loaded["product-tabs"] = 1;
  const root = () => window.Shopify?.routes?.root || "/";
  const arrow = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>';

  function el(tag, attrs = {}, html = "") {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
    node.innerHTML = html;
    return node;
  }

  /** Arrows show only when the active row overflows. */
  function syncArrows(block) {
    const track = block.querySelector("[data-label]:not([hidden]) ul");
    const [prev, next] = block.querySelectorAll(".ps-tabs__arrow");
    if (!track || !prev) return;
    const max = track.scrollWidth - track.clientWidth;
    const nav = prev.parentElement;
    nav.hidden = max <= 2;
    prev.disabled = track.scrollLeft <= 2;
    next.disabled = track.scrollLeft >= max - 2;
  }

  function select(block, tab, focus) {
    block.querySelectorAll('[role="tab"]').forEach((other) => {
      const active = other === tab;
      other.setAttribute("aria-selected", String(active));
      other.tabIndex = active ? 0 : -1;
      document.getElementById(other.getAttribute("aria-controls")).hidden = !active;
    });
    if (focus) tab.focus();
    syncArrows(block);
  }

  /** Adds through PS.addToCart (tells the theme's cart; the admin demo store answers it). */
  async function addItems(block, id) {
    const PS = window.PS;
    if (PS?.addToCart) await PS.addToCart({ id: Number(id), quantity: 1 });
    else {
      if (window.PS_PREVIEW_DATA && !window.PS_DEMO) return; // static preview: nothing to add to
      const response = await fetch(`${root()}cart/add.js`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ items: [{ id: Number(id), quantity: 1 }] }),
      });
      if (!response.ok) throw new Error("add failed");
      document.documentElement.dispatchEvent(new CustomEvent("cart:refresh", { bubbles: true }));
    }
    PS?.track?.({ code: block.dataset.psWidget, type: "product-tabs" }, "add_to_cart");
  }

  function done(block, button) {
    const added = block.dataset.added || "Added";
    const html = button.innerHTML;
    button.classList.add("is-added");
    const sign = block.dataset.as ?? "\u2713";
    button.textContent = sign ? `${sign} ${added}` : added;
    const status = block.querySelector('[role="status"]');
    if (status) status.textContent = `${added}: ${button.dataset.title || ""}`;
    setTimeout(() => {
      button.classList.remove("is-added");
      button.disabled = false;
      button.innerHTML = html;
    }, 2400);
  }

  /** A row of option buttons over the card image (several variants). */
  async function chooser(block, button) {
    const card = button.closest("li");
    const open = card.querySelector(".ps-tabs__choose");
    if (open) {
      open.remove();
      button.setAttribute("aria-expanded", "false");
      return;
    }
    let product;
    try {
      const response = await fetch(`${button.dataset.url.split("?")[0]}.js`, { headers: { Accept: "application/json" } });
      product = await response.json();
    } catch (error) {
      location.href = button.dataset.url;
      return;
    }
    const variants = (product.variants || []).filter((variant) => variant.available);
    if (!variants.length) {
      location.href = button.dataset.url;
      return;
    }
    const box = el("div", { class: "ps-tabs__choose", role: "group", "aria-label": button.dataset.title || "" });
    for (const variant of variants.slice(0, 12)) {
      const option = el("button", { type: "button", "data-variant": variant.id });
      option.textContent = variant.title;
      box.append(option);
    }
    box.addEventListener("click", async (event) => {
      const option = event.target.closest("[data-variant]");
      if (!option) return;
      option.disabled = true;
      try {
        await addItems(block, option.dataset.variant);
        box.remove();
        button.setAttribute("aria-expanded", "false");
        done(block, button);
        button.focus();
      } catch (error) {
        option.disabled = false;
      }
    });
    card.append(box);
    button.setAttribute("aria-expanded", "true");
    box.querySelector("button")?.focus();
  }

  async function quickAdd(block, button) {
    if (button.dataset.url) return chooser(block, button);
    button.disabled = true;
    try {
      await addItems(block, button.dataset.id);
      done(block, button);
    } catch (error) {
      button.disabled = false;
    }
  }

  function setup(block) {
    if (block.dataset.psReady) return;
    block.dataset.psReady = "1";
    const box = block.querySelector(".ps-tabs__box");
    const panels = [...box.querySelectorAll(":scope > [data-label]")];
    if (!panels.length) {
      block.hidden = true;
      return;
    }
    const head = el("div", { class: "ps-tabs__head" });
    const heading = box.querySelector(":scope > h2");
    if (heading) head.append(heading);
    const list = el("div", { class: "ps-tabs__list", role: "tablist" });
    if (heading) list.setAttribute("aria-label", heading.textContent.trim());
    const base = block.id || `ps-tabs-${Math.random().toString(36).slice(2, 8)}`;
    panels.forEach((panel, index) => {
      const tab = el("button", { type: "button", role: "tab", class: "ps-tabs__tab", id: `${base}-t${index}`, "aria-controls": `${base}-p${index}` });
      tab.textContent = panel.dataset.label;
      Object.assign(panel, { id: `${base}-p${index}` });
      panel.setAttribute("role", "tabpanel");
      panel.setAttribute("aria-labelledby", tab.id);
      panel.classList.add("ps-tabs__panel");
      panel.querySelector("ul")?.classList.add("ps-tabs__track");
      list.append(tab);
    });
    if (panels.length < 2) list.classList.add("is-single");
    const nav = el("div", { class: "ps-tabs__nav" });
    nav.append(
      el("button", { type: "button", class: "ps-tabs__arrow ps-tabs__arrow--prev", "data-dir": "-1", "aria-label": block.dataset.prev || "Previous" }, arrow),
      el("button", { type: "button", class: "ps-tabs__arrow", "data-dir": "1", "aria-label": block.dataset.next || "Next" }, arrow),
    );
    head.append(list, nav);
    box.prepend(head);
    box.append(el("p", { class: "ps-visually-hidden", role: "status", "aria-live": "polite" }));

    // Name each add button after its product for screen readers.
    box.querySelectorAll(".ps-tabs__add").forEach((button) => {
      const title = button.closest("li")?.querySelector(".ps-tabs__title")?.textContent.trim() || "";
      const label = button.querySelector("span")?.textContent.trim() || "";
      button.dataset.title = title;
      button.setAttribute("aria-label", `${label}: ${title}`);
      if (button.dataset.url) button.setAttribute("aria-expanded", "false");
    });

    list.addEventListener("click", (event) => {
      const tab = event.target.closest('[role="tab"]');
      if (tab) select(block, tab, false);
    });
    list.addEventListener("keydown", (event) => {
      const tabs = [...list.children];
      const index = tabs.indexOf(document.activeElement);
      if (index < 0) return;
      const moves = { ArrowRight: 1, ArrowLeft: -1, Home: -index, End: tabs.length - 1 - index };
      if (!(event.key in moves)) return;
      event.preventDefault();
      select(block, tabs[(index + moves[event.key] + tabs.length) % tabs.length], true);
    });
    nav.addEventListener("click", (event) => {
      const button = event.target.closest(".ps-tabs__arrow");
      const track = block.querySelector("[data-label]:not([hidden]) ul");
      if (!button || !track) return;
      const card = track.querySelector("li");
      const step = card ? card.getBoundingClientRect().width + parseFloat(getComputedStyle(track).columnGap || 0) : track.clientWidth;
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      track.scrollBy({ left: Number(button.dataset.dir) * step * Math.max(1, Math.floor(track.clientWidth / step)), behavior: reduce ? "auto" : "smooth" });
    });
    panels.forEach((panel) => panel.querySelector("ul")?.addEventListener("scroll", () => syncArrows(block), { passive: true }));
    box.addEventListener("click", (event) => {
      const button = event.target.closest(".ps-tabs__add");
      if (button && !button.classList.contains("is-added")) quickAdd(block, button);
    });
    if ("ResizeObserver" in window) new ResizeObserver(() => syncArrows(block)).observe(box);
    select(block, list.firstElementChild, false);
  }

  function init() {
    document.querySelectorAll("[data-ps-tabs]").forEach(setup);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
  document.addEventListener("shopify:section:load", init);
})();
