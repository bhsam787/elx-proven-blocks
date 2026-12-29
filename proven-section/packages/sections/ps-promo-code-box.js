/* Promo code box: an active campaign code with Copy ("Copied ✓" for 3 s) and
   an optional "Apply now" link (/discount/CODE). Never an empty code field:
   no code, or past the end date, means no box. Settings only. */
(() => {
  const codeOf = (s) => String(s.code || "").trim();
  // "2026-12-31 23:59" in the shopper's local time (h:m:sec when no time is given).
  const at = (text, h, m, sec) => {
    const t = String(text || "").trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2}))?/);
    return t ? new Date(+t[1], t[2] - 1, +t[3], +(t[4] ?? h), +(t[5] ?? m), sec) : null;
  };
  // With a start or end date the box is printed hidden: only the browser knows the time.
  const hidden = (s) => !codeOf(s) || !!(String(s.end_at || "").trim() || String(s.start_at || "").trim());
  const COPY = '<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5v-2a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2"/>';

  (window.PSQ = window.PSQ || []).push([
    "promo-code-box",
    {
      cls: ({ s }) => (codeOf(s) ? `ps-cod ps-cod--${s.layout === "bar" ? "bar" : "coupon"}` : ""),
      style: ({ s }, PS) => (codeOf(s) ? PS.style(s) : "") + (hidden(s) ? "display: none; " : ""),
      attrs: ({ s }) => ({ hidden: hidden(s) }),
      html({ s, id: root }, PS) {
        const code = codeOf(s);
        if (!code) return "";
        const id = `${root}-code`;
        // Built-in icons with a thicker line; "copy" is this section's own shape.
        let icon = s.copy_icon === "none" ? "" : PS.icon(s.copy_icon).replace("ps-icon", "ps-cod__ico").replace('"1.8"', '"2"');
        if (!s.copy_icon || s.copy_icon === "copy") icon = icon.replace(/<path.*?>/, COPY);
        const more = PS.has(s.link_label) && PS.has(s.link_url) ? `<a class="ps-cod__more" href="${PS.esc(s.link_url)}">${PS.esc(s.link_label)}</a>` : "";
        return `<div class="ps-cod__box ps-surface${s.show_border ? " ps-cod__box--dashed" : ""}">
${s.badge ? `<p class="ps-cod__badge ps-heading">${PS.esc(s.badge)}</p>` : ""}
${s.offer || s.details || more ? `<div class="ps-cod__copy">${s.offer ? `<p class="ps-cod__offer">${PS.esc(s.offer)}</p>` : ""}${s.details ? `<p class="ps-cod__details">${PS.esc(s.details)}</p>` : ""}${more}</div>` : ""}
<div class="ps-cod__actions">
<button type="button" class="ps-cod__code" aria-describedby="${id}"><span class="ps-cod__value">${PS.esc(code)}</span><span class="ps-cod__btn">${icon}<span class="ps-cod__label">${PS.esc(s.copy_label || "Copy")}</span></span></button>
${s.show_apply && s.apply_label ? `<a class="ps-cod__apply" href="/discount/${PS.esc(encodeURIComponent(code))}">${PS.esc(s.apply_label)}</a>` : ""}
</div>
<p class="ps-visually-hidden" id="${id}" aria-live="polite"></p></div>`;
      },
      mount(el, { s, ctx }, PS) {
        const live = !PS.preview && !ctx.design;
        const code = codeOf(s);
        const end = at(s.end_at, 23, 59, 59);
        const start = at(s.start_at, 0, 0, 0);
        const show = (yes) => {
          el.hidden = !yes;
          el.style.display = yes ? "" : "none";
        };
        // A line for the merchant instead of the box, without its design.
        const hint = (text) => {
          el.className = "ps ps-js";
          el.removeAttribute("style");
          el.hidden = false;
          el.innerHTML = `<p class="ps-cod__hint">${text}</p>`;
        };
        // Editor preview "Show:": before the start date.
        if (PS.previewState === "before")
          return hint(start ? `(Hidden until ${PS.esc(s.start_at.trim())}. Shoppers see nothing before the start.)` : "(Shown right away. Add a “Show from” date to hide it until the campaign starts.)");
        // Only a real, running campaign: no code, or an ended one, shows nothing
        // (the theme editor still shows it, so the merchant can see the design).
        if (!code) {
          el.hidden = false; // stays display: none
          return ctx.design && hint("Promo code box: add an active discount code in the ELX app to show it.");
        }
        if (end && end <= new Date() && live) return;
        // Not started yet (store only): hidden until the start date.
        const later = (time, yes) => time - Date.now() < 2147483647 && setTimeout(() => show(yes), time - Date.now());
        if (start && live && start > Date.now()) later(start, true);
        else show(true);
        // Hide the box when the campaign ends while the page is open.
        if (end && live) later(end, false);

        const button = el.querySelector(".ps-cod__code");
        const label = el.querySelector(".ps-cod__label");
        const status = el.querySelector("[aria-live]");
        const link = el.querySelector(".ps-cod__apply");
        // After the code is applied: the merchant's page (Shopify takes a path of this store), else back to this one.
        let next = location;
        try {
          if (PS.has(s.apply_to)) next = new URL(s.apply_to, location.origin);
        } catch {}
        if (link) link.href = `${(ctx.routes.root || "/").replace(/\/?$/, "/")}discount/${encodeURIComponent(code)}?redirect=${encodeURIComponent(next.pathname + next.search)}`;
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
        // Editor preview "Show:": the code right after copying.
        if (PS.previewState === "copied") {
          button.classList.add("is-copied");
          label.textContent = s.copied_label || "✓";
        }
      },
    },
  ]);
})();
