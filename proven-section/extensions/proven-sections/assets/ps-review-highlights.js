(()=>{const t='<svg viewBox="0 0 20 20" aria-hidden="true" focusable="false"><path d="M10 1.6l2.5 5.2 5.7.8-4.1 4 1 5.7L10 14.6l-5.1 2.7 1-5.7-4.1-4 5.7-.8z"/></svg>'.repeat(5);(window.PSQ=window.PSQ||[]).push(["review-highlights",{cls:({s})=>`ps-reviews ps-reviews--${s.look||"classic"}`,html({s},e){const o=a=>a==="none"?"":e.icon(a),c=(a,r="")=>`<span class="ps-stars${r}" style="--ps-fill: ${(parseFloat(String(a).replace(",","."))||0)*20}%;" role="img" aria-label="${e.esc(a)} out of 5 stars"><span class="ps-stars__base">${t}</span><span class="ps-stars__fill">${t}</span></span>`,_=e.or(s.quote_marks,"\u201C\u201D"),[p="",w=""]=_==="none"?"":_;let $="";for(let a=1;a<=12;a++){const r=s[`quote_${a}`],i=s[`name_${a}`]??"",d=s[`meta_${a}`],h=s[`avatar_${a}`],l=s[`link_${a}`],v=s[`image_${a}`];if(!e.has(r))continue;const n=e.has(v)?`<img class="ps-reviews__photo" src="${e.esc(e.sized(v,900))}" width="600" height="450" alt="${e.esc(i)}" loading="lazy">`:"";$+=`<li class="ps-reviews__card ps-surface${s.show_border?" ps-surface--bordered":""}" data-q="${p}">
            ${c(s[`stars_${a}`])}
            <blockquote class="ps-reviews__quote">${e.linked(`${p}${r}${w}`,e.has(i)?"":l)}${n&&e.has(l)?`<a href="${e.esc(l)}" tabindex="-1" aria-hidden="true">${n}</a>`:n}</blockquote>
            <div class="ps-reviews__author">
              ${e.has(h)?`<img class="ps-reviews__avatar ps-reviews__avatar--img" src="${e.esc(e.sized(h,200))}" width="68" height="68" alt="" loading="lazy">`:`<span class="ps-reviews__avatar" aria-hidden="true">${e.esc([...i][0])}</span>`}
              <span class="ps-reviews__who"><strong>${e.linked(i,e.has(i)&&l)}</strong>${e.has(d)?`<span class="ps-muted">${d}</span>`:""}</span>
              ${s.show_verified&&s[`verified_${a}`]!==!1?`<span class="ps-reviews__verified">${o(e.or(s.verified_icon,"badge-check"))}${s.verified_label}</span>`:""}
            </div>
          </li>`}const u=e.has(s.source_label)?` ${e.or(s.source_sep,"\xB7")} <strong>${s.source_label}</strong>`:"";return`<div class="ps-reviews__inner">
          <div class="ps-reviews__head">
            <div class="ps-reviews__titles">
              ${e.has(s.eyebrow)?`<p class="ps-reviews__eyebrow">${s.eyebrow}</p>`:""}
              ${e.has(s.heading)?`<h2 class="ps-reviews__heading ps-heading">${s.heading}</h2>`:""}
            </div>
            ${e.has(s.rating)?`<div class="ps-reviews__summary">
                  <span class="ps-reviews__score">${s.rating}</span>
                  <span class="ps-reviews__summary-meta">${c(s.rating," ps-stars--lg")}<span class="ps-reviews__count ps-muted">${s.rating_text}${u}</span></span>
                </div>`:""}
          </div>
          <ul class="ps-reviews__list" role="list">${$}</ul>
          ${e.has(s.link_label)&&e.has(s.link_url)?`<a class="ps-reviews__link" href="${e.esc(s.link_url)}">${s.link_label} ${o(e.or(s.link_icon,"arrow-right"))}</a>`:""}
        </div>`}}])})();
