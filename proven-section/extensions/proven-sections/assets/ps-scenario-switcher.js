/* Use-Case Switcher: tabs (or a slider) of situations ("Side sleeper",
   "Running"…). Each one shows an image with an optional badge and a few lines
   on how the product helps there. Contract: docs/SECTION_CONTRACT.md */
(window.PSQ = window.PSQ || []).push([
  "scenario-switcher",
  (el, data, PS) => {
    const { s, ctx } = data;
    PS.tokens(el, s);
    el.classList.add("ps-scn");
    const items = Array.from({ length: 12 }, (_, i) => i + 1)
      .map((n) => ({
        label: s[`label_${n}`],
        image: s[`image_${n}`],
        title: s[`title_${n}`],
        text: String(s[`text_${n}`] || "").split("\n").map((l) => l.trim()).filter(Boolean),
        badge: s[`badge_${n}`],
        option: String(s[`option_${n}`] || "").trim(),
      }))
      .filter((it) => it.label && (it.text.length || it.image || it.title));
    if (!items.length) return;

    const slider = s.layout === "slider";
    const svg = (path, cls = "ps-icon") =>
      `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
    const IC = { check: "m5 12.5 4.2 4.2L19 7", star: "M12 4.5l2.3 4.7 5.2.8-3.8 3.6.9 5.1L12 16.3l-4.6 2.4.9-5.1-3.8-3.6 5.2-.8z", heart: "M12 19s-6.5-4-6.5-8.6A3.7 3.7 0 0 1 12 8.2a3.7 3.7 0 0 1 6.5 2.2C18.5 15 12 19 12 19Z", bolt: "M13 4 6 13h5l-1 7 7-9h-5z" };
    const ico = (v) => (v === "none" ? "" : PS.iconImg(v) || svg(`<path d="${IC[v] || IC.check}"/>`));
    const PT = ico(s.point_icon);
    const BG = ico(s.badge_icon);
    const id = (n) => `${el.id}-t${n}`;
    const low = (v) => String(v ?? "").trim().toLowerCase();
    let index = 0;
    let used = false;
    let timer = null;
    let stopped = false;
    const use = () => {
      stopped = true;
      stop();
      if (used || PS.preview || ctx.design) return;
      used = true;
      PS.track(data, "interact");
    };

    // The scenario's option value (e.g. "Firm"), when the product has it.
    const variantFor = (value) => {
      if (!value || !ctx.product?.variants) return null;
      const want = low(value);
      return ctx.product.variants.find((v) => [v.option1, v.option2, v.option3].some((o) => low(o) === want)) || null;
    };
    function choose(value) {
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
      const match = variantFor(value);
      const field = PS.productForm()?.querySelector('[name="id"]');
      if (match && field) {
        field.value = match.id;
        field.dispatchEvent(new Event("change", { bubbles: true }));
      }
    }

    const panel = (it, n) => {
      const media = it.image
        ? `<div class="ps-scn__media"><img class="ps-scn__img" src="${PS.esc(it.image)}" alt="${PS.esc(it.title || it.label)}" width="800" height="800" loading="lazy">${
            it.badge ? `<span class="ps-scn__badge">${BG}${PS.esc(it.badge)}</span>` : ""
          }</div>`
        : "";
      const pick = it.option && variantFor(it.option) && s.option_button
        ? `<button type="button" class="ps-scn__pick" data-option="${PS.esc(it.option)}">${PS.fill(s.option_button, { option: it.option })}</button>`
        : "";
      return `<div class="ps-scn__panel${media ? "" : " ps-scn__panel--text"}" id="${id(n)}-p" role="tabpanel" aria-labelledby="${id(n)}"${n === index ? "" : " hidden"}>
        ${media}
        <div class="ps-scn__copy">
          ${it.title ? `<p class="ps-scn__title ps-heading">${PS.esc(it.title)}</p>` : ""}
          ${!media && it.badge ? `<span class="ps-scn__badge ps-scn__badge--inline">${BG}${PS.esc(it.badge)}</span>` : ""}
          ${it.text.length ? `<ul class="ps-scn__points">${it.text.map((t) => `<li>${PT}<span>${PS.esc(t)}</span></li>`).join("")}</ul>` : ""}
          ${pick}
        </div>
      </div>`;
    };

    const arrows = slider && items.length > 1
      ? `<div class="ps-scn__nav"><button type="button" class="ps-scn__arrow" data-step="-1" aria-label="${PS.esc(s.prev_label || "Previous")}">${svg('<path d="m15 6-6 6 6 6"/>')}</button><span class="ps-scn__count" aria-live="polite"></span><button type="button" class="ps-scn__arrow" data-step="1" aria-label="${PS.esc(s.next_label || "Next")}">${svg('<path d="m9 6 6 6-6 6"/>')}</button></div>`
      : "";
    el.innerHTML = `<div class="ps-scn__box ps-surface${s.show_border ? " ps-surface--bordered" : ""}${slider ? " ps-scn--slider" : ""}">
      ${s.heading || s.intro ? `<div class="ps-scn__head">${s.heading ? `<h2 class="ps-scn__heading ps-heading">${PS.esc(s.heading)}</h2>` : ""}${s.intro ? `<p class="ps-scn__intro ps-muted">${PS.esc(s.intro)}</p>` : ""}</div>` : ""}
      <div class="ps-scn__tabs" role="tablist"${s.heading ? ` aria-label="${PS.esc(s.heading)}"` : ""}>${items
        .map((it, n) => `<button type="button" class="ps-scn__tab" role="tab" id="${id(n)}" aria-controls="${id(n)}-p" aria-selected="${n === index}" tabindex="${n === index ? 0 : -1}">${PS.esc(it.label)}</button>`)
        .join("")}</div>
      <div class="ps-scn__stage">${items.map(panel).join("")}</div>
      ${arrows}
    </div>`;

    const tabs = [...el.querySelectorAll(".ps-scn__tab")];
    const panels = [...el.querySelectorAll(".ps-scn__panel")];
    const count = el.querySelector(".ps-scn__count");
    function show(n, focus) {
      index = (n + items.length) % items.length;
      tabs.forEach((tab, i) => {
        tab.setAttribute("aria-selected", i === index);
        tab.tabIndex = i === index ? 0 : -1;
      });
      panels.forEach((p, i) => (p.hidden = i !== index));
      if (count) count.innerHTML = PS.fill(s.count_label || "{n} / {total}", { n: index + 1, total: items.length });
      if (focus) tabs[index].focus();
      // Keep the active tab visible in a scrolling tab row (never scrolls the page).
      const tab = tabs[index];
      const strip = tab.parentNode;
      if (tab.offsetLeft < strip.scrollLeft || tab.offsetLeft + tab.offsetWidth > strip.scrollLeft + strip.clientWidth) {
        strip.scrollTo?.({ left: tab.offsetLeft - 12, behavior: PS.reducedMotion() ? "auto" : "smooth" });
      }
    }
    show(0);

    el.addEventListener("click", (event) => {
      const tab = event.target.closest(".ps-scn__tab");
      const arrow = event.target.closest(".ps-scn__arrow");
      const pick = event.target.closest(".ps-scn__pick");
      if (tab) show(tabs.indexOf(tab));
      if (arrow) show(index + Number(arrow.dataset.step));
      if (pick) choose(pick.dataset.option);
      if (tab || arrow || pick) use();
    });
    el.querySelector(".ps-scn__tabs").addEventListener("keydown", (event) => {
      const step = { ArrowRight: 1, ArrowLeft: -1, Home: -index, End: items.length - 1 - index }[event.key];
      if (step === undefined) return;
      event.preventDefault();
      show(index + step, true);
      use();
    });

    // Edge fades on a tab row that scrolls sideways, so shoppers see there are more tabs.
    const strip = el.querySelector(".ps-scn__tabs");
    // Right-to-left: the row starts at the right and scrollLeft runs 0 → -max, so the sides swap.
    const fade = () => {
      const max = strip.scrollWidth - strip.clientWidth;
      const x = Math.abs(strip.scrollLeft);
      const rtl = getComputedStyle(strip).direction === "rtl";
      const moreBefore = x > 2;
      const moreAfter = max > 2 && x < max - 2;
      strip.classList.toggle("is-fade-l", rtl ? moreAfter : moreBefore);
      strip.classList.toggle("is-fade-r", rtl ? moreBefore : moreAfter);
    };
    strip.addEventListener("scroll", fade, { passive: true });
    if (window.ResizeObserver) new ResizeObserver(fade).observe(strip);
    fade();

    // Swipe the image on touch screens.
    let startX = null;
    const stage = el.querySelector(".ps-scn__stage");
    stage.addEventListener("touchstart", (e) => (startX = e.touches[0].clientX), { passive: true });
    stage.addEventListener("touchend", (e) => {
      if (startX === null) return;
      const dx = e.changedTouches[0].clientX - startX;
      startX = null;
      if (Math.abs(dx) > 45 && items.length > 1) {
        show(index + (dx < 0 ? 1 : -1));
        use();
      }
    });

    // Optional autoplay: starts when on screen, stops for good on any interaction.
    function stop() {
      clearInterval(timer);
      timer = null;
    }
    if (s.autoplay && items.length > 1 && !PS.reducedMotion()) {
      PS.inView(el, () => {
        if (stopped) return;
        timer = setInterval(() => (el.isConnected ? show(index + 1) : stop()), Math.max(3, Number(s.autoplay_seconds) || 6) * 1000);
      }, { threshold: 0.4 });
      ["pointerenter", "focusin"].forEach((name) => el.addEventListener(name, () => ((stopped = true), stop())));
    }
  },
]);
