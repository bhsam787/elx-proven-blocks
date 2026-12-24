(window.PSQ=window.PSQ||[]).push(["feature-callouts",{cls:({s:o})=>`ps-callouts ps-callouts--${o.layout} ps-callouts--${o.look||"classic"}`,attrs:()=>({"data-ps-callouts":!0}),html(o,a){const{s:e}=o,n=(s,p,i)=>a.has(i)?`<${s} class="${p}">${i}</${s}>`:"";let c="",d="",t=0;for(let s=1;s<=12;s++){const p=e[`title_${s}`],i=e[`text_${s}`],r=e[`marker_${s}`],u=e[`x_${s}`];if(!a.has(p))continue;const $=a.or(r,++t);c+=`<div class="ps-callouts__spot${u>55?" is-flip":""}" style="--x:${u}%;--y:${e[`y_${s}`]}%" data-ps-spot>
          <button type="button" class="ps-callouts__dot" aria-expanded="false" data-ps-dot><span class="ps-visually-hidden">${p}</span><span aria-hidden="true">${$}</span></button>
          <div class="ps-callouts__tip" role="tooltip"><strong>${p}</strong>${a.has(i)?`<span>${i}</span>`:""}</div>
        </div>`,d+=`<li class="ps-callouts__item" data-ps-item="${s}">
          <span class="ps-callouts__num" aria-hidden="true"${a.has(r)?" data-c":""}>${$}</span>
          <span><strong>${p}</strong>${a.has(i)?`<span class="ps-muted">${i}</span>`:""}</span>
        </li>`}return`<div class="ps-callouts__inner">
        <div class="ps-callouts__stage ps-surface">${a.has(e.image)?`<img class="ps-callouts__img" src="${a.esc(a.sized(e.image,1400))}" width="1200" height="900" alt="${a.esc(e.heading)}" loading="lazy">`:a.live(o)[0]??""}${c}</div>
        <div class="ps-callouts__copy">
          ${n("p","ps-callouts__eyebrow",e.eyebrow)}
          ${n("h2","ps-callouts__heading ps-heading",e.heading)}
          ${n("p","ps-muted ps-callouts__sub",e.subheading)}
          <ol class="ps-callouts__list" role="list">${d}</ol>
        </div>
      </div>`},mount(o){const a=[...o.querySelectorAll("[data-ps-spot]")],e=[...o.querySelectorAll("[data-ps-item]")],n=window.matchMedia("(hover: hover)"),c=t=>{a.forEach((l,s)=>{l.classList.toggle("is-open",s===t),l.querySelector("[data-ps-dot]").setAttribute("aria-expanded",String(s===t))}),e.forEach((l,s)=>l.classList.toggle("is-active",s===t))};a.forEach((t,l)=>{t.querySelector("[data-ps-dot]").addEventListener("click",s=>{s.stopPropagation(),c(!n.matches&&t.classList.contains("is-open")?-1:l)}),t.addEventListener("mouseenter",()=>n.matches&&c(l))}),e.forEach((t,l)=>t.addEventListener("mouseenter",()=>c(l))),o.addEventListener("keydown",t=>t.key==="Escape"&&c(-1));const d=t=>{o.isConnected?o.contains(t.target)||c(-1):document.removeEventListener("click",d)};document.addEventListener("click",d)}}]);
