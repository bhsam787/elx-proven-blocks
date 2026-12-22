/* Promo code box: an active campaign code with Copy ("Copied ✓" for 3 s) and
   an optional "Apply now" link (/discount/CODE). Never an empty code field:
   no code, or past the end date, means no box. Settings only. */
(window.PSQ = window.PSQ || []).push([
  "promo-code-box",
  (el, data, PS) => {
    const { s, ctx } = data;
    const live = !PS.preview && !ctx.design;
    const code = String(s.code || "").trim();
    // "2026-12-31 23:59" in the shopper's local time (h:m:sec when no time is given).
    const at = (text, h, m, sec) => {
      const t = String(text || "").trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2}))?/);
      return t ? new Date(+t[1], t[2] - 1, +t[3], +(t[4] ?? h), +(t[5] ?? m), sec) : null;
    };
    const end = at(s.end_at, 23, 59, 59);
    const start = at(s.start_at, 0, 0, 0);
    // Editor preview "Show:": before the start date.
    if (PS.previewState === "before") {
      el.innerHTML = `<p class="ps-cod__hint">${start ? `(Hidden until ${PS.esc(s.start_at.trim())}. Shoppers see nothing before the start.)` : "(Shown right away. Add a “Show from” date to hide it until the campaign starts.)"}</p>`;
      return;
    }
    // Only a real, running campaign: no code, or an ended one, shows nothing
    // (the theme editor still shows it, so the merchant can see the design).
    if (!code || (end && end <= new Date() && live)) {
      if (ctx.design) el.innerHTML = '<p class="ps-cod__hint">Promo code box: add an active discount code in the ELX app to show it.</p>';
      else el.style.display = "none";
      return;
    }
    PS.tokens(el, s);
    el.classList.add("ps-cod", s.layout === "bar" ? "ps-cod--bar" : "ps-cod--coupon");
    const root = (ctx.routes.root || "/").replace(/\/?$/, "/");
    const apply = `${root}discount/${encodeURIComponent(code)}?redirect=${encodeURIComponent(location.pathname + location.search)}`;
    const id = `${el.id}-code`;
    // Copy button icon: built-in shapes, an uploaded icon, or none.
    const ICO = {
      copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5v-2a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2"/>',
      tag: '<path d="M3.5 12.6V4.5a1 1 0 0 1 1-1h8.1a1 1 0 0 1 .7.3l7.2 7.2a1 1 0 0 1 0 1.4l-8.1 8.1a1 1 0 0 1-1.4 0l-7.2-7.2a1 1 0 0 1-.3-.7Z"/><circle cx="8.2" cy="8.2" r="1.4"/>',
      check: '<path d="m5 12.5 4.2 4.2L19 7"/>',
    };
    const ic = s.copy_icon || "copy";
    const icon = ic === "none" ? "" : PS.iconImg(ic, "ps-cod__ico") || `<svg class="ps-cod__ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICO[ic] || ICO.copy}</svg>`;
    el.innerHTML = `<div class="ps-cod__box ps-surface${s.show_border ? " ps-cod__box--dashed" : ""}">
${s.badge ? `<p class="ps-cod__badge ps-heading">${PS.esc(s.badge)}</p>` : ""}
${s.offer || s.details ? `<div class="ps-cod__copy">${s.offer ? `<p class="ps-cod__offer">${PS.esc(s.offer)}</p>` : ""}${s.details ? `<p class="ps-cod__details">${PS.esc(s.details)}</p>` : ""}</div>` : ""}
<div class="ps-cod__actions">
<button type="button" class="ps-cod__code" aria-describedby="${id}"><span class="ps-cod__value">${PS.esc(code)}</span><span class="ps-cod__btn">${icon}<span class="ps-cod__label">${PS.esc(s.copy_label || "Copy")}</span></span></button>
${s.show_apply && s.apply_label ? `<a class="ps-cod__apply" href="${PS.esc(apply)}">${PS.esc(s.apply_label)}</a>` : ""}
</div>
<p class="ps-visually-hidden" id="${id}" aria-live="polite"></p></div>`;

    const button = el.querySelector(".ps-cod__code");
    const label = el.querySelector(".ps-cod__label");
    const status = el.querySelector(`#${CSS.escape(id)}`);
    const track = () => live && PS.track(data, "interact");
    let reset;
    const copy = async () => {
      try {
        await navigator.clipboard.writeText(code);
        return true;
      } catch {
        // Older browsers and non-secure pages: copy through a hidden field.
        const field = document.createElement("textarea");
        field.value = code;
        field.setAttribute("readonly", "");
        field.style.cssText = "position:fixed;opacity:0;pointer-events:none";
        document.body.appendChild(field);
        field.select();
        let ok = false;
        try {
          ok = document.execCommand("copy");
        } catch {}
        field.remove();
        return ok;
      }
    };
    button.addEventListener("click", async () => {
      track();
      if (!(await copy())) {
        // Clipboard blocked: select the code so the shopper can copy it by hand.
        const range = document.createRange();
        range.selectNodeContents(el.querySelector(".ps-cod__value"));
        getSelection()?.removeAllRanges();
        getSelection()?.addRange(range);
        return;
      }
      const done = s.copied_label || "✓";
      button.classList.add("is-copied");
      label.textContent = done;
      status.textContent = `${code}: ${done}`;
      clearTimeout(reset);
      reset = setTimeout(() => {
        button.classList.remove("is-copied");
        label.textContent = s.copy_label || "Copy";
        status.textContent = "";
      }, 3000);
    });
    el.querySelector(".ps-cod__apply")?.addEventListener("click", track);
    // Editor preview "Show:": the code right after copying.
    if (PS.previewState === "copied") {
      button.classList.add("is-copied");
      label.textContent = s.copied_label || "✓";
    }

    // Not started yet (store only): hidden until the start date.
    if (start && live && start > Date.now()) {
      el.style.display = "none";
      const wait = start - Date.now();
      if (wait < 2147483647) setTimeout(() => (el.style.display = ""), wait);
    }
    // Hide the box when the campaign ends while the page is open.
    if (end && live) {
      const left = end - Date.now();
      if (left < 2147483647) setTimeout(() => (el.style.display = "none"), left);
    }
  },
]);
