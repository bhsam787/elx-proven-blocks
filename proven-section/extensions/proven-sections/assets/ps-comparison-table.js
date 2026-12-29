(window.PSQ=window.PSQ||[]).push(["comparison-table",{cls:({s:p})=>`ps-compare ps-compare--${p.look||"classic"}`,html(p,a){const{s}=p,r=(e,c,o)=>a.has(o)?`<${e} class="${c}">${o}</${e}>`:"",l=a.or(s.us_label,"")===""&&(a.live(p)[0]??""),_=l===!1?s.us_label:l,u=l===!1?a.esc(_):l,n=(e,c,o)=>`<span class="ps-compare__mark ps-compare__mark--${e}">${c}<span class="ps-visually-hidden">${o}</span></span>`,t=a.or(s.partial_icon,"dash"),i={yes:n("yes",a.icon(a.or(s.yes_icon,"check")),"Yes"),partial:n("partial",t==="dash"?'<svg class="ps-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h12" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>':a.icon(t),"Partly"),no:n("no",a.icon(a.or(s.no_icon,"x")),"No")},d=(e,c,o,$)=>`<span class="ps-compare__col ps-compare__col--${e}" role="cell" data-l="${c}">${a.has($)?`<span class="ps-compare__txt">${a.esc($)}</span>`:i[o]||i.no}</span>`,m=e=>a.has(e)?`<img class="ps-compare__img" src="${a.esc(a.sized(e,300))}" alt="" width="120" height="120" loading="lazy">`:"";let h="";for(let e=1;e<=12;e++)a.has(s[`feature_${e}`])&&(h+=`<div class="ps-compare__row" role="row">
          <span class="ps-compare__feature" role="rowheader">${s[`feature_${e}`]}</span>
          ${d("us",u,s[`us_${e}`],s[`us_text_${e}`])}
          ${d("them",a.esc(s.them_label),s[`them_${e}`],s[`them_text_${e}`])}
        </div>`);return`<div class="ps-compare__inner">
        <div class="ps-compare__head">${r("p","ps-compare__eyebrow",s.eyebrow)}${r("h2","ps-compare__heading ps-heading",s.heading)}${r("p","ps-compare__sub ps-muted",s.subheading)}</div>
        <div class="ps-compare__table ps-surface${s.show_border?" ps-surface--bordered":""}" role="table" aria-label="${a.esc(s.heading)}">
          <div class="ps-compare__row ps-compare__row--head" role="row">
            <span class="ps-compare__feature" role="columnheader"${a.has(s.vs_label)?` data-vs="${a.esc(s.vs_label)}"`:""}><span class="ps-visually-hidden">Feature</span></span>
            <span class="ps-compare__col ps-compare__col--us" role="columnheader">${r("span","ps-compare__badge",s.badge)}${m(s.us_image)}<strong>${_}</strong></span>
            <span class="ps-compare__col ps-compare__col--them" role="columnheader">${m(s.them_image)}${s.them_label}</span>
          </div>
          ${h}
        </div>${a.has(s.button_label)&&a.has(s.button_link)?a.linked(a.esc(s.button_label),s.button_link,"ps-compare__btn"):""}
      </div>`}}]);
