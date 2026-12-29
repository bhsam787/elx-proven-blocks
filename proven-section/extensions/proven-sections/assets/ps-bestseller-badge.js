(window.PSQ=window.PSQ||[]).push(["bestseller-badge",{cls:({s})=>`ps-best ps-best--${s.layout} ps-best--${s.look||"classic"}`,html({s},a){const e=a.has(s.link)?"a":"div";return`<${e} class="ps-best__box"${e==="a"?` href="${a.esc(s.link)}"`:""}>
        <span class="ps-best__badge">${s.icon==="none"?"":a.icon(s.icon)}<strong>${s.label}</strong></span>
        ${a.has(s.text)?`<span class="ps-best__text"${a.has(s.separator)?` data-sep="${a.esc(s.separator)}"`:""}>${s.text}</span>`:""}
      </${e}>`}}]);
