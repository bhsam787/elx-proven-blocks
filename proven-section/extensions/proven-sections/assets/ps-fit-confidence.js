(window.PSQ=window.PSQ||[]).push(["fit-confidence",{cls:({s})=>`ps-fit ps-fit--${s.look||"classic"}`,html({s},t){const a=Math.min(5,Math.max(1,Number(s.position)||1)),e=s[`label_${a}`],i=t.or(s.icon,"ruler"),p=t.or(s.returns_icon,"return");let r="";for(let n=1;n<=5;n++)r+=`<span class="ps-fit__step${n===a?" is-active":""}"></span>`;return`<div class="ps-fit__box ps-surface${s.show_border?" ps-surface--bordered":""}">
        <div class="ps-fit__head">
          ${i==="none"?"":`<span class="ps-icon-badge">${t.icon(i)}</span>`}
          <span class="ps-fit__title ps-heading">${s.heading}</span>
          <span class="ps-fit__verdict">${e}</span>
        </div>
        <div class="ps-fit__scale" role="img" aria-label="${t.esc(s.heading)}: ${t.esc(e)}">
          <div class="ps-fit__track">${r}<span class="ps-fit__marker" style="left: ${(a-1)*20+10}%"></span></div>
          <div class="ps-fit__labels ps-muted" aria-hidden="true"><span>${s.label_1}</span><span>${s.label_3}</span><span>${s.label_5}</span></div>
        </div>
        ${s.show_stat?`<p class="ps-fit__stat"><strong>${String(t.or(s.percent_format,"{percent}%")).split("{percent}").join(s.percent)}</strong> <span>${s.stat_text}</span></p>`:""}
        ${s.show_returns&&t.has(s.returns_text)?`<p class="ps-fit__note">${p==="none"?"":t.icon(p)}<span>${s.returns_text}</span></p>`:""}
      </div>`}}]);
