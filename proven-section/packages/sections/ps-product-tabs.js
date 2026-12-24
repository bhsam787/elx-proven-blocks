/* Tabbed product slider: one row of product cards per tab, with arrows and quick add.
   The cards come from the store: snippets/ps-live.liquid. Products with several variants
   open a small size/option chooser. */
(() => {
  const ARROW = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>';
  /** Merchant HTML as the text of an attribute. */
  const plain = (html) => String(html ?? "").replace(/<[^>]*>/g, "").trim().replace(/"/g, "&quot;");
  const labels = (s) => [1, 2, 3, 4, 5, 6].filter((i) => String(s[`tab_${i}_label`] ?? "").trim());

  function html(data, PS) {
    const { s, id } = data;
    const { esc, has } = PS;
    const tabs = labels(s);
    const heading = has(s.heading) ? `<h2 class="ps-heading">${s.heading}</h2>` : "";
    const box = (inner) => `<div class="ps-tabs__box ps-surface${s.show_border ? " ps-surface--bordered" : ""}">${inner}</div>`;
    if (!tabs.length) return box(heading);
    // Every row's cards are printed by snippets/ps-live.liquid.
    const live = PS.live(data);
    const at = (n) => (live[0] === "[[0]]" ? `[[${n}]]` : (live[n] ?? ""));
    const tab = (i, n) =>
      `<button type="button" role="tab" class="ps-tabs__tab" id="${id}-t${n}" aria-controls="${id}-p${n}" aria-selected="${!n}" tabindex="${n ? -1 : 0}">${esc(s[`tab_${i}_label`])}</button>`;
    const panel = (i, n) => `<div data-label="${esc(s[`tab_${i}_label`])}" id="${id}-p${n}" role="tabpanel" aria-labelledby="${id}-t${n}" class="ps-tabs__panel"${n ? " hidden" : ""}>${at(n + 1)}</div>`;
    return box(`<div class="ps-tabs__head">${heading}
        <div class="ps-tabs__list${tabs.length < 2 ? " is-single" : ""}" role="tablist"${heading ? ` aria-label="${plain(s.heading)}"` : ""}>${tabs.map(tab).join("")}</div>
        <div class="ps-tabs__nav" ${at(0)}>
          <button type="button" class="ps-tabs__arrow ps-tabs__arrow--prev" data-dir="-1" aria-label="${esc(s.prev_label || "Previous")}" disabled>${ARROW}</button>
          <button type="button" class="ps-tabs__arrow" data-dir="1" aria-label="${esc(s.next_label || "Next")}">${ARROW}</button>
        </div></div>
      ${tabs.map(panel).join("")}
      <p class="ps-visually-hidden" role="status" aria-live="polite"></p>`);
  }

  function mount(el, data, PS) {
    const { s } = data;
    const list = el.querySelector(".ps-tabs__list");
    if (!list) return;
    const box = el.querySelector(".ps-tabs__box");
    const nav = el.querySelector(".ps-tabs__nav");
    const [prev, next] = nav.children;
    const status = el.querySelector('[role="status"]');
    const tabs = [...list.children];
    const panels = [...el.querySelectorAll(".ps-tabs__panel")];
    const track = () => panels.find((panel) => !panel.hidden).firstElementChild;

    /** Arrows show only when the active row overflows. Once per frame. */
    let frame = 0;
    const sync = () => {
      frame ||= requestAnimationFrame(() => {
        frame = 0;
        const row = track();
        const left = row.scrollLeft;
        const max = row.scrollWidth - row.clientWidth;
        nav.hidden = max <= 2;
        prev.disabled = left <= 2;
        next.disabled = left >= max - 2;
      });
    };
    const select = (tab, focus) => {
      tabs.forEach((other, n) => {
        const active = other === tab;
        other.setAttribute("aria-selected", String(active));
        other.tabIndex = active ? 0 : -1;
        panels[n].hidden = !active;
      });
      if (focus) tab.focus();
      sync();
    };

    async function addItem(id) {
      await PS.addToCart({ id: Number(id), quantity: 1 });
      PS.track(data, "add_to_cart");
    }
    function done(button) {
      const added = s.added_label || "Added";
      const label = button.innerHTML;
      const sign = s.added_symbol ?? "\u2713";
      button.classList.add("is-added");
      button.textContent = sign ? `${sign} ${added}` : added;
      status.textContent = `${added}: ${button.dataset.title}`;
      setTimeout(() => {
        button.classList.remove("is-added");
        button.disabled = false;
        button.innerHTML = label;
      }, 2400);
    }
    /** A row of option buttons over the card image (several variants). */
    async function chooser(button) {
      const card = button.closest("li");
      const open = card.querySelector(".ps-tabs__choose");
      if (open) {
        open.remove();
        button.setAttribute("aria-expanded", "false");
        return;
      }
      if (button.getAttribute("aria-busy")) return;
      button.setAttribute("aria-busy", "true");
      const { url, title } = button.dataset;
      let variants = [];
      try {
        const response = await fetch(`${url.split("?")[0]}.js`, { headers: { Accept: "application/json" } });
        variants = ((await response.json()).variants || []).filter((variant) => variant.available);
      } catch {}
      button.removeAttribute("aria-busy");
      // Sold out meanwhile, or the request failed: the product page has the answer.
      if (!variants.length) return void (location.href = url);
      const choose = document.createElement("div");
      choose.className = "ps-tabs__choose";
      choose.setAttribute("role", "group");
      choose.setAttribute("aria-label", title);
      choose.innerHTML = variants.slice(0, 12).map((variant) => `<button type="button" data-variant="${variant.id}">${PS.esc(variant.title)}</button>`).join("");
      choose.addEventListener("click", async (event) => {
        const option = event.target.closest("[data-variant]");
        if (!option) return;
        option.disabled = true;
        try {
          await addItem(option.dataset.variant);
          choose.remove();
          button.setAttribute("aria-expanded", "false");
          done(button);
          button.focus();
        } catch {
          option.disabled = false;
        }
      });
      card.append(choose);
      button.setAttribute("aria-expanded", "true");
      choose.firstElementChild.focus();
    }
    async function quickAdd(button) {
      if (button.dataset.url) return chooser(button);
      button.disabled = true;
      try {
        await addItem(button.dataset.id);
        done(button);
      } catch {
        button.disabled = false;
      }
    }

    list.addEventListener("click", (event) => {
      const tab = event.target.closest('[role="tab"]');
      if (tab) select(tab);
    });
    list.addEventListener("keydown", (event) => {
      const index = tabs.indexOf(document.activeElement);
      const moves = { ArrowRight: 1, ArrowLeft: -1, Home: -index, End: tabs.length - 1 - index };
      if (index < 0 || !(event.key in moves)) return;
      event.preventDefault();
      select(tabs[(index + moves[event.key] + tabs.length) % tabs.length], true);
    });
    nav.addEventListener("click", (event) => {
      const button = event.target.closest(".ps-tabs__arrow");
      if (!button) return;
      const row = track();
      const card = row.querySelector("li");
      const width = row.clientWidth;
      const step = card ? card.getBoundingClientRect().width + parseFloat(getComputedStyle(row).columnGap || 0) : width;
      row.scrollBy({ left: Number(button.dataset.dir) * step * Math.max(1, Math.floor(width / step)), behavior: PS.reducedMotion() ? "auto" : "smooth" });
    });
    panels.forEach((panel) => panel.firstElementChild.addEventListener("scroll", sync, { passive: true }));
    box.addEventListener("click", (event) => {
      const button = event.target.closest(".ps-tabs__add");
      if (button && !button.classList.contains("is-added")) quickAdd(button);
    });
    // Also calls sync once now, after the browser's own layout.
    if (window.ResizeObserver) new ResizeObserver(sync).observe(box);
    else sync();
  }

  (window.PSQ = window.PSQ || []).push([
    "product-tabs",
    {
      cls: ({ s }) => `ps-tabs ps-tabs--${s.image_ratio} ps-tabs--${s.look || "classic"}`,
      style: ({ s }, PS) => `${PS.style(s)}--ps-cols: ${s.columns};`,
      attrs: ({ s }) => ({
        "data-ps-ready": "1", // the CSS shows only the first row without it
        "data-added": s.added_label ?? "",
        "data-as": s.added_symbol,
        "data-prev": s.prev_label ?? "",
        "data-next": s.next_label ?? "",
        hidden: !labels(s).length,
      }),
      html,
      mount,
    },
  ]);
})();
