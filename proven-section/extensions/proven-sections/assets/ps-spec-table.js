/* Specifications Table: grouped label / value rows in one column, zebra
   rows, "Show all" after N rows, spec sheet link. Rows can read product
   metafields (proven.<key>); proven.specs (JSON list) replaces the rows on
   that product. Empty rows are hidden. Contract: docs/SECTION_CONTRACT.md */
(window.PSQ = window.PSQ || []).push([
  "spec-table",
  (el, data, PS) => {
    const { s, ctx } = data;
    const esc = PS.esc;
    const mf = ctx.product?.mf || {};
    const text = (v) => {
      if (v == null) return "";
      if (Array.isArray(v)) return v.map(text).filter(Boolean).join(", ");
      if (typeof v === "object") return text(v.value ?? v.text ?? "");
      return String(v).trim();
    };
    let list = mf.specs;
    if (typeof list === "string") {
      try {
        list = JSON.parse(list);
      } catch {
        list = list.trim();
      }
    }
    let rows = Array.isArray(list)
      ? list.map((r) => ({ g: text(r.group), l: text(r.label || r.name), v: text(r.value), u: text(r.unit) }))
      : // Content source "Product metafield": proven.specs as multi-line text, one "Label | Value" per line.
        s.source === "mf" && typeof list === "string"
        ? list.split(/\r?\n/).map((line) => {
            const [l, ...v] = line.split("|");
            return { g: "", l: l.trim(), v: v.join("|").trim() || " ", u: "" };
          })
        : [];
    if (!rows.length)
      for (let i = 1; i <= 12; i++) {
        const key = text(s[`metafield_${i}`]).replace(/^proven\./, "");
        const fromMf = key ? text(mf[key]) : "";
        rows.push({ g: text(s[`group_${i}`]), l: text(s[`label_${i}`]), v: fromMf || text(s[`value_${i}`]), u: text(s[`unit_${i}`]) });
      }
    rows = rows.filter((r) => r.l && r.v);
    if (!rows.length) return;
    PS.tokens(el, s);

    const id = el.id || `ps-spec-${data.block}`;
    const limit = Number(s.collapse_after) || 0;
    const folds = limit > 0 && rows.length > limit + 1;
    const gs = ["text", "hidden"].includes(s.group_style) ? s.group_style : "bar";
    el.classList.add("ps-spec", `ps-spec--${s.density === "compact" ? "compact" : "comfortable"}`, `ps-spec--g-${gs}`);
    if (s.zebra) el.classList.add("ps-spec--zebra");
    el.style.setProperty("--ps-label-w", `${Number(s.label_width) || 40}%`);

    // Consecutive rows with the same group share one heading.
    const groups = [];
    rows.forEach((r) => {
      const last = groups[groups.length - 1];
      if (last && last.g === r.g) last.rows.push(r);
      else groups.push({ g: r.g, rows: [r] });
    });
    let n = 0;
    const body = groups
      .map((grp) => {
        const start = n;
        const trs = grp.rows
          .map((r, i) => {
            const hide = folds && n++ >= limit;
            if (!folds) n++;
            return `<tr class="ps-spec__row${i % 2 ? " is-alt" : ""}"${hide ? " data-more hidden" : ""}><th scope="row" class="ps-spec__label">${esc(r.l)}</th><td class="ps-spec__value">${esc(
              r.v,
            )}${r.u ? `<span class="ps-spec__unit">${esc(r.u)}</span>` : ""}</td></tr>`;
          })
          .join("");
        const hideGroup = folds && start >= limit;
        return `<tbody class="ps-spec__group"${hideGroup ? " data-more hidden" : ""}>${
          grp.g && gs !== "hidden" ? `<tr class="ps-spec__ghead"><th colspan="2" scope="colgroup">${esc(grp.g)}</th></tr>` : ""
        }${trs}</tbody>`;
      })
      .join("");

    const more = (s.more_label || "Show all").replace("{count}", rows.length);
    el.innerHTML = `<div class="ps-spec__wrap">${
      s.heading || s.subheading
        ? `<div class="ps-spec__head">${s.heading ? `<h2 class="ps-spec__heading ps-heading" id="${id}-h">${esc(s.heading)}</h2>` : ""}${
            s.subheading ? `<p class="ps-spec__sub">${esc(s.subheading)}</p>` : ""
          }</div>`
        : ""
    }<div class="ps-spec__frame ps-surface${s.bordered ? " ps-surface--bordered" : ""}"><table class="ps-spec__table" id="${id}-t"${
      s.heading ? ` aria-labelledby="${id}-h"` : ""
    }>${body}</table></div>${
      folds || (s.download_url && s.download_label)
        ? `<div class="ps-spec__foot">${
            folds
              ? `<button type="button" class="ps-spec__more" aria-expanded="false" aria-controls="${id}-t"><span>${esc(more)}</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></button>`
              : ""
          }${
            s.download_url && s.download_label
              ? `<a class="ps-spec__download" href="${esc(s.download_url)}" target="_blank" rel="noopener"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7 10.5l5 5 5-5M5 19.5h14"/></svg><span>${esc(
                  s.download_label,
                )}</span></a>`
              : ""
          }</div>`
        : ""
    }</div>`;

    const live = !PS.preview && !ctx.design;
    const btn = el.querySelector(".ps-spec__more");
    btn?.addEventListener("click", () => {
      const open = btn.getAttribute("aria-expanded") !== "true";
      btn.setAttribute("aria-expanded", String(open));
      btn.firstChild.textContent = open ? s.less_label || "Show less" : more;
      el.querySelectorAll("[data-more]").forEach((node) => (node.hidden = !open));
      if (!open) el.scrollIntoView({ behavior: PS.reducedMotion() ? "auto" : "smooth", block: "nearest" });
      if (live) PS.track(data, "interact");
    });
    el.querySelector(".ps-spec__download")?.addEventListener("click", () => live && PS.track(data, "interact"));
  },
]);
