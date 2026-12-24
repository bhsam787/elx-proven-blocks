(window.PSQ=window.PSQ||[]).push(["details-accordion",{cls:({s:e})=>`ps-acc ps-acc--${e.look||"classic"} ps-acc--n-${e.numbering}${e.show_border?" ps-acc--boxed":""}`,attrs:({s:e})=>({"data-ps-acc":!0,"data-single":!!e.single_open}),html(e,n){const{s,ctx:i}=e;let o="";const t=(c,a,r,d)=>{o+=`<details class="ps-acc__row"${!o&&s.first_open?" open":""}>
          <summary class="ps-acc__summary"${n.has(a)?` data-n="${n.esc(a)}"`:""}>${c}<span class="ps-acc__title">${r}</span><span class="ps-acc__chev" aria-hidden="true"></span></summary>
          <div class="ps-acc__content">${d}</div>
        </details>`};if(s.use_description){const c=n.or(s.description_icon,"box"),a=n.live(e)[0];i.product,n.has(a)&&t(s.show_icons&&c!=="none"?n.icon(c):"","",s.description_title,a)}for(let c=1;c<=12;c++)n.has(s[`title_${c}`])&&t(s.show_icons?n.icon(s[`icon_${c}`]):"",s[`marker_${c}`],s[`title_${c}`],s[`content_${c}`]);return`<div class="ps-acc__box ps-surface${s.show_border?" ps-surface--bordered":""}">
        ${n.has(s.heading)?`<h3 class="ps-acc__heading ps-heading">${s.heading}</h3>`:""}
        ${o}
      </div>`},mount(e,{s:n}){n.single_open&&e.addEventListener("toggle",({target:s})=>{!(s instanceof HTMLDetailsElement)||!s.open||e.querySelectorAll("details[open]").forEach(i=>{i!==s&&(i.open=!1)})},!0)}}]);
