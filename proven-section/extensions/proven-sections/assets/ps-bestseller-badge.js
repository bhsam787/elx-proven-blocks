(window.PSQ=window.PSQ||[]).push(["bestseller-badge",{cls:({s})=>`ps-best ps-best--${s.layout} ps-best--${s.look||"classic"}`,html:({s},a)=>`<div class="ps-best__box">
        <span class="ps-best__badge">${a.icon(s.icon)}<strong>${s.label}</strong></span>
        ${a.has(s.text)?`<span class="ps-best__text"${a.has(s.separator)?` data-sep="${a.esc(s.separator)}"`:""}>${s.text}</span>`:""}
      </div>`}]);
