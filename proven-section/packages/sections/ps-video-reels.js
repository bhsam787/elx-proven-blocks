/* Shoppable Video Reels: videos load only on hover or in the <dialog> player (product, Add to cart). */
(() => {
  const k = (c) => ` class="ps-reel__${c.replace(/~/g, "ps-reel__")}"`;
  const ico = (d, f) => `<svg viewBox="0 0 24 24" aria-hidden="true"${f ? k("fill") : ""}><path d="${d}"/></svg>`;
  const L = ico("M14.5 6 8.5 12l6 6");
  const R = ico("m9.5 6 6 6-6 6");
  const SPK = "M4 9.5h3.5L12 5.5v13l-4.5-4H4z";
  const btn = (cls, lbl, html, more = "") => `<button type="button"${k(cls)}${more} aria-label="${lbl}">${html}</button>`;
  const isRow = (s) => s.layout !== "grid";
  const cols = (s) => Math.min(6, Math.max(2, Number(s.columns) || 4));
  const reelsOf = (s) => {
    const reels = [];
    for (let i = 1; i <= 12; i++) {
      const video = String(s[`video_${i}`] || "").trim();
      const poster = s[`poster_${i}`] || "";
      if (video || poster) reels.push({ video, poster, cap: s[`caption_${i}`] || "", handle: String(s[`product_${i}`] || "").trim(), u: s[`link_${i}`], ul: s[`link_label_${i}`] });
    }
    return reels;
  };

  function html({ s, ctx }, PS) {
    const esc = PS.esc;
    const reels = reelsOf(s);
    if (!reels.length) return ctx.design || PS.preview ? `<p${k("empty")}>Add videos in the ${PS.preview ? "Content tab" : "ELX: Sections, Cart & Bundles app"}.</p>` : "";
    const row = isRow(s);
    const cap = s.caption_position || "overlay";
    return `<div${k("wrap ps-surface")}>${
      s.heading || s.subheading || row
        ? `<div${k("head")}><div${k("titles")}>${s.heading ? `<h3${k("heading ps-heading")}>${esc(s.heading)}</h3>` : ""}${
            s.subheading ? `<p${k("sub")}>${esc(s.subheading)}</p>` : ""
          }</div>${row && reels.length > 1 ? `<div${k("nav")}>${btn("arrow", "Previous", L, ' data-dir="-1" disabled')}${btn("arrow", "Next", R, ' data-dir="1"')}</div>` : ""}</div>`
        : ""
    }<ul${k("list")} role="list"${s.layout === "grid" ? ` style="--ps-reel-cols:${PS.fitCols(reels.length, cols(s))};--ps-reel-w:${Math.min(1, reels.length / cols(s)) * 100}%"` : ""}>${reels
      .map(
        (r, i) =>
          `<li${k("item")}><button type="button"${k("card")} data-i="${i}" aria-haspopup="dialog" aria-label="${esc(`${r.cap || s.heading || "Video"} (${i + 1}/${reels.length})`)}"><span${k("media")}>${
            r.poster ? `<img${k("poster")} src="${esc(PS.sized(r.poster, 900))}" alt="" width="540" height="960" loading="lazy">` : `<span${k("poster ~poster--blank")}></span>`
          }${s.show_play !== false ? `<span${k("play")}>${ico("M8 5.5v13l10.5-6.5z", 1)}</span>` : ""}${cap === "overlay" && r.cap ? `<span${k("caption")}>${esc(r.cap)}</span>` : ""}</span>${
            cap === "below" && r.cap ? `<span${k("caption ~caption--below")}>${esc(r.cap)}</span>` : ""
          }${s.show_product !== false && r.handle ? `<span${k("prod")} data-p="${i}"></span>` : ""}</button></li>`,
      )
      .join("")}</ul><dialog${k("box")} aria-label="${esc(s.heading || "Video")}"><div${k("stage")}><div${k("screen")}></div><div${k("bar")}><span${k("count")} aria-live="polite"></span>${btn("btn ~sound", "", "")}${btn("btn ~close", "Close", ico("M6.5 6.5l11 11M17.5 6.5l-11 11"))}</div><div${k("panel")}></div></div>${
      reels.length > 1 ? btn("btn ~step ~step--prev", "Previous video", L, ' data-dir="-1"') + btn("btn ~step ~step--next", "Next video", R, ' data-dir="1"') : ""
    }</dialog></div>`;
  }

  function mount(el, data, PS) {
    const { s, ctx } = data;
    const esc = PS.esc;
    const reels = reelsOf(s);
    if (!reels.length) return;
    const q = (c, r = el) => r.querySelector(`.ps-reel__${c}`);
    const still = PS.reducedMotion();
    const route = ctx.routes?.products || "/products";
    const ADD = s.add_label || "Add to cart";
    const SO = s.sold_out_label || "Sold out";

    const cache = {};
    const sample = (PS.preview && PS_PREVIEW_DATA.recommendations) || [];
    const hasProduct = (r) => !!r.handle || (!r.u && sample.length > 0);
    const fromSample = (i) => {
      const p = sample[i % sample.length];
      return p ? { title: p.title, url: p.url, price: p.price, featured_image: p.image, variants: [{ id: p.variant_id, price: p.price, available: true }] } : null;
    };
    // The reel's own product (previews know picked ones too); previews fill the rest with samples.
    const product = (r, i) => {
      if (!r.handle) return Promise.resolve(fromSample(i));
      return (cache[r.handle] ||= fetch(`${route}/${encodeURIComponent(r.handle)}.js`)
        .then((x) => (x.ok ? x.json() : null))
        .catch(() => null)
        .then((p) => p || fromSample(i)));
    };
    const info = (p, w, link) => {
      let u = String(p.featured_image || "").replace(/^\/\//, "https://");
      if (/cdn\.shopify|\/s\/files\//.test(u)) u += `${u.includes("?") ? "&" : "?"}width=${w * 3}`;
      const t = esc(p.title);
      return `${u ? `<img${k("thumb")} src="${esc(u)}" alt="" width="${w}" height="${w}" loading="lazy">` : ""}<span${k("pinfo")}>${
        link ? `<a${k("ptitle")} href="${esc(link)}">${t}</a>` : `<span${k("ptitle")}>${t}</span>`
      }<span${k("price")}>${PS.money(p.price, ctx)}</span></span>`;
    };

    const list = q("list");

    // Preview: sample products on videos without one.
    if (sample.length && s.show_product !== false)
      reels.forEach((r, i) => r.handle || r.u || list.children[i].firstElementChild.insertAdjacentHTML("beforeend", `<span${k("prod")} data-p="${i}"></span>`));
    const prods = () => el.querySelectorAll(".ps-reel__prod").forEach((n) => product(reels[n.dataset.p], n.dataset.p).then((p) => (p ? (n.innerHTML = info(p, 40)) : n.remove())));
    PS.inView(el, prods, { once: true, rootMargin: "200px" });

    const arrows = el.querySelectorAll(".ps-reel__arrow");
    if (arrows.length) {
      const sync = () => {
        const max = list.scrollWidth - list.clientWidth - 2;
        arrows[0].disabled = list.scrollLeft <= 2;
        arrows[1].disabled = list.scrollLeft >= max;
        el.classList.toggle("is-static", max <= 0);
      };
      arrows.forEach((b) => (b.onclick = () => list.scrollBy({ left: b.dataset.dir * list.clientWidth * 0.9, behavior: still ? "auto" : "smooth" })));
      list.addEventListener("scroll", () => requestAnimationFrame(sync), { passive: true });
      new ResizeObserver(sync).observe(list);
    }

    if (s.hover_preview !== false && !still && matchMedia("(hover:hover) and (pointer:fine)").matches) {
      list.addEventListener("pointerover", (e) => {
        const c = e.target.closest(".ps-reel__card");
        const r = c && reels[c.dataset.i];
        if (!r?.video || c.querySelector("video")) return;
        const v = Object.assign(document.createElement("video"), { muted: true, loop: true, playsInline: true, src: r.video });
        c.firstElementChild.appendChild(v);
        v.play().catch(() => {});
        c.addEventListener("pointerleave", () => v.remove(), { once: true });
      });
    }

    const box = q("box");
    const screen = q("screen", box);
    const panel = q("panel", box);
    const sound = q("sound", box);
    let muted = !s.start_sound;
    let at = 0;
    let opener;
    const drawSound = () => {
      const v = screen.querySelector("video");
      sound.hidden = !v;
      sound.innerHTML = ico(SPK + (muted ? "M16 9.5l5 5M21 9.5l-5 5" : "M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"));
      sound.setAttribute("aria-label", muted ? "Turn sound on" : "Turn sound off");
      if (v) v.muted = muted;
    };

    const pcap = (r) => (r.cap ? `<p${k("pcap")}>${esc(r.cap)}</p>` : "");
    const shop = (p, r) => {
      const vs = p.variants || [];
      const first = vs.find((v) => v.available) || vs[0] || {};
      const sel = vs.length > 1
        ? `<select${k("select")} aria-label="Option">${vs
            .map((v) => `<option value="${v.id}"${v === first ? " selected" : ""}${v.available ? "" : " disabled"}>${esc(v.title)}${v.available ? "" : ` (${esc(SO.toLowerCase())})`}</option>`)
            .join("")}</select>`
        : "";
      panel.innerHTML = `${pcap(r)}<div${k("product")}>${info({ ...p, price: first.price ?? p.price }, 56, p.url || `${route}/${r.handle}`)}<div${k("actions")}>${sel}<button type="button"${k("buy")}${first.available ? "" : " disabled"}>${esc(first.available ? ADD : SO)}</button></div><p class="ps-visually-hidden" aria-live="polite"></p></div>`;
      const select = panel.querySelector("select");
      const b = q("buy", panel);
      const price = q("price", panel);
      select?.addEventListener("change", () => (price.textContent = PS.money(vs.find((x) => x.id == select.value).price, ctx)));
      b.onclick = () => {
        // Not "disabled": the arrow keys need the focus to stay in the player.
        if (b.getAttribute("aria-busy")) return;
        b.setAttribute("aria-busy", "true");
        const free = () => b.removeAttribute("aria-busy");
        PS.addToCart({ id: Number(select ? select.value : first.id), quantity: 1 }).then(
          () => {
            b.textContent = panel.querySelector("[aria-live]").textContent = s.added_label || "Added to cart";
            PS.track(data, "add_to_cart");
            setTimeout(() => (free(), (b.textContent = ADD)), 2200);
          },
          free,
        );
      };
    };

    const show = (i) => {
      at = (i + reels.length) % reels.length;
      const r = reels[at];
      screen.innerHTML = r.video
        ? `<video${k("video")} src="${esc(r.video)}"${r.poster ? ` poster="${esc(PS.sized(r.poster, 1080))}"` : ""} playsinline loop${still ? " controls" : ""}></video>`
        : `<img${k("video")} src="${esc(PS.sized(r.poster, 1080))}" alt="${esc(r.cap)}" width="540" height="960">`;
      const v = screen.querySelector("video");
      drawSound();
      if (v) {
        if (!still) v.play().catch(() => {});
        v.onclick = () => (v.paused ? v.play().catch(() => {}) : v.pause());
      }
      q("count", box).innerHTML = PS.fill(s.count_label || "{n} / {total}", { n: at + 1, total: reels.length });
      panel.innerHTML = pcap(r) + (r.u && !r.handle ? `<a${k("buy")} href="${esc(r.u)}">${esc(r.ul || "Shop now")}</a>` : "");
      if (hasProduct(r)) product(r, at).then((p) => p && reels[at] === r && shop(p, r));
    };
    box.addEventListener("close", () => {
      screen.innerHTML = "";
      opener?.focus();
    });

    list.addEventListener("click", (e) => {
      const c = e.target.closest(".ps-reel__card");
      if (!c) return;
      PS.track(data, "interact");
      opener = c;
      show(Number(c.dataset.i));
      box.showModal();
      q("close", box).focus();
    });
    box.addEventListener("click", (e) => {
      const t = e.target;
      const step = t.closest(".ps-reel__step");
      if (t === box || t.closest(".ps-reel__close")) box.close();
      else if (t.closest(".ps-reel__sound")) (muted = !muted), drawSound();
      else if (step) show(at + Number(step.dataset.dir));
    });
    box.addEventListener("keydown", (e) => {
      if (e.target.tagName === "SELECT") return;
      if (e.key === "ArrowRight") show(at + 1);
      if (e.key === "ArrowLeft") show(at - 1);
    });
  }

  (window.PSQ = window.PSQ || []).push(["video-reels", {
    interact: false, // opening a video, see mount()
    // "is-static" (everything fits, no arrows): a first guess for a wide page, mount() measures.
    cls: ({ s }) => {
      const n = reelsOf(s).length;
      return `ps-reel ps-reel--${isRow(s) ? "row" : "grid"} ps-reel--${s.shape === "portrait" ? "portrait" : "vertical"}${isRow(s) && n > 1 && n <= cols(s) ? " is-static" : ""}`;
    },
    style: ({ s }, PS) => `${PS.style(s)}--ps-reel-cols: ${cols(s)};`,
    html,
    mount,
  }]);
})();
