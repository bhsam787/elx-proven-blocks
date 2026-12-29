/* Announcement bar: one or more short messages that rotate, sit side by side or scroll as a ticker. */
(() => {
  const arrow = (dir, label, d) =>
    `<button type="button" class="ps-bar__arrow ps-bar__arrow--${dir}" data-ps-bar-${dir} aria-label="${label}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg></button>`;

  function setup(root, data, PS) {
    const inline = window.matchMedia("(min-width: 990px)");
    const messages = [...root.querySelectorAll("[data-ps-bar-msg]")];
    if (root.classList.contains("ps-bar--ticker")) return ticker(root, messages);
    if (messages.length < 2) return;
    let index = 0;
    let timer = null;
    let paused = false;
    let onScreen = true;
    const seconds = Math.max(2, Number(root.dataset.interval || 4));
    const allShown = () => root.classList.contains("ps-bar--inline") && inline.matches;

    // Screen readers: announce a message only when the shopper asks for it (arrows), not every few seconds.
    const track = root.querySelector(".ps-bar__track");
    const show = (next, user) => {
      track?.setAttribute("aria-live", user ? "polite" : "off");
      index = (next + messages.length) % messages.length;
      messages.forEach((msg, i) => msg.classList.toggle("is-active", i === index));
    };
    const stop = () => {
      clearInterval(timer);
      timer = null;
    };
    const start = () => {
      stop();
      if (paused || !onScreen || allShown()) return;
      timer = setInterval(() => (root.isConnected ? show(index + 1) : stop()), seconds * 1000);
    };

    root.querySelector("[data-ps-bar-prev]")?.addEventListener("click", () => {
      show(index - 1, true);
      start();
    });
    root.querySelector("[data-ps-bar-next]")?.addEventListener("click", () => {
      show(index + 1, true);
      start();
    });
    const pause = () => {
      paused = true;
      stop();
    };
    const resume = () => {
      paused = false;
      start();
    };
    PS.onScreen(root, (yes) => {
      onScreen = yes;
      start();
    });
    root.addEventListener("mouseenter", pause);
    root.addEventListener("mouseleave", resume);
    root.addEventListener("focusin", pause);
    root.addEventListener("focusout", resume);
    // "Side by side" only while every message fits on one line; otherwise rotate them.
    const wantsInline = root.classList.contains("ps-bar--inline");
    let frame = 0;
    const fit = () => {
      if (!wantsInline || !track) return start();
      root.classList.replace("ps-bar--rotate", "ps-bar--inline");
      if (inline.matches && track.scrollWidth > track.clientWidth + 1) root.classList.replace("ps-bar--inline", "ps-bar--rotate");
      start();
    };
    if (window.ResizeObserver && wantsInline) new ResizeObserver(() => cancelAnimationFrame(frame) || (frame = requestAnimationFrame(fit))).observe(root);
    inline.addEventListener?.("change", fit);
    fit();
  }

  // "Scrolling ticker" look: every message in one endless row (mode and arrows don't apply).
  // Copies fill at least one bar width, then the whole set is doubled so a -50% scroll loops seamlessly.
  function ticker(root, messages) {
    const track = root.querySelector(".ps-bar__track");
    if (!track || !messages.length) return;
    const reps = Math.min(12, Math.max(1, Math.ceil((root.clientWidth || 1200) / (track.scrollWidth || 1))));
    for (let i = 1; i < reps * 2; i++) {
      messages.forEach((msg) => {
        const copy = msg.cloneNode(true);
        copy.setAttribute("aria-hidden", "true");
        copy.querySelectorAll("a").forEach((a) => (a.tabIndex = -1));
        track.append(copy);
      });
    }
    const seconds = Math.max(2, Number(root.dataset.interval || 4));
    root.style.setProperty("--ps-tk", `${Math.round(track.scrollWidth / 2 / (200 / seconds))}s`);
    root.classList.add("is-tk");
  }

  (window.PSQ = window.PSQ || []).push([
    "announcement-bar",
    {
      cls: ({ s }) => `ps-bar ps-bar--${s.mode} ps-bar--${s.text_size} ps-bar--${s.look || "classic"}`,
      style: ({ s }, PS) => `${PS.style(s)}padding-top: ${s.padding_top}px; padding-bottom: ${s.padding_bottom}px;`,
      attrs: ({ s }) => ({ "data-interval": s.interval }),
      html({ s, ctx }, PS) {
        const amount = PS.money(PS.or(s.amount, 50) * 100, ctx);
        // Merchants may type HTML in a message: printed as it is.
        const fill = (text) => String(text).split("{amount}").join(amount);
        const items = [];
        for (let i = 1; i <= 12; i++) {
          const text = s[`text_${i}`], phone = s[`mobile_${i}`], link = s[`link_${i}`], label = s[`link_label_${i}`], icon = s[`icon_${i}`];
          if (!PS.has(text)) continue;
          const copy = PS.has(phone)
            ? `<span class="ps-bar__d">${fill(text)}</span><span class="ps-bar__m">${fill(phone)}</span>`
            : `<span>${fill(text)}</span>`;
          const inner = (icon === "none" ? "" : PS.icon(icon)) + copy + (PS.has(link) && PS.has(label) ? `<span class="ps-bar__cta">${PS.esc(label)}</span>` : "");
          items.push(`<li class="ps-bar__msg${items.length ? "" : " is-active"}" data-ps-bar-msg>${PS.has(link) ? `<a href="${link}">${inner}</a>` : inner}</li>`);
        }
        return `<div class="ps-bar__inner">
          ${s.show_arrows ? arrow("prev", "Previous message", "m14.5 6-6 6 6 6") : ""}
          <ul class="ps-bar__track" role="list">${items.join("")}</ul>
          ${s.show_arrows ? arrow("next", "Next message", "m9.5 6 6 6-6 6") : ""}
        </div>`;
      },
      mount: setup,
    },
  ]);
})();
