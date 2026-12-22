/* Blog Posts Grid: the latest posts from the store's own Atom feed
   (/blogs/<handle>.atom, same origin), or hand-picked posts. Feed HTML is
   parsed in an inert DOMParser document and only text and the first image URL
   are used (never injected). Hides itself when the blog doesn't exist.
   Contract: docs/SECTION_CONTRACT.md */
(window.PSQ = window.PSQ || []).push([
  "blog-posts",
  (el, data, PS) => {
    const { s, ctx } = data;
    const esc = PS.esc;
    const k = (c) => ` class="ps-blog__${c.replace(/~/g, "ps-blog__")}"`;
    const handle = String(s.blog_handle || "news").trim().replace(/^\/?(blogs\/)?|\/$/g, "") || "news";
    const root = (ctx.routes?.root || "/").replace(/\/?$/, "/");
    const count = Math.min(12, Math.max(2, Number(s.count) || 3));
    const max = Number(s.excerpt_length) || 120;
    const layout = ["row", "featured"].includes(s.layout) ? s.layout : "grid";
    PS.tokens(el, s);
    el.classList.add("ps-blog", `ps-blog--${layout}`, `ps-blog--${s.ratio || "landscape"}`, `ps-blog--${s.card_style === "card" ? "card" : "plain"}`, `ps-num--${s.numbering || "01"}`);
    if (s.meta_separator) el.style.setProperty("--ps-blog-sep", JSON.stringify(s.meta_separator));
    el.style.setProperty("--ps-blog-cols", Math.min(4, Math.max(2, Number(s.columns) || 3)));

    const clip = (t) => {
      t = String(t || "").replace(/\s+/g, " ").trim();
      return t.length > max ? `${t.slice(0, max).replace(/\s+\S*$/, "")}…` : t;
    };
    const sized = (u) => {
      u = String(u || "").replace(/^\/\//, "https://");
      return /cdn\.shopify|\/s\/files\//.test(u) && !/[?&]width=/.test(u) ? `${u}${u.includes("?") ? "&" : "?"}width=900` : u;
    };
    const date = (d) => {
      const t = d && new Date(d);
      if (!t || isNaN(t)) return "";
      try {
        return new Intl.DateTimeFormat(ctx.locale || document.documentElement.lang || undefined, { dateStyle: "medium" }).format(t);
      } catch {
        return t.toDateString();
      }
    };
    const mins = (words) => (words ? Math.max(1, Math.round(words / 220)) : 0);

    // Admin preview: sample posts (there is no store blog).
    const SAMPLE = [
      ["How to care for merino", "blog-1", "Wash cool, dry flat and let wool rest between wears. A few simple habits keep merino soft and in shape for years.", 4],
      ["Layering for cold mornings", "blog-2", "A thin base, a warm middle and a light shell: how to stay comfortable from a frosty start to a mild afternoon.", 5],
      ["From farm to fabric", "blog-3", "Follow the wool from open pasture to spinning, knitting and finishing, and meet the people who make each step happen.", 7],
      ["Packing light for a weekend away", "scene-2", "Three tops, one pair of joggers and a hoodie that works for all of it. Our list for travelling with a small bag.", 3],
    ];
    const samples = () =>
      Array.from({ length: count }, (_, i) => {
        const [title, img, text, m] = SAMPLE[i % SAMPLE.length];
        return { title, url: "#", img: `samples/demo/${img}.jpg`, text, date: date(Date.now() - (i * 9 + 3) * 864e5), author: "Northwind team", mins: m };
      });

    const manual = () => {
      const out = [];
      for (let i = 1; i <= 12; i++) {
        const title = String(s[`post_title_${i}`] || "").trim();
        if (title) out.push({ title, url: s[`post_url_${i}`] || "", img: s[`post_image_${i}`] || "", text: s[`post_excerpt_${i}`] || "" });
      }
      return out.slice(0, count);
    };

    // The blog's Atom feed: text only, nothing from it is inserted as HTML.
    const feed = () =>
      fetch(`${root}blogs/${encodeURIComponent(handle)}.atom`, { headers: { Accept: "application/atom+xml" } })
        .then((r) => (r.ok ? r.text() : ""))
        .then((xml) => {
          const doc = new DOMParser().parseFromString(xml, "application/xml");
          if (doc.querySelector("parsererror")) return [];
          return [...doc.getElementsByTagName("entry")].slice(0, count).map((e) => {
            const txt = (tag) => e.getElementsByTagName(tag)[0]?.textContent || "";
            const links = [...e.getElementsByTagName("link")];
            const link = links.find((l) => (l.getAttribute("rel") || "alternate") === "alternate") || links[0];
            const html = new DOMParser().parseFromString(txt("content") || txt("summary"), "text/html");
            const summary = txt("summary") ? new DOMParser().parseFromString(txt("summary"), "text/html").body.textContent : "";
            const body = html.body.textContent || "";
            const thumb = e.getElementsByTagName("media:thumbnail")[0] || e.getElementsByTagName("media:content")[0];
            const href = link?.getAttribute("href") || "";
            return {
              title: txt("title").trim(),
              url: /^(https?:)?\/\//.test(href) || href.startsWith("/") ? href : "",
              img: [thumb?.getAttribute("url"), html.querySelector("img[src]")?.getAttribute("src")].find((u) => /^(https?:)?\/\/|^\/[^/]/.test(u || "")) || "",
              text: summary || body,
              date: date(txt("published") || txt("updated")),
              author: e.getElementsByTagName("author")[0]?.getElementsByTagName("name")[0]?.textContent || "",
              mins: mins(body.split(/\s+/).filter(Boolean).length),
            };
          });
        })
        .catch(() => []);

    const row = layout === "row";
    let anyImg = false;
    const chev = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
    const ARROW = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>`;
    const card = (p, i) => {
      const meta = [s.show_date !== false && p.date, s.show_author && p.author, s.show_read_time !== false && p.mins && (s.read_time_label || "{minutes} min read").replace("{minutes}", p.mins)].filter(Boolean);
      const url = esc(p.url || "#");
      // A post without a photo gets a blank frame when others have one (rows line up).
      const img = anyImg
        ? `<a${k("media")} href="${url}" tabindex="-1" aria-hidden="true">${p.img ? `<img${k("img")} src="${esc(sized(p.img))}" alt="" width="900" height="600" loading="lazy">` : ""}</a>`
        : "";
      return `<li${k("item")}><article${k(`card${i === 0 ? " ~card--first" : ""}`)}>${img}<div${k("body")}>${
        meta.length ? `<p${k("meta")}>${meta.map((m) => `<span>${esc(m)}</span>`).join("")}</p>` : ""
      }<h4${k("title")}><a${k("link")} href="${url}">${esc(p.title)}</a></h4>${
        s.show_excerpt !== false && p.text ? `<p${k("excerpt")}>${esc(clip(p.text))}</p>` : ""
      }${s.read_more ? `<span${k("more")} aria-hidden="true">${esc(s.read_more)}${ARROW}</span>` : ""}</div></article></li>`;
    };

    const draw = (posts) => {
      posts = posts.filter((p) => p.title);
      anyImg = s.show_image !== false && posts.some((p) => p.img);
      if (!posts.length) {
        el.innerHTML = ctx.design ? `<p${k("empty")}>No posts found in the blog “${esc(handle)}”. Check the blog handle in the ELX - Proven Section app.</p>` : "";
        return;
      }
      el.style.setProperty("--ps-blog-rest", Math.max(1, posts.length - 1));
      const btnUrl = s.button_link || `${root}blogs/${handle}`;
      el.innerHTML = `<div${k("wrap ps-surface")}>${
        s.heading || s.subheading || s.button_label || row
          ? `<div${k("head")}><div${k("titles")}>${s.heading ? `<h3${k("heading ps-heading")}>${esc(s.heading)}</h3>` : ""}${
              s.subheading ? `<p${k("sub")}>${esc(s.subheading)}</p>` : ""
            }</div><div${k("actions")}>${s.button_label ? `<a${k("button")} href="${esc(btnUrl)}">${esc(s.button_label)}${ARROW}</a>` : ""}${
              row ? `<button type="button"${k("arrow")} data-dir="-1" aria-label="Previous posts">${chev("M14.5 6 8.5 12l6 6")}</button><button type="button"${k("arrow")} data-dir="1" aria-label="Next posts">${chev("m9.5 6 6 6-6 6")}</button>` : ""
            }</div></div>`
          : ""
      }<ul${k("list")} role="list">${posts.map(card).join("")}</ul></div>`;
      el.addEventListener("click", (e) => e.target.closest("a") && PS.track(data, "interact"));
      const list = el.querySelector(".ps-blog__list");
      const arrows = el.querySelectorAll(".ps-blog__arrow");
      if (!arrows.length) return;
      const sync = () => {
        const end = list.scrollWidth - list.clientWidth - 2;
        arrows[0].disabled = list.scrollLeft <= 2;
        arrows[1].disabled = list.scrollLeft >= end;
        el.classList.toggle("is-static", end <= 0);
      };
      arrows.forEach((b) => (b.onclick = () => list.scrollBy({ left: b.dataset.dir * list.clientWidth * 0.9, behavior: PS.reducedMotion() ? "auto" : "smooth" })));
      list.addEventListener("scroll", () => requestAnimationFrame(sync), { passive: true });
      new ResizeObserver(sync).observe(list);
    };

    if (PS.preview && s.source !== "manual") return draw(samples());
    if (s.source === "manual") return draw(manual());
    // Placeholder height while the feed loads, then the posts (or nothing).
    el.innerHTML = `<div${k("loading")} aria-hidden="true"></div>`;
    PS.inView(el, () => feed().then(draw), { once: true, rootMargin: "400px" });
  },
]);
