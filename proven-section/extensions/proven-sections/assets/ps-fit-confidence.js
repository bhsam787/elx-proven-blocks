(window.PSQ=window.PSQ||[]).push(["fit-confidence",{cls:({s})=>`ps-fit ps-fit--${s.look||"classic"}`,html({s},n){const a=Math.min(5,Math.max(1,Number(s.position)||1)),e=s[`label_${a}`],i=n.or(s.icon,"ruler"),p=n.or(s.returns_icon,"return");let l="";for(let t=1;t<=5;t++)l+=`<span class="ps-fit__step${t===a?" is-active":""}"></span>`;return`<div class="ps-fit__box ps-surface${s.show_border?" ps-surface--bordered":""}">
        <div class="ps-fit__head">
          ${i==="none"?"":`<span class="ps-icon-badge">${n.icon(i)}</span>`}
          <span class="ps-fit__title ps-heading">${s.heading}</span>
          <span class="ps-fit__verdict">${e}</span>
        </div>
        <div class="ps-fit__scale" role="img" aria-label="${n.esc(s.heading)}: ${n.esc(e)}">
          <div class="ps-fit__track">${l}<span class="ps-fit__marker" style="left: ${(a-1)*20+10}%"></span></div>
          <div class="ps-fit__labels ps-muted" aria-hidden="true"><span>${s.label_1}</span><span>${s.label_3}</span><span>${s.label_5}</span></div>
        </div>
        ${s.show_stat?`<p class="ps-fit__stat"><strong>${String(n.or(s.percent_format,"{percent}%")).split("{percent}").join(s.percent)}</strong> <span>${s.stat_text}</span></p>`:""}
        ${s.show_returns&&n.has(s.returns_text)?`<p class="ps-fit__note">${p==="none"?"":n.icon(p)}<span>${s.returns_text}</span></p>`:""}${n.has(s.link_label)&&n.has(s.link_url)?n.linked(n.esc(s.link_label),s.link_url,"ps-fit__link"):""}
      </div>`}}]);
