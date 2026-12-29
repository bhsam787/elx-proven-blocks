(window.PSQ=window.PSQ||[]).push(["category-cards",{cls:({s:n})=>`ps-cats ps-cats--${n.style} ps-cats--${n.look||"classic"} ps-cats--n-${n.numbering}`,html(n,l){const{s:t}=n,{esc:e,has:o}=l,r=l.live(n),f=s=>r[0]==="[[0]]"?`[[${s}]]`:r[s]??"",v=t.arrow_icon==="none"?"":`<span class="ps-cats__go" aria-hidden="true">${l.icon(l.or(t.arrow_icon,"arrow-right"))}</span>`,d=(s,c)=>{const a=_=>o(t[`${_}_${s}`])&&t[`${_}_${s}`],i=_=>c<0?"":f(c*6+_),b=a("title")?e(a("title")):i(3),k=a("image")?`<img class="ps-cats__img" src="${e(l.sized(a("image"),900))}" alt="${e(a("title")||"")}" width="600" height="750" loading="lazy">`:i(2),y=c>=0&&t.show_count&&t[`count_${s}`]!==!1?`${i(4)} ${t.count_label}`:"",u=a("text")?e(a("text")):y,p=a("link")?e(a("link")):i(1),w=p?"a":"div";return`${i(0)}<li class="ps-cats__item">
        <${w} class="ps-cats__card"${p?` href="${p}"`:""}${o(t[`marker_${s}`])?` data-n="${e(t[`marker_${s}`])}"`:""}>
          <span class="ps-cats__media">${k}</span>
          <span class="ps-cats__label"><span class="ps-cats__title">${b}</span>${u?`<span class="ps-cats__count">${u}</span>`:""}</span>
          ${p?v:""}
        </${w}></li>${i(5)}`},h=Array.from({length:12},(s,c)=>c+1),$=h.filter(s=>["collection","image","title"].some(c=>o(t[`${c}_${s}`]))),x=$.filter(s=>o(t[`collection_${s}`])),g=o(t.heading)?`<h2 class="ps-cats__heading ps-heading">${t.heading}</h2>`:"",m=o(t.subheading)?`<p class="ps-muted">${t.subheading}</p>`:"";return`<div class="ps-cats__inner" style="--ps-cols: ${$.length?Math.max(2,l.fitCols($.length,t.columns)):t.columns};">
        ${g||m?`<div class="ps-cats__head">${g}${m}</div>`:""}
        <ul class="ps-cats__list" role="list">${($.length?$.map(s=>d(s,x.indexOf(s))):h.slice(0,t.columns).map(s=>d(s,s-1))).join("")}</ul>
      </div>`}}]);
