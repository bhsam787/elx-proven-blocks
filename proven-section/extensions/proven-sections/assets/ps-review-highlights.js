(()=>{const i='<svg viewBox="0 0 20 20" aria-hidden="true" focusable="false"><path d="M10 1.6l2.5 5.2 5.7.8-4.1 4 1 5.7L10 14.6l-5.1 2.7 1-5.7-4.1-4 5.7-.8z"/></svg>'.repeat(5);(window.PSQ=window.PSQ||[]).push(["review-highlights",{cls:({s})=>`ps-reviews ps-reviews--${s.look||"classic"}`,html({s},e){const l=a=>a==="none"?"":e.icon(a),n=(a,r="")=>`<span class="ps-stars${r}" style="--ps-fill: ${(parseFloat(String(a).replace(",","."))||0)*20}%;" role="img" aria-label="${e.esc(a)} out of 5 stars"><span class="ps-stars__base">${i}</span><span class="ps-stars__fill">${i}</span></span>`,t=e.or(s.quote_marks,"\u201C\u201D"),[o="",$=""]=t==="none"?"":t;let p="";for(let a=1;a<=12;a++){const r=s[`quote_${a}`],_=s[`name_${a}`]??"",c=s[`meta_${a}`],v=s[`avatar_${a}`];e.has(r)&&(p+=`<li class="ps-reviews__card ps-surface${s.show_border?" ps-surface--bordered":""}" data-q="${o}">
            ${n(s[`stars_${a}`])}
            <blockquote class="ps-reviews__quote">${o}${r}${$}</blockquote>
            <div class="ps-reviews__author">
              ${e.has(v)?`<img class="ps-reviews__avatar ps-reviews__avatar--img" src="${e.esc(e.sized(v,200))}" width="68" height="68" alt="" loading="lazy">`:`<span class="ps-reviews__avatar" aria-hidden="true">${e.esc([..._][0])}</span>`}
              <span class="ps-reviews__who"><strong>${_}</strong>${e.has(c)?`<span class="ps-muted">${c}</span>`:""}</span>
              ${s.show_verified?`<span class="ps-reviews__verified">${l(e.or(s.verified_icon,"badge-check"))}${s.verified_label}</span>`:""}
            </div>
          </li>`)}const d=e.has(s.source_label)?` ${e.or(s.source_sep,"\xB7")} <strong>${s.source_label}</strong>`:"";return`<div class="ps-reviews__inner">
          <div class="ps-reviews__head">
            <div class="ps-reviews__titles">
              ${e.has(s.eyebrow)?`<p class="ps-reviews__eyebrow">${s.eyebrow}</p>`:""}
              ${e.has(s.heading)?`<h2 class="ps-reviews__heading ps-heading">${s.heading}</h2>`:""}
            </div>
            ${e.has(s.rating)?`<div class="ps-reviews__summary">
                  <span class="ps-reviews__score">${s.rating}</span>
                  <span class="ps-reviews__summary-meta">${n(s.rating," ps-stars--lg")}<span class="ps-reviews__count ps-muted">${s.rating_text}${d}</span></span>
                </div>`:""}
          </div>
          <ul class="ps-reviews__list" role="list">${p}</ul>
          ${e.has(s.link_label)&&e.has(s.link_url)?`<a class="ps-reviews__link" href="${e.esc(s.link_url)}">${s.link_label} ${l(e.or(s.link_icon,"arrow-right"))}</a>`:""}
        </div>`}}])})();
