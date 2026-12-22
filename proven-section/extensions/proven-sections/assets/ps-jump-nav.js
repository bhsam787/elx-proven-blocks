/* Jump Menu: a row of chips ("Details · How to use · Reviews · FAQ") that
   jump to the parts of a long page. It sits where the block is placed, then
   sticks to the top once shoppers scroll past it, and steps aside after the
   last part. Optional round "back to top" button. */
(window.PSQ = window.PSQ || []).push([
  "jump-nav",
  function mount(el, data, PS) {
    const { s, ctx } = data;
    const instant = ctx.design || PS.preview;
    PS.tokens(el, s);
    const num = { 1: " ps-jump-n1", none: " ps-jump-n0" }[s.numbering] || "";
    el.className += ` ps-jump${num}`;
    const max = Math.max(2, Number(s.max_links) || 5);
    const navLabel = PS.esc(s.nav_label || "On this page");
    const topLabel = PS.esc(s.top_label || "Back to top");
    const UP = `<svg class="ps-icon" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${s.top_icon === "chevron" ? "m6 15 6-6 6 6" : "M12 19V5M5 12l7-7 7 7"}"/></svg>`;
    const visible = (node) =>
      node.getClientRects().length > 0 && (!node.checkVisibility || node.checkVisibility({ checkVisibilityCSS: true }));
    const after = (node) => !!(el.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING);
    const clean = (text) => String(text || "").replace(/\s+/g, " ").trim();
    const SKIP = "header, footer, nav, dialog, [aria-hidden='true'], .ps-portal, .ps-jump";

    /** The parts to jump to: from the settings, or the page's own headings. */
    function findTargets() {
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
      } else {
        const scope = document.querySelector("main, #MainContent, [role='main']") || document.body;
        const seen = new Set();
        for (const node of scope.querySelectorAll("h2, .ps-heading")) {
          const label = clean(node.textContent);
          if (label.length < 2 || label.length > 40 || seen.has(label.toLowerCase()) || node.closest(SKIP) || !after(node) || !visible(node)) continue;
          seen.add(label.toLowerCase());
          found.push({ label, node });
        }
      }
      return found.slice(0, max);
    }

    let targets = findTargets();
    if (!targets.length) {
      if (!instant) {
        // Headings of sections below (other ELX sections, recommendations) often
        // appear after this one mounts: look again a few times before giving up.
        const tries = (data.tries = (data.tries || 0) + 1);
        if (tries <= 4) setTimeout(() => mount(el, data, PS), [600, 1500, 3000, 6000][tries - 1]);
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
    const fade = (row) => row.classList.toggle("is-more", row.scrollLeft + row.clientWidth < row.scrollWidth - 4);
    const fades = (root) =>
      root.querySelectorAll(".ps-jump__chips").forEach((row) => {
        fade(row);
        if (!row.dataset.f) row.addEventListener("scroll", () => fade(row), { passive: true });
        row.dataset.f = 1;
      });
    window.addEventListener("resize", () => document.querySelectorAll(".ps-jump__chips").forEach(fade));

    if (PS.preview || !targets[0].node) {
      el.classList.add("ps-jump--inline");
      el.innerHTML = `<nav class="ps-jump__bar is-shown" aria-label="${navLabel}">${chips()}</nav>${s.back_to_top ? `<button type="button" class="ps-jump__top is-shown" aria-label="${topLabel}">${UP}</button>` : ""}`;
      fades(el);
      return;
    }

    let tracked = false;
    function go(index) {
      const target = targets[index]?.node;
      if (!tracked) PS.track(data, "interact");
      tracked = true;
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
    const layer = PS.portal(el, `ps-jump-layer ps-look--${s.look || "classic"}${num}`);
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
          if (!tracked) PS.track(data, "interact");
          tracked = true;
          window.scrollTo({ top: 0, behavior: PS.reducedMotion() ? "auto" : "smooth" });
        }
      }),
    );

    // The theme's sticky header, if any: the bar sits right under it.
    function offset() {
      const wide = window.matchMedia("(min-width: 750px)").matches;
      if (bottom && !wide) return 0;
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
    const barHeight = () => (window.matchMedia("(min-width: 750px)").matches ? s.sticky_desktop !== false : !bottom) ? bar.offsetHeight : 0;

    let frame = 0;
    function update() {
      frame = 0;
      const wide = window.matchMedia("(min-width: 750px)").matches;
      const off = offset();
      bar.style.setProperty("--ps-jump-top", `${off}px`);
      const h = bar.offsetHeight;
      const startEdge = inline ? el.getBoundingClientRect().bottom : el.getBoundingClientRect().top;
      const last = targets[targets.length - 1].node;
      const done = last.getBoundingClientRect().bottom < off + h + 40;
      const show = startEdge < off && !done && (wide ? s.sticky_desktop !== false : true);
      if (show && !bar.classList.contains("is-shown")) requestAnimationFrame(() => fades(bar));
      bar.classList.toggle("is-shown", show);
      bar.inert = !show;
      // Highlight the part being read.
      let active = -1;
      targets.forEach((t, i) => {
        if (t.node.getBoundingClientRect().top <= off + h + 32) active = i;
      });
      [el, layer].forEach((root) =>
        root.querySelectorAll("[data-i]").forEach((chip) => {
          const on = Number(chip.dataset.i) === active;
          chip.classList.toggle("is-active", on);
          if (on) chip.setAttribute("aria-current", "true");
          else chip.removeAttribute("aria-current");
          if (on && show && root === layer) {
            const row = chip.closest(".ps-jump__chips");
            const left = chip.offsetLeft - (row.clientWidth - chip.offsetWidth) / 2;
            if (Math.abs(row.scrollLeft - left) > 8) row.scrollTo({ left, behavior: "auto" });
          }
        }),
      );
      if (top) {
        const up = window.scrollY > window.innerHeight;
        top.classList.toggle("is-shown", up);
        top.tabIndex = up ? 0 : -1;
      }
    }
    const schedule = () => frame || (frame = requestAnimationFrame(update));
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    // Sections added later (reviews apps, lazy content) are picked up once.
    setTimeout(() => {
      if (s.mode !== "manual" && targets.length < max && !instant) {
        const more = findTargets();
        if (more.length > targets.length) {
          targets = more;
          if (inline) el.querySelector(".ps-jump__nav").innerHTML = chips();
          bar.innerHTML = chips();
          fades(el);
        }
      }
      schedule();
    }, 2500);
    schedule();
  },
]);
