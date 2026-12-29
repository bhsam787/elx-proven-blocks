(window.PSQ=window.PSQ||[]).push(["benefit-checklist",{cls:({s})=>`ps-benefits ps-benefits--${s.layout} ps-benefits--icon-${s.icon_style} ps-benefits--${s.look||"classic"} ps-benefits--n-${s.numbering}`,html({s,ctx:p},e){const _=e.money(e.or(s.amount,50)*100,p),t=n=>String(n).split("{amount}").join(_);let i="";for(let n=1;n<=12;n++){const a=s[`title_${n}`],o=s[`text_${n}`],l=s[`marker_${n}`];if(!e.has(a))continue;const c=e.icon(s[`icon_${n}`]);i+=`<li class="ps-benefits__item"${e.has(l)?` data-n="${e.esc(l)}"`:""}>
          ${s.icon_style==="badge"?`<span class="ps-icon-badge">${c}</span>`:c}
          <span class="ps-benefits__copy">
            <strong class="ps-benefits__title">${e.linked(t(a),s[`link_${n}`])}</strong>
            ${s.show_text&&e.has(o)?`<span class="ps-benefits__text ps-muted">${t(o)}</span>`:""}
          </span>
        </li>`}return`<div class="ps-benefits__box ps-surface${s.show_border?" ps-surface--bordered":""}">
        ${e.has(s.heading)?`<h3 class="ps-benefits__heading ps-heading">${s.heading}</h3>`:""}
        <ul class="ps-benefits__list">${i}</ul>
      </div>`}}]);
