/* Results Timeline: 3 to 5 milestones ("Day 1 · Feel the difference" …),
   across on wide columns, top to bottom on narrow ones. Contract: docs/SECTION_CONTRACT.md */
(() => {
  const stepsOf = (s) =>
    Array.from({ length: 12 }, (_, i) => i + 1)
      .map((i) => ({ label: s[`label_${i}`] || "", title: s[`title_${i}`] || "", text: s[`text_${i}`] || "", mark: s[`marker_${i}`] || "", image: s[`image_${i}`], url: s[`link_${i}`] }))
      .filter((m) => m.label || m.title);
  const dirOf = (s) => (["vertical", "horizontal"].includes(s.orientation) ? s.orientation : "auto");
  // Across in a narrow column (product buy box, phone): a sideways scroll strip (classic look only, looks set their own).
  const stripOf = (s) => dirOf(s) === "horizontal" && (!s.look || s.look === "classic");
  // Auto: across when the column is wide enough for the milestones, else down.
  const wideAt = (s, n) => (dirOf(s) === "auto" || stripOf(s) ? Math.max(560, n * 150) : dirOf(s) === "horizontal" ? 480 : 0);
  // The width decides the direction. CSS can't (the limit depends on the number of steps), so this one line runs
  // while the page loads: without it the section would change shape after the first paint. Phones skip the measuring.
  const first = (s, at) =>
    at ? `<script>screen.width>=${at}&&(e=>e.clientWidth>=${at}&&e.classList.toggle("${stripOf(s) ? "is-scroll" : "is-row"}"))(document.currentScript.parentNode)</${"script"}>` : "";
  const IC = {
    check: "m6.5 12.4 3.6 3.6 7.4-7.6",
    star: "M12 4.5l2.3 4.7 5.2.8-3.8 3.6.9 5.1L12 16.3l-4.6 2.4.9-5.1-3.8-3.6 5.2-.8z",
    heart: "M12 19s-6.5-4-6.5-8.6A3.7 3.7 0 0 1 12 8.2a3.7 3.7 0 0 1 6.5 2.2C18.5 15 12 19 12 19Z",
    bolt: "M13 4 6 13h5l-1 7 7-9h-5z",
  };
  const buyButton = () =>
    [...document.querySelectorAll('form[action*="/cart/add"] [type="submit"], form[action*="/cart/add"] [name="add"]')].find((node) => !node.closest(".ps"));

  function html({ s }, PS) {
    const esc = PS.esc;
    const steps = stepsOf(s);
    if (!steps.length) return "";
    const tick =
      PS.iconImg(s.marker_icon) ||
      `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${IC[s.marker_icon] || IC.check}" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    const dot = (i) => (steps[i].mark ? esc(steps[i].mark) : s.marker === "check" ? tick : s.marker === "plain" ? "" : String(i + 1));

    // Without a link the button goes to the page's Add to cart button; mount() removes it where there is none.
    const action = !s.button_label
      ? ""
      : s.button_link
        ? `<a class="ps-tml__btn" href="${esc(s.button_link)}">${esc(s.button_label)}</a>`
        : `<button type="button" class="ps-tml__btn">${esc(s.button_label)}</button>`;
    return `<div class="ps-tml__wrap ps-surface${s.show_border ? " ps-surface--bordered" : ""}">
${
  s.eyebrow || s.heading || s.subheading
    ? `<div class="ps-tml__head">${s.eyebrow ? `<p class="ps-tml__eyebrow">${esc(s.eyebrow)}</p>` : ""}${
        s.heading ? `<h3 class="ps-tml__heading ps-heading">${esc(s.heading)}</h3>` : ""
      }${s.subheading ? `<p class="ps-tml__sub">${esc(s.subheading)}</p>` : ""}</div>`
    : ""
}
<ol class="ps-tml__list" style="--ps-n:${steps.length}">${steps
      .map(
        (m, i) => `<li class="ps-tml__step${i === steps.length - 1 ? " is-goal" : ""}" style="--ps-i:${i}">
<span class="ps-tml__dot" aria-hidden="true">${dot(i)}</span>
<span class="ps-tml__copy">${
          m.image ? `<img class="ps-tml__img" src="${esc(PS.sized(m.image, 800))}" alt="${esc(m.title || m.label)}" width="640" height="480" loading="lazy">` : ""
        }${m.label ? `<span class="ps-tml__label">${esc(m.label)}</span>` : ""}${
          m.title ? `<b class="ps-tml__title">${PS.linked(esc(m.title), m.url)}</b>` : ""
        }${m.text ? `<span class="ps-tml__text">${esc(m.text)}</span>` : ""}</span>
</li>`,
      )
      .join("")}</ol>
${s.note || action ? `<div class="ps-tml__foot">${s.note ? `<p class="ps-tml__note">${esc(s.note)}</p>` : ""}${action}</div>` : ""}
</div>${first(s, wideAt(s, steps.length))}`;
  }

  function mount(el, data, PS) {
    const { s } = data;
    const list = el.querySelector(".ps-tml__list");
    if (!list) return;
    let btn = el.querySelector(".ps-tml__btn");
    if (btn?.matches("button") && !PS.preview && !buyButton()) {
      (s.note ? btn : btn.parentNode).remove();
      btn = null;
    }

    // An observer also calls at the start.
    const at = wideAt(s, list.children.length);
    if (at) new ResizeObserver(() => el.classList.toggle(...(stripOf(s) ? ["is-scroll", el.clientWidth < at] : ["is-row", el.clientWidth >= at]))).observe(el);

    // The line fills in once the timeline is scrolled to; one already on screen stays as it is.
    if (PS.reducedMotion() || PS.preview) list.classList.add("is-in");
    else {
      let start = true;
      PS.onScreen(list, (yes) => {
        if (start && !yes) {
          list.classList.add("is-armed");
          PS.inView(list, () => list.classList.add("is-in"), { threshold: 0.35 });
        }
        start = false;
      });
    }

    btn?.addEventListener("click", () => {
      PS.track(data, "interact");
      const target = btn.matches("button") && buyButton();
      if (!target) return;
      PS.scrollTo(target);
      setTimeout(() => target.focus({ preventScroll: true }), 450);
    });
  }

  (window.PSQ = window.PSQ || []).push([
    "results-timeline",
    {
      interact: false, // the button only, see mount()
      cls: ({ s }) => (stepsOf(s).length ? `ps-tml ps-tml--${dirOf(s)}${stripOf(s) ? " is-row is-scroll" : ""}` : ""),
      attrs: ({ s }) => (stepsOf(s).length ? null : { style: null }),
      html,
      mount,
    },
  ]);
})();
