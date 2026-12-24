(window.PSQ=window.PSQ||[]).push(["benefit-checklist",{cls:({s})=>`ps-benefits ps-benefits--${s.layout} ps-benefits--icon-${s.icon_style} ps-benefits--${s.look||"classic"} ps-benefits--n-${s.numbering}`,html({s,ctx:p},e){const _=e.money(e.or(s.amount,50)*100,p),n=t=>String(t).split("{amount}").join(_);let i="";for(let t=1;t<=12;t++){const a=s[`title_${t}`],o=s[`text_${t}`],c=s[`marker_${t}`];if(!e.has(a))continue;const l=e.icon(s[`icon_${t}`]);i+=`<li class="ps-benefits__item"${e.has(c)?` data-n="${e.esc(c)}"`:""}>
          ${s.icon_style==="badge"?`<span class="ps-icon-badge">${l}</span>`:l}
          <span class="ps-benefits__copy">
            <strong class="ps-benefits__title">${n(a)}</strong>
            ${s.show_text&&e.has(o)?`<span class="ps-benefits__text ps-muted">${n(o)}</span>`:""}
          </span>
        </li>`}return`<div class="ps-benefits__box ps-surface${s.show_border?" ps-surface--bordered":""}">
        ${e.has(s.heading)?`<h3 class="ps-benefits__heading ps-heading">${s.heading}</h3>`:""}
        <ul class="ps-benefits__list">${i}</ul>
      </div>`}}]);
