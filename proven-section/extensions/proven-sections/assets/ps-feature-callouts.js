(window.PSQ=window.PSQ||[]).push(["feature-callouts",{cls:({s:l})=>`ps-callouts ps-callouts--${l.layout} ps-callouts--${l.look||"classic"}`,attrs:()=>({"data-ps-callouts":!0}),html(l,s){const{s:t}=l,i=(a,p,c)=>s.has(c)?`<${a} class="${p}">${c}</${a}>`:"";let n="",d="",e=0;for(let a=1;a<=12;a++){const p=t[`title_${a}`],c=t[`text_${a}`],r=t[`marker_${a}`],u=t[`x_${a}`];if(!s.has(p))continue;const _=s.or(r,++e);n+=`<div class="ps-callouts__spot${u>55?" is-flip":""}" style="--x:${u}%;--y:${t[`y_${a}`]}%" data-ps-spot>
          <button type="button" class="ps-callouts__dot" aria-expanded="false" data-ps-dot><span class="ps-visually-hidden">${p}</span><span aria-hidden="true">${_}</span></button>
          <div class="ps-callouts__tip" role="tooltip"><strong>${p}</strong>${s.has(c)?`<span>${c}</span>`:""}</div>
        </div>`,d+=`<li class="ps-callouts__item" data-ps-item="${a}">
          <span class="ps-callouts__num" aria-hidden="true"${s.has(r)?" data-c":""}>${_}</span>
          <span><strong>${s.linked(p,t[`link_${a}`])}</strong>${s.has(c)?`<span class="ps-muted">${c}</span>`:""}</span>
        </li>`}return`<div class="ps-callouts__inner">
        <div class="ps-callouts__stage ps-surface">${s.has(t.image)?`<img class="ps-callouts__img" src="${s.esc(s.sized(t.image,1400))}" width="1200" height="900" alt="${s.esc(t.heading)}" loading="lazy">`:s.live(l)[0]??""}${n}</div>
        <div class="ps-callouts__copy">
          ${i("p","ps-callouts__eyebrow",t.eyebrow)}
          ${i("h2","ps-callouts__heading ps-heading",t.heading)}
          ${i("p","ps-muted ps-callouts__sub",t.subheading)}
          <ol class="ps-callouts__list" role="list">${d}</ol>${s.has(t.button_label)&&s.has(t.button_link)?s.linked(s.esc(t.button_label),t.button_link,"ps-callouts__btn"):""}
        </div>
      </div>`},mount(l){const s=[...l.querySelectorAll("[data-ps-spot]")],t=[...l.querySelectorAll("[data-ps-item]")],i=window.matchMedia("(hover: hover)"),n=e=>{s.forEach((o,a)=>{o.classList.toggle("is-open",a===e),o.querySelector("[data-ps-dot]").setAttribute("aria-expanded",String(a===e))}),t.forEach((o,a)=>o.classList.toggle("is-active",a===e))};s.forEach((e,o)=>{e.querySelector("[data-ps-dot]").addEventListener("click",a=>{a.stopPropagation(),n(!i.matches&&e.classList.contains("is-open")?-1:o)}),e.addEventListener("mouseenter",()=>i.matches&&n(o))}),t.forEach((e,o)=>e.addEventListener("mouseenter",()=>n(o))),l.addEventListener("keydown",e=>e.key==="Escape"&&n(-1));const d=e=>{l.isConnected?l.contains(e.target)||n(-1):document.removeEventListener("click",d)};document.addEventListener("click",d)}}]);
