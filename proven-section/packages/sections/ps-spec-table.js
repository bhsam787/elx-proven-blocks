/* Specifications Table: grouped label / value rows in one column, zebra
   rows, "Show all" after N rows, spec sheet link. Rows come from the
   section's settings; empty rows are hidden. Contract: docs/SECTION_CONTRACT.md */
(() => {
  const text = (v) => (v == null ? "" : String(v).trim());
  const groupStyle = (s) => (["text", "hidden"].includes(s.group_style) ? s.group_style : "bar");
  const rowsOf = (s) => {
    const rows = [];
    for (let i = 1; i <= 12; i++) rows.push({ g: text(s[`group_${i}`]), l: text(s[`label_${i}`]), v: text(s[`value_${i}`]), u: text(s[`unit_${i}`]), url: s[`link_${i}`] });
    return rows.filter((r) => r.l && r.v);
  };

  function html({ s, id }, PS) {
    const esc = PS.esc;
    const rows = rowsOf(s);
    if (!rows.length) return "";
    const limit = Number(s.collapse_after) || 0;
    const folds = limit > 0 && rows.length > limit + 1;
    const gs = groupStyle(s);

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
            const hide = folds && n >= limit;
            n++;
            return `<tr class="ps-spec__row${i % 2 ? " is-alt" : ""}"${hide ? " data-more hidden" : ""}><th scope="row" class="ps-spec__label">${esc(r.l)}</th><td class="ps-spec__value">${PS.linked(esc(r.v), r.url)}${r.u ? `<span class="ps-spec__unit">${esc(r.u)}</span>` : ""}</td></tr>`;
          })
          .join("");
        const hideGroup = folds && start >= limit;
        return `<tbody class="ps-spec__group"${hideGroup ? " data-more hidden" : ""}>${
          grp.g && gs !== "hidden" ? `<tr class="ps-spec__ghead"><th colspan="2" scope="colgroup">${esc(grp.g)}</th></tr>` : ""
        }${trs}</tbody>`;
      })
      .join("");

    const more = (s.more_label || "Show all").replace("{count}", rows.length);
    return `<div class="ps-spec__wrap">${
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
  }

  function mount(el, data, PS) {
    const use = () => PS.track(data, "interact");
    const btn = el.querySelector(".ps-spec__more");
    const more = btn?.firstChild.textContent;
    btn?.addEventListener("click", () => {
      const open = btn.getAttribute("aria-expanded") !== "true";
      btn.setAttribute("aria-expanded", String(open));
      btn.firstChild.textContent = open ? data.s.less_label || "Show less" : more;
      el.querySelectorAll("[data-more]").forEach((node) => (node.hidden = !open));
      if (!open) {
        const box = el.getBoundingClientRect();
        if (box.top < 0 || box.bottom > innerHeight) PS.scrollTo(el, "nearest");
      }
      use();
    });
    el.querySelector(".ps-spec__download")?.addEventListener("click", use);
  }

  (window.PSQ = window.PSQ || []).push([
    "spec-table",
    {
      interact: false, // "Show all" and the download only, see mount()
      cls: ({ s }) =>
        rowsOf(s).length ? `ps-spec ps-spec--${s.density === "compact" ? "compact" : "comfortable"} ps-spec--g-${groupStyle(s)}${s.zebra ? " ps-spec--zebra" : ""}` : "",
      style: ({ s }, PS) => `${PS.style(s)}--ps-label-w: ${Number(s.label_width) || 40}%; `,
      attrs: ({ s }) => (rowsOf(s).length ? null : { style: null }),
      html,
      mount,
    },
  ]);
})();
