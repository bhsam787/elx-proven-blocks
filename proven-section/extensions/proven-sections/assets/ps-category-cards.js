(window.PSQ=window.PSQ||[]).push(["category-cards",{cls:({s:t})=>`ps-cats ps-cats--${t.style} ps-cats--${t.look||"classic"} ps-cats--n-${t.numbering}`,html(t,l){const{s}=t,{esc:$,has:e}=l,o=l.live(t),n=a=>o[0]==="[[0]]"?`[[${a}]]`:o[a]??"",d=s.arrow_icon==="none"?"":`<span class="ps-cats__go" aria-hidden="true">${l.icon(l.or(s.arrow_icon,"arrow-right"))}</span>`,h=(a,c)=>`${n(c*6)}<li class="ps-cats__item">
        <a class="ps-cats__card" href="${n(c*6+1)}"${e(s[`marker_${a}`])?` data-n="${$(s[`marker_${a}`])}"`:""}>
          <span class="ps-cats__media">${n(c*6+2)}</span>
          <span class="ps-cats__label"><span class="ps-cats__title">${n(c*6+3)}</span>${s.show_count?`<span class="ps-cats__count">${n(c*6+4)} ${s.count_label}</span>`:""}</span>
          ${d}
        </a></li>${n(c*6+5)}`,i=Array.from({length:12},(a,c)=>c+1),p=i.filter(a=>e(s[`collection_${a}`])),r=e(s.heading)?`<h2 class="ps-cats__heading ps-heading">${s.heading}</h2>`:"",_=e(s.subheading)?`<p class="ps-muted">${s.subheading}</p>`:"";return`<div class="ps-cats__inner" style="--ps-cols: ${s.columns};">
        ${r||_?`<div class="ps-cats__head">${r}${_}</div>`:""}
        <ul class="ps-cats__list" role="list">${(p.length?p:i.slice(0,s.columns)).map(h).join("")}</ul>
      </div>`}}]);
