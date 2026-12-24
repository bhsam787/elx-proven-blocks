(window.PSQ=window.PSQ||[]).push(["comparison-table",{cls:({s:c})=>`ps-compare ps-compare--${c.look||"classic"}`,html(c,a){const{s}=c,p=(e,r,o)=>a.has(o)?`<${e} class="${r}">${o}</${e}>`:"",l=a.or(s.us_label,"")===""&&(a.live(c)[0]??""),_=l===!1?s.us_label:l,h=l===!1?a.esc(_):l,n=(e,r,o)=>`<span class="ps-compare__mark ps-compare__mark--${e}">${r}<span class="ps-visually-hidden">${o}</span></span>`,t=a.or(s.partial_icon,"dash"),i={yes:n("yes",a.icon(a.or(s.yes_icon,"check")),"Yes"),partial:n("partial",t==="dash"?'<svg class="ps-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h12" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>':a.icon(t),"Partly"),no:n("no",a.icon(a.or(s.no_icon,"x")),"No")},d=(e,r,o)=>`<span class="ps-compare__col ps-compare__col--${e}" role="cell" data-l="${r}">${i[o]||i.no}</span>`;let m="";for(let e=1;e<=12;e++)a.has(s[`feature_${e}`])&&(m+=`<div class="ps-compare__row" role="row">
          <span class="ps-compare__feature" role="rowheader">${s[`feature_${e}`]}</span>
          ${d("us",h,s[`us_${e}`])}
          ${d("them",a.esc(s.them_label),s[`them_${e}`])}
        </div>`);return`<div class="ps-compare__inner">
        <div class="ps-compare__head">${p("p","ps-compare__eyebrow",s.eyebrow)}${p("h2","ps-compare__heading ps-heading",s.heading)}${p("p","ps-compare__sub ps-muted",s.subheading)}</div>
        <div class="ps-compare__table ps-surface${s.show_border?" ps-surface--bordered":""}" role="table" aria-label="${a.esc(s.heading)}">
          <div class="ps-compare__row ps-compare__row--head" role="row">
            <span class="ps-compare__feature" role="columnheader"${a.has(s.vs_label)?` data-vs="${a.esc(s.vs_label)}"`:""}><span class="ps-visually-hidden">Feature</span></span>
            <span class="ps-compare__col ps-compare__col--us" role="columnheader">${p("span","ps-compare__badge",s.badge)}<strong>${_}</strong></span>
            <span class="ps-compare__col ps-compare__col--them" role="columnheader">${s.them_label}</span>
          </div>
          ${m}
        </div>
      </div>`}}]);
