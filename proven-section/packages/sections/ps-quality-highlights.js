/* Quality highlights: short product qualities as badges, or as one line under the title. */
(window.PSQ = window.PSQ || []).push([
  "quality-highlights",
  {
    cls: ({ s }) =>
      `ps-quality ps-quality--${s.layout} ps-quality--${s.badge_style} ps-quality--${s.line_color} ps-quality--${s.alignment} ps-quality--${s.look || "classic"}`,
    html({ s }, PS) {
      const items = [];
      for (let i = 1; i <= 12; i++) if (PS.has(s[`text_${i}`])) items.push([s[`icon_${i}`], s[`text_${i}`], s[`link_${i}`]]);
      const subtitle = s.layout === "subtitle";
      const line = subtitle && !PS.has(s.line) ? items.map(([, text, url]) => PS.linked(PS.esc(text), url)).join(` ${PS.esc(PS.or(s.separator, "·"))} `) : PS.esc(s.line);
      const badges = items.map(([icon, text, url]) => `<li class="ps-quality__badge">${PS.icon(icon)}<span>${PS.linked(PS.esc(text.trim()), url)}</span></li>`);
      return `${(subtitle || s.show_line) && PS.has(line) ? `<p class="ps-quality__line">${line}</p>` : ""}
        ${s.layout === "badges" && items.length ? `<ul class="ps-quality__list" aria-label="${PS.esc(s.list_label)}">${badges.join("")}</ul>` : ""}`;
    },
  },
]);
