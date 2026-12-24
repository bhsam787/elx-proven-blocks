/* Jump Menu: a row of chips ("Details · How to use · Reviews · FAQ") that
   jump to the parts of a long page. It sits where the block is placed, then
   sticks to the top once shoppers scroll past it, and steps aside after the
   last part. Optional round "back to top" button. */
(() => {
  const numbering = (s) => ({ 1: " ps-jump-n1", none: " ps-jump-n0" })[s.numbering] || "";
  const clean = (text) => String(text || "").replace(/\s+/g, " ").trim();
  const isWide = () => window.matchMedia("(min-width: 750px)").matches;
  const SKIP = "header, footer, nav, dialog, [aria-hidden='true'], .ps-portal, .ps-jump";

  /** The parts to jump to: from the settings, or the page's own headings. */
  function findTargets(el, s) {
    const max = Math.max(2, Number(s.max_links) || 5);
    const found = [];
    const lines = String(s.links || "").split("\n").map(clean).filter(Boolean);
    if (s.mode === "manual" && lines.length) {
      const pool = [...document.querySelectorAll("h1, h2, h3, h4, summary, [role='tab'], .accordion__title")].filter((n) => !n.closest(SKIP));
      for (const line of lines) {
        const [label, find = label] = line.split("|").map(clean);
        let node = null;
        if (/^[#.[]/.test(find)) {
          try {
            node = document.querySelector(find);
          } catch {}
        } else node = pool.find((n) => clean(n.textContent).toLowerCase().includes(find.toLowerCase()));
        if (node) found.push({ label, node });
      }
      return found.slice(0, max);
    }
    const visible = (node) => node.getClientRects().length > 0 && (!node.checkVisibility || node.checkVisibility({ checkVisibilityCSS: true }));
    const after = (node) => !!(el.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING);
    const scope = document.querySelector("main, #MainContent, [role='main']") || document.body;
    const seen = new Set();
    for (const node of scope.querySelectorAll("h2, .ps-heading")) {
      if (found.length === max) break;
      const label = clean(node.textContent);
      if (label.length < 2 || label.length > 40 || seen.has(label.toLowerCase()) || node.closest(SKIP) || !after(node) || !visible(node)) continue;
      seen.add(label.toLowerCase());
      found.push({ label, node });
    }
    return found;
  }

  function start(el, data, PS, tries = 0) {
    const { s, ctx } = data;
    const instant = ctx.design || PS.preview;
    const navLabel = PS.esc(s.nav_label || "On this page");
    const topLabel = PS.esc(s.top_label || "Back to top");
    const UP = `<svg class="ps-icon" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${s.top_icon === "chevron" ? "m6 15 6-6 6 6" : "M12 19V5M5 12l7-7 7 7"}"/></svg>`;

    let targets = findTargets(el, s);
    if (!targets.length) {
      if (!instant) {
        // Headings of sections below (other ELX sections, recommendations) often
        // appear after this one mounts: look again a few times before giving up.
        const wait = [600, 1500, 3000, 6000][tries];
        if (wait) setTimeout(() => el.isConnected && start(el, data, PS, tries + 1), wait);
        else el.replaceChildren();
        return;
      }
      // Previews and the theme editor: sample chips so the look is clear.
      targets = String(s.sample || "Details, How to use, Reviews, FAQ")
        .split(",")
        .map((label) => ({ label: clean(label), node: null }));
    }
    const chips = () =>
      `<ul class="ps-jump__chips">${targets
        .map((t, i) => `<li><button type="button" class="ps-jump__chip${PS.preview && i === 0 ? " is-active" : ""}" data-i="${i}">${PS.esc(t.label)}</button></li>`)
        .join("")}</ul>`;

    // A soft fade on the edge of a row that scrolls sideways (more chips there).
    const fade = (rows) =>
      rows
        .map((row) => row.scrollLeft + row.clientWidth < row.scrollWidth - 4)
        .forEach((more, i) => rows[i].classList.toggle("is-more", more));
    const rowsOf = (root) => [...root.querySelectorAll(".ps-jump__chips")];
    const fades = (root) => {
      const rows = rowsOf(root);
      fade(rows);
      for (const row of rows) {
        if (!row.dataset.f) row.addEventListener("scroll", () => fade([row]), { passive: true });
        row.dataset.f = 1;
      }
    };

    if (PS.preview || !targets[0].node) {
      el.classList.add("ps-jump--inline");
      el.innerHTML = `<nav class="ps-jump__bar is-shown" aria-label="${navLabel}">${chips()}</nav>${s.back_to_top ? `<button type="button" class="ps-jump__top is-shown" aria-label="${topLabel}">${UP}</button>` : ""}`;
      fades(el);
      window.addEventListener("resize", () => fade(rowsOf(el)), { passive: true });
      return;
    }

    let tracked = false;
    const interact = () => {
      if (!tracked) PS.track(data, "interact");
      tracked = true;
    };
    function go(index) {
      const target = targets[index]?.node;
      interact();
      if (!target) return;
      const details = target.closest("details");
      if (details && !details.open) details.open = true;
      const y = target.getBoundingClientRect().top + window.scrollY - offset() - barHeight() - 12;
      window.scrollTo({ top: Math.max(0, y), behavior: PS.reducedMotion() ? "auto" : "smooth" });
      if (!target.matches("a, button, summary, [tabindex]")) target.setAttribute("tabindex", "-1");
      target.focus({ preventScroll: true });
    }

    // In place (as in the winning test) and the sticky copy.
    const inline = s.inline !== false;
    if (inline) el.innerHTML = `<nav class="ps-jump__nav" aria-label="${navLabel}">${chips()}</nav>`;
    const layer = PS.portal(el, `ps-jump-layer ps-look--${s.look || "classic"}${numbering(s)}`);
    const bottom = s.mobile_position === "bottom";
    layer.innerHTML = `<nav class="ps-jump__bar${bottom ? " ps-jump__bar--bottom" : ""}" aria-label="${navLabel}" inert>${chips()}</nav>${
      s.back_to_top ? `<button type="button" class="ps-jump__top${bottom ? " ps-jump__top--raised" : ""}" aria-label="${topLabel}" tabindex="-1">${UP}</button>` : ""
    }`;
    const bar = layer.querySelector(".ps-jump__bar");
    fades(el);
    const top = layer.querySelector(".ps-jump__top");
    [el, layer].forEach((root) =>
      root.addEventListener("click", (event) => {
        const chip = event.target.closest("[data-i]");
        if (chip) go(Number(chip.dataset.i));
        else if (event.target.closest(".ps-jump__top")) {
          interact();
          window.scrollTo({ top: 0, behavior: PS.reducedMotion() ? "auto" : "smooth" });
        }
      }),
    );

    // The theme's sticky header, if any: the bar sits right under it.
    function offset() {
      if (bottom && !isWide()) return 0;
      for (const node of document.elementsFromPoint(window.innerWidth / 2, 2)) {
        if (layer.contains(node)) continue;
        for (let n = node; n && n !== document.body; n = n.parentElement) {
          const position = getComputedStyle(n).position;
          if (position === "fixed" || position === "sticky") {
            const edge = n.getBoundingClientRect().bottom;
            return edge > 0 && edge < window.innerHeight / 3 ? edge : 0;
          }
        }
      }
      return 0;
    }
    // The sticky bar shows once the shopper scrolls down, so leave room for it.
    const barHeight = () => ((isWide() ? s.sticky_desktop !== false : !bottom) ? bar.offsetHeight : 0);

    let frame = 0;
    let drawn = "";
    function update() {
      frame = 0;
      // Read everything first, then write: this runs on every scrolled frame.
      const off = offset();
      const h = bar.offsetHeight;
      const place = el.getBoundingClientRect();
      const last = targets[targets.length - 1].node.getBoundingClientRect();
      const show = (inline ? place.bottom : place.top) < off && last.bottom >= off + h + 40 && (!isWide() || s.sticky_desktop !== false);
      let active = -1; // the part being read
      targets.forEach((t, i) => {
        if (t.node.getBoundingClientRect().top <= off + h + 32) active = i;
      });
      const up = window.scrollY > window.innerHeight;

      bar.style.setProperty("--ps-jump-top", `${off}px`);
      if (show && !bar.classList.contains("is-shown")) requestAnimationFrame(() => fades(bar));
      bar.classList.toggle("is-shown", show);
      bar.inert = !show;
      if (top) {
        top.classList.toggle("is-shown", up);
        top.tabIndex = up ? 0 : -1;
      }
      // The chips only change with the active part (a row the shopper scrolled stays put).
      const now = `${active} ${show}`;
      if (now === drawn) return;
      drawn = now;
      for (const chip of [el, layer].flatMap((root) => [...root.querySelectorAll("[data-i]")])) {
        const on = Number(chip.dataset.i) === active;
        chip.classList.toggle("is-active", on);
        if (on) chip.setAttribute("aria-current", "true");
        else chip.removeAttribute("aria-current");
      }
      const chip = show && layer.querySelector(".ps-jump__chip.is-active");
      if (chip) {
        const row = chip.closest(".ps-jump__chips");
        const left = chip.offsetLeft - (row.clientWidth - chip.offsetWidth) / 2;
        if (Math.abs(row.scrollLeft - left) > 8) row.scrollTo({ left, behavior: "auto" });
      }
    }
    const schedule = () => frame || (frame = requestAnimationFrame(update));
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", () => {
      fade([el, layer].flatMap(rowsOf));
      schedule();
    }, { passive: true });
    // Sections added later (reviews apps, lazy content) are picked up once.
    setTimeout(() => {
      if (s.mode !== "manual" && !instant) {
        const more = findTargets(el, s);
        if (more.length > targets.length) {
          targets = more;
          if (inline) el.querySelector(".ps-jump__nav").innerHTML = chips();
          bar.innerHTML = chips();
          drawn = "";
          fades(el);
          fades(bar);
        }
      }
      schedule();
    }, 2500);
    schedule();
  }

  (window.PSQ = window.PSQ || []).push([
    "jump-nav",
    {
      interact: false, // the chips and back to top only, see start()
      cls: ({ s }) => `ps-jump${numbering(s)}`,
      // The chips name parts of this page, so only the browser knows them: until then, room for one row.
      html: ({ s }) =>
        s.inline === false
          ? ""
          : '<nav class="ps-jump__nav" style="visibility:hidden" aria-hidden="true"><ul class="ps-jump__chips"><li><span class="ps-jump__chip">&nbsp;</span></li></ul></nav>',
      mount: start,
    },
  ]);
})();
