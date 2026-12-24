(window.PSQ=window.PSQ||[]).push(["guarantee-seal",{cls:({s:a})=>`ps-guarantee ps-guarantee--${a.layout} ps-guarantee--${a.look||"classic"}`,html({s:a,block:s},e){const t=r=>r==="none"?"":e.icon(r),n=[...String(a.ring_text??"").toUpperCase()].slice(0,30).join("");return`<div class="ps-guarantee__box ps-surface${a.show_border?" ps-surface--bordered":""}">
        <span class="ps-guarantee__seal" aria-hidden="true">
          <svg viewBox="0 0 100 100" class="ps-guarantee__ring">
            <defs><path id="ps-ring-${s}" d="M50 50 m-38 0 a38 38 0 1 1 76 0 a38 38 0 1 1 -76 0"/></defs>
            <circle cx="50" cy="50" r="47" class="ps-guarantee__outer"/>
            <circle cx="50" cy="50" r="29" class="ps-guarantee__inner"/>
            <text class="ps-guarantee__ringtext"><textPath href="#ps-ring-${s}" startOffset="0" textLength="234" lengthAdjust="spacing">${e.esc(n)} ${e.esc(e.or(a.ring_symbol,"\u2605"))}</textPath></text>
          </svg>
          <span class="ps-guarantee__days"><strong>${a.days}</strong><small>${e.or(a.days_label,"days")}</small></span>
        </span>
        <div class="ps-guarantee__copy">
          <p class="ps-guarantee__title ps-heading">${t(e.or(a.title_icon,"badge-check"))}${a.title}</p>
          ${e.has(a.text)&&a.layout!=="compact"?`<p class="ps-guarantee__text ps-muted">${a.text}</p>`:""}
          ${e.has(a.link_label)&&e.has(a.link_url)?`<a class="ps-guarantee__link" href="${a.link_url}">${a.link_label} ${t(e.or(a.link_icon,"arrow-right"))}</a>`:""}
        </div>
      </div>`}}]);
