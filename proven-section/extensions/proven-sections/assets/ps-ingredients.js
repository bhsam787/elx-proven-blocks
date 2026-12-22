/* Ingredients & Materials: cards (grid, list or swipe row) whose details open
   in a pop-up <dialog>, expand in place, flip, or always show. Optional
   "free from" chips, an expandable full list and a facts table styled like a
   nutrition label. Contract: docs/SECTION_CONTRACT.md */
(window.PSQ = window.PSQ || []).push([
  "ingredients",
  (el, data, PS) => {
    const { s, ctx } = data;
    const esc = PS.esc;
    const k = (c) => ` class="ps-ing__${c.replace(/~/g, "ps-ing__")}"`;
    const P = {
      leaf: "M5 19c0-8 5-13 14-14 0 9-5 14-13 14M5 19c3-4 6-6.5 9-8",
      feather: "M20 4C13 4 8 8 6.5 15.5L5 20M7 15.5h6.5M9 11.5h7.5M20 4c0 6-3 11.5-9 12",
      drop: "M12 3.5c3 3.8 6 7 6 10.5a6 6 0 0 1-12 0c0-3.5 3-6.7 6-10.5z",
      sun: "M12 8a4 4 0 1 0 0 8 4 4 0 1 0 0-8M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4",
      snow: "M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9M9.5 4.5 12 6l2.5-1.5M9.5 19.5 12 18l2.5 1.5",
      flame: "M12 21a6 6 0 0 0 6-6c0-4-3-6-4-10-2 2-3 4-3 6-1-1-1.5-2-1.5-3C7.5 10 6 12.5 6 15a6 6 0 0 0 6 6z",
      recycle: "M20 12a8 8 0 0 1-13.7 5.6M4 12a8 8 0 0 1 13.7-5.6M18 3v4h-4M6 21v-4h4",
      shield: "M12 3l7.5 3v5.5c0 4.5-3.2 8-7.5 9.5-4.3-1.5-7.5-5-7.5-9.5V6zM8.5 12l2.5 2.5 4.5-5",
      sparkle: "M12 3c.8 4.6 2.4 6.2 7 7-4.6.8-6.2 2.4-7 7-.8-4.6-2.4-6.2-7-7 4.6-.8 6.2-2.4 7-7z",
      heart: "M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z",
      flask: "M9.5 3h5M10 3v6l-5 9a2 2 0 0 0 1.8 3h10.4a2 2 0 0 0 1.8-3l-5-9V3M7.5 14h9",
      wheat: "M12 21V8M12 12c-2.5 0-4-1.5-4-4 2.5 0 4 1.5 4 4 2.5 0 4-1.5 4-4-2.5 0-4 1.5-4 4M12 16c-2.5 0-4-1.5-4-4 2.5 0 4 1.5 4 4 2.5 0 4-1.5 4-4-2.5 0-4 1.5-4 4M12 8c-1.5-1-1.5-3.5 0-5 1.5 1.5 1.5 4 0 5",
      plus: "M12 5v14M5 12h14",
      x: "M6.5 6.5l11 11M17.5 6.5l-11 11",
      back: "M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11",
    };
    const ico = (n, c = "icon") => PS.iconImg(n, k(c).slice(8, -1)) || `<svg${k(c)} viewBox="0 0 24 24" aria-hidden="true"><path d="${P[n] || P.leaf}"/></svg>`;

    const cards = [];
    for (let i = 1; i <= 12; i++) {
      const name = String(s[`name_${i}`] || "").trim();
      if (name) cards.push({ name, benefit: s[`benefit_${i}`] || "", detail: String(s[`detail_${i}`] || "").trim(), amount: s.show_amount !== false ? s[`amount_${i}`] || "" : "", img: s[`image_${i}`], icon: s[`icon_${i}`], num: String(s[`marker_${i}`] || "").trim() });
    }
    const facts = [];
    for (let i = 1; i <= 12; i++) {
      const label = String(s[`fact_label_${i}`] || "").trim();
      if (label) facts.push([label, s[`fact_amount_${i}`] || "", s[`fact_dv_${i}`] || ""]);
    }
    const free = String(s.free_from || "")
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean);
    const showFacts = s.show_facts !== false && facts.length;
    const full = String(s.full_list || "").trim();

    PS.tokens(el, s);
    const layout = ["list", "row"].includes(s.layout) ? s.layout : "grid";
    let mode = ["expand", "flip", "inline"].includes(s.detail_mode) ? s.detail_mode : "popup";
    if (mode === "flip" && layout === "list") mode = "expand";
    el.classList.add("ps-ing", `ps-ing--${layout}`, `ps-ing--${mode}`, `ps-ing--m-${s.media_style || "circle"}`);
    el.style.setProperty("--ps-ing-cols", Math.min(4, Math.max(2, Number(s.columns) || 4)));
    if (!cards.length && !showFacts && !full) {
      if (ctx.design || PS.preview) el.innerHTML = `<p${k("empty")}>Add your ingredients or materials in the ELX - Proven Section app.</p>`;
      return;
    }
    const more = s.more_label || "Learn more";
    const media = (c, w) =>
      `<span${k("media")}>${c.img ? `<img${k("img")} src="${esc(c.img)}" alt="" width="${w}" height="${w}" loading="lazy">` : ico(c.icon)}</span>`;
    const top = (c, tag = "h4") =>
      `<span${k("top")}><${tag}${k("name")}>${esc(c.name)}</${tag}>${c.amount ? `<span${k("amount")}>${esc(c.amount)}</span>` : ""}</span>`;

    const card = (c, i) => {
      const id = `${el.id}-d${i}`;
      const has = !!c.detail;
      const front = `${media(c, 240)}<span${k("body")}>${top(c)}${c.benefit ? `<span${k("benefit")}>${esc(c.benefit)}</span>` : ""}${
        has && mode === "inline" ? `<span${k("detail")}>${esc(c.detail)}</span>` : ""
      }${
        has && mode !== "inline"
          ? `<button type="button"${k("more")} data-i="${i}"${mode === "popup" ? ' aria-haspopup="dialog"' : ` aria-expanded="false" aria-controls="${id}"`}><span>${esc(
              more,
            )}</span><span class="ps-visually-hidden">: ${esc(c.name)}</span>${ico("plus", "plus")}</button>`
          : ""
      }</span>`;
      if (has && mode === "expand") return `<div${k("card")}>${front}<div${k("detail ~detail--x")} id="${id}" hidden>${esc(c.detail)}</div></div>`;
      if (has && mode === "flip")
        return `<div${k("card ~flip")}><div${k("face")}>${front}</div><div${k("face ~back")} id="${id}" aria-hidden="true">${top(c, "p")}<p${k("detail")}>${esc(
          c.detail,
        )}</p><button type="button"${k("flipback")} data-i="${i}" tabindex="-1">${ico("back", "plus")}<span>${esc(s.back_label ?? "Back")}</span></button></div></div>`;
      return `<div${k(`card${has ? "" : " ~card--plain"}`)}>${front}</div>`;
    };

    const head =
      s.eyebrow || s.heading || s.intro
        ? `<div${k("head")}>${s.eyebrow ? `<p${k("eyebrow")}>${esc(s.eyebrow)}</p>` : ""}${s.heading ? `<h3${k("heading ps-heading")}>${esc(s.heading)}</h3>` : ""}${
            s.intro ? `<p${k("intro")}>${esc(s.intro)}</p>` : ""
          }</div>`
        : "";
    const chips = free.length
      ? `<div${k("free")}>${s.free_label ? `<span${k("freelabel")}>${esc(s.free_label)}</span>` : ""}<ul${k("chips")} role="list">${free
          .map((f) => `<li${k("chip")}>${ico(s.free_icon || "x", "chipicon")}${esc(f)}</li>`)
          .join("")}</ul></div>`
      : "";
    const dv = facts.some((f) => f[2]);
    const table = showFacts
      ? `<div${k("facts")}><p${k("ftitle")} id="${el.id}-ft">${esc(s.facts_title || "Facts")}${
          s.facts_serving ? `<span${k("serving")}>${esc(s.facts_serving)}</span>` : ""
        }</p><table${k("table")} aria-labelledby="${el.id}-ft"><thead><tr><th scope="col"><span class="ps-visually-hidden">Item</span></th><th scope="col">${esc(s.facts_amount_label || "")}</th>${
          dv ? `<th scope="col">${esc(s.facts_dv_label || "% DV")}</th>` : ""
        }</tr></thead><tbody>${facts
          .map((f) => `<tr><th scope="row">${esc(f[0])}</th><td>${esc(f[1])}</td>${dv ? `<td>${esc(f[2])}</td>` : ""}</tr>`)
          .join("")}</tbody></table>${s.facts_note ? `<p${k("fnote")}>${esc(s.facts_note)}</p>` : ""}</div>`
      : "";
    const list = full
      ? `<details${k("full")}${s.full_open ? " open" : ""}><summary${k("summary")}>${esc(s.full_label || "Full list")}${ico("plus", "plus")}</summary><p${k("fulltext")}>${esc(full)}</p></details>`
      : "";

    el.innerHTML = `<div${k("wrap ps-surface")}>${head}${
      cards.length ? `<ul${k("list")} role="list">${cards.map((c, i) => `<li${k("item")}${c.num ? ` data-n="${esc(c.num)}"` : ""}>${card(c, i)}</li>`).join("")}</ul>` : ""
    }${chips}${list || table ? `<div${k(`foot${list && table ? " ~foot--two" : ""}`)}>${list}${table}</div>` : ""}</div>`;

    const wrap = el.firstElementChild;
    const use = () => PS.track(data, "interact");
    el.querySelector("details")?.addEventListener("toggle", use, { once: true });

    // Pop-up: one <dialog> for all cards (top layer, Escape, page inert).
    let box;
    const open = (i, opener) => {
      const c = cards[i];
      if (!box) {
        wrap.insertAdjacentHTML("beforeend", `<dialog${k("box")}><button type="button"${k("close")} aria-label="Close">${ico("x", "plus")}</button><div${k("pop")}></div></dialog>`);
        box = el.querySelector("dialog");
        box.addEventListener("click", (e) => (e.target === box || e.target.closest(".ps-ing__close")) && box.close());
        box.addEventListener("close", () => box.opener?.focus());
      }
      box.setAttribute("aria-label", c.name);
      box.opener = opener;
      box.lastElementChild.innerHTML = `${media(c, 480)}<div${k("popbody")}>${top(c, "h4")}${c.benefit ? `<p${k("benefit")}>${esc(c.benefit)}</p>` : ""}<p${k("detail")}>${esc(c.detail)}</p></div>`;
      box.showModal();
      box.firstElementChild.focus();
    };

    wrap.addEventListener("click", (e) => {
      const b = e.target.closest(".ps-ing__more, .ps-ing__flipback");
      if (!b) return;
      use();
      const i = Number(b.dataset.i);
      const cardEl = b.closest(".ps-ing__card");
      if (mode === "popup") return open(i, b);
      if (mode === "expand") {
        const on = b.getAttribute("aria-expanded") !== "true";
        b.setAttribute("aria-expanded", on);
        cardEl.querySelector(".ps-ing__detail--x").hidden = !on;
        cardEl.classList.toggle("is-open", on);
        return;
      }
      // Flip: only the visible face is focusable and readable.
      const on = !cardEl.classList.contains("is-flipped");
      const [front, back] = cardEl.children;
      cardEl.classList.toggle("is-flipped", on);
      back.setAttribute("aria-hidden", !on);
      front.setAttribute("aria-hidden", on);
      front.querySelector(".ps-ing__more").tabIndex = on ? -1 : 0;
      back.querySelector(".ps-ing__flipback").tabIndex = on ? 0 : -1;
      (on ? back.querySelector(".ps-ing__flipback") : front.querySelector(".ps-ing__more")).focus();
      front.querySelector(".ps-ing__more").setAttribute("aria-expanded", on);
    });
  },
]);
