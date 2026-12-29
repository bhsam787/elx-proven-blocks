/* Use-Case Switcher: tabs (or a slider) of situations ("Side sleeper",
   "Running"…). Each one shows an image with an optional badge and a few lines
   on how the product helps there. Contract: docs/SECTION_CONTRACT.md */
(() => {
  const low = (v) => String(v ?? "").trim().toLowerCase();
  const svg = (path) =>
    `<svg class="ps-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`;
  const ICONS = {
    check: "m5 12.5 4.2 4.2L19 7",
    star: "M12 4.5l2.3 4.7 5.2.8-3.8 3.6.9 5.1L12 16.3l-4.6 2.4.9-5.1-3.8-3.6 5.2-.8z",
    heart: "M12 19s-6.5-4-6.5-8.6A3.7 3.7 0 0 1 12 8.2a3.7 3.7 0 0 1 6.5 2.2C18.5 15 12 19 12 19Z",
    bolt: "M13 4 6 13h5l-1 7 7-9h-5z",
  };
  const icon = (name, PS) => (name === "none" ? "" : PS.iconImg(name) || svg(ICONS[name] || ICONS.check));
  const itemsOf = (s) =>
    Array.from({ length: 12 }, (_, i) => i + 1)
      .map((n) => ({
        label: s[`label_${n}`],
        image: s[`image_${n}`],
        title: s[`title_${n}`],
        text: String(s[`text_${n}`] || "").split("\n").map((l) => l.trim()).filter(Boolean),
        badge: s[`badge_${n}`],
        option: String(s[`option_${n}`] || "").trim(),
        link: String(s[`link_${n}`] || "").trim(),
        go: s[`link_label_${n}`],
      }))
      .filter((it) => it.label && (it.text.length || it.image || it.title));
  const countOf = (s, n, total, PS) => PS.fill(s.count_label || "{n} / {total}", { n, total });
  /** The variant with this option value (e.g. "Firm"), when the product has it. */
  const variantFor = (ctx, value) => ctx.product?.variants?.find((v) => [v.option1, v.option2, v.option3].some((o) => low(o) === low(value)));

  function html({ s, ctx, id }, PS) {
    const esc = PS.esc;
    const items = itemsOf(s);
    if (!items.length) return "";
    const slider = s.layout === "slider";
    const badge = (it, cls) => (it.badge ? `<span class="ps-scn__badge${cls}">${icon(s.badge_icon, PS)}${esc(it.badge)}</span>` : "");
    const point = icon(s.point_icon, PS);
    const tab = (it, n) =>
      `<button type="button" class="ps-scn__tab" role="tab" id="${id}-t${n}" aria-controls="${id}-t${n}-p" aria-selected="${n === 0}" tabindex="${n === 0 ? 0 : -1}">${esc(it.label)}</button>`;
    const panel = (it, n) => {
      const media = it.image
        ? `<div class="ps-scn__media"><img class="ps-scn__img" src="${esc(PS.sized(it.image, 1400))}" alt="${esc(it.title || it.label)}" width="800" height="800" loading="lazy">${badge(it, "")}</div>`
        : "";
      // The app knows no product yet: it prints the button, the page takes it out for products without that option.
      const pick = it.option && s.option_button && (!ctx.page || variantFor(ctx, it.option))
        ? `<button type="button" class="ps-scn__pick" data-option="${esc(it.option)}">${PS.fill(s.option_button, { option: it.option })}</button>`
        : "";
      return `<div class="ps-scn__panel${media ? "" : " ps-scn__panel--text"}" id="${id}-t${n}-p" role="tabpanel" aria-labelledby="${id}-t${n}"${n === 0 ? "" : " hidden"}>
        ${media}
        <div class="ps-scn__copy">
          ${it.title ? `<p class="ps-scn__title ps-heading">${PS.linked(esc(it.title), it.go ? "" : it.link)}</p>` : ""}
          ${media ? "" : badge(it, " ps-scn__badge--inline")}
          ${it.text.length ? `<ul class="ps-scn__points">${it.text.map((t) => `<li>${point}<span>${esc(t)}</span></li>`).join("")}</ul>` : ""}
          ${pick}${it.link && (it.go || !it.title) ? `<a class="ps-scn__go" href="${esc(it.link)}">${esc(it.go || it.label)}</a>` : ""}
        </div>
      </div>`;
    };
    const arrow = (step, label, path) => `<button type="button" class="ps-scn__arrow" data-step="${step}" aria-label="${esc(label)}">${svg(path)}</button>`;
    const nav = slider && items.length > 1
      ? `<div class="ps-scn__nav">${arrow(-1, s.prev_label || "Previous", "m15 6-6 6 6 6")}<span class="ps-scn__count" aria-live="polite">${countOf(s, 1, items.length, PS)}</span>${arrow(1, s.next_label || "Next", "m9 6 6 6-6 6")}</div>`
      : "";
    const heading = s.heading ? `<h2 class="ps-scn__heading ps-heading">${esc(s.heading)}</h2>` : "";
    const intro = s.intro ? `<p class="ps-scn__intro ps-muted">${esc(s.intro)}</p>` : "";
    return `<div class="ps-scn__box ps-surface${s.show_border ? " ps-surface--bordered" : ""}${slider ? " ps-scn--slider" : ""}">
      ${heading || intro ? `<div class="ps-scn__head">${heading}${intro}</div>` : ""}
      <div class="ps-scn__tabs" role="tablist"${s.heading ? ` aria-label="${esc(s.heading)}"` : ""}>${items.map(tab).join("")}</div>
      <div class="ps-scn__stage">${items.map(panel).join("")}</div>
      ${nav}
    </div>`;
  }

  // Select a value in the theme's picker (radio, select), else set the variant id.
  function choose(value, ctx, PS) {
    const want = low(value);
    const scopes = [...document.querySelectorAll('variant-picker, variant-selects, variant-radios, [data-variant-picker], form[action*="/cart/add"]')].filter((n) => !n.closest(".ps"));
    for (const scope of scopes) {
      const radio = [...scope.querySelectorAll('input[type="radio"]')].find((r) => low(r.value) === want);
      if (radio) return radio.checked || radio.click();
      for (const select of scope.querySelectorAll("select")) {
        const option = [...select.options].find((o) => low(o.value) === want);
        if (option) {
          select.value = option.value;
          return select.dispatchEvent(new Event("change", { bubbles: true }));
        }
      }
    }
    const match = variantFor(ctx, value);
    const field = PS.productForm()?.querySelector('[name="id"]');
    if (match && field) {
      field.value = match.id;
      field.dispatchEvent(new Event("change", { bubbles: true }));
    }
  }

  function mount(el, data, PS) {
    const { s, ctx } = data;
    const tabs = [...el.querySelectorAll(".ps-scn__tab")];
    if (!tabs.length) return;
    const strip = tabs[0].parentNode;
    const panels = [...el.querySelectorAll(".ps-scn__panel")];
    const count = el.querySelector(".ps-scn__count");
    let index = 0;
    let timer = null;
    let stopped = !s.autoplay || tabs.length < 2 || PS.reducedMotion();
    const stop = () => {
      clearInterval(timer);
      stopped = true;
    };
    const use = () => {
      stop();
      PS.track(data, "interact");
    };

    function show(n, focus) {
      index = (n + tabs.length) % tabs.length;
      tabs.forEach((tab, i) => {
        tab.setAttribute("aria-selected", i === index);
        tab.tabIndex = i === index ? 0 : -1;
      });
      panels.forEach((p, i) => (p.hidden = i !== index));
      if (count) count.innerHTML = countOf(s, index + 1, tabs.length, PS);
      const tab = tabs[index];
      if (focus) tab.focus();
      // Keep the active tab visible in a scrolling tab row (never scrolls the page).
      requestAnimationFrame(() => {
        if (tab.offsetLeft < strip.scrollLeft || tab.offsetLeft + tab.offsetWidth > strip.scrollLeft + strip.clientWidth) {
          strip.scrollTo?.({ left: tab.offsetLeft - 12, behavior: PS.reducedMotion() ? "auto" : "smooth" });
        }
      });
    }

    el.addEventListener("click", (event) => {
      const button = event.target.closest(".ps-scn__tab, .ps-scn__arrow, .ps-scn__pick");
      if (!button) return void (event.target.closest("a") && PS.track(data, "interact"));
      if (button.matches(".ps-scn__tab")) show(tabs.indexOf(button));
      else if (button.matches(".ps-scn__arrow")) show(index + Number(button.dataset.step));
      // After the next paint: the theme's own work on a variant change can take a while.
      else requestAnimationFrame(() => setTimeout(() => choose(button.dataset.option, ctx, PS)));
      use();
    });
    strip.addEventListener("keydown", (event) => {
      const step = { ArrowRight: 1, ArrowLeft: -1, Home: -index, End: tabs.length - 1 - index }[event.key];
      if (step === undefined) return;
      event.preventDefault();
      show(index + step, true);
      use();
    });

    // Edge fades on a tab row that scrolls sideways, so shoppers see there are more tabs.
    // Right-to-left: the row starts at the right and scrollLeft runs 0 → -max, so the sides swap.
    const fade = () => {
      frame = 0;
      const max = strip.scrollWidth - strip.clientWidth;
      const x = Math.abs(strip.scrollLeft);
      const rtl = getComputedStyle(strip).direction === "rtl";
      const moreBefore = x > 2;
      const moreAfter = max > 2 && x < max - 2;
      strip.classList.toggle("is-fade-l", rtl ? moreAfter : moreBefore);
      strip.classList.toggle("is-fade-r", rtl ? moreBefore : moreAfter);
    };
    let frame = 0;
    strip.addEventListener("scroll", () => (frame ||= requestAnimationFrame(fade)), { passive: true });
    if (window.ResizeObserver) new ResizeObserver(fade).observe(strip); // also calls it at once
    else fade();

    // Swipe the image on touch screens.
    let startX = null;
    const stage = el.querySelector(".ps-scn__stage");
    stage.addEventListener("touchstart", (e) => (startX = e.touches[0].clientX), { passive: true });
    stage.addEventListener("touchend", (e) => {
      if (startX === null) return;
      const dx = e.changedTouches[0].clientX - startX;
      startX = null;
      if (Math.abs(dx) > 45 && tabs.length > 1) {
        show(index + (dx < 0 ? 1 : -1));
        use();
      }
    });

    // Optional autoplay: runs while on screen, stops for good on any interaction.
    if (stopped) return;
    PS.onScreen(el, (yes) => {
      clearInterval(timer);
      if (yes && !stopped) timer = setInterval(() => (el.isConnected ? show(index + 1) : stop()), Math.max(3, Number(s.autoplay_seconds) || 6) * 1000);
    });
    ["pointerenter", "focusin"].forEach((name) => el.addEventListener(name, stop));
  }

  (window.PSQ = window.PSQ || []).push([
    "scenario-switcher",
    {
      interact: false, // also a swipe and the arrow keys, see use()
      cls: () => "ps-scn",
      html,
      mount,
    },
  ]);
})();
