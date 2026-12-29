(()=>{const c=(e,s,r)=>r.esc(e).split("{amount}").join(`<strong data-ps-ship-amount>${s}</strong>`),l=(e,s,r)=>r.esc(e).split("{threshold}").join(`<strong>${s}</strong>`);(window.PSQ=window.PSQ||[]).push(["free-shipping-bar",{cls:(e,s)=>`ps-ship ps-ship--${s.or(e.s.look,"classic")} ${s.live(e)[3]??""}`,style:(e,s)=>`${s.style(e.s)}--ps-p: ${s.live(e)[2]};`,attrs:({s:e})=>({"data-threshold":Math.round(e.threshold*100)}),html(e,s){const{s:r,ctx:p}=e,[o,t,i]=s.live(e);return`<div class="ps-ship__box ps-surface${r.show_border?" ps-surface--bordered":""}">
          <div class="ps-ship__top">
            ${r.show_icon?`<span class="ps-icon-badge ps-ship__badge">${s.icon(s.or(r.icon,"truck"))}</span>`:""}
            <div class="ps-ship__copy" aria-live="polite">
              <p class="ps-ship__msg ps-ship__msg--progress" data-template="${s.esc(r.progress_message)}">${c(r.progress_message,o,s)}</p>
              <p class="ps-ship__msg ps-ship__msg--empty">${l(r.empty_message,s.esc(s.money(r.threshold*100,p)),s)}</p>
              <p class="ps-ship__msg ps-ship__msg--success"><strong>${r.success_message??""}</strong></p>
              ${s.has(r.cheer_message)?`<p class="ps-ship__cheer ps-muted">${r.cheer_message}</p>`:""}${s.has(r.link_label)&&s.has(r.link_url)?`<a class="ps-ship__link" href="${s.esc(r.link_url)}">${s.esc(r.link_label)}</a>`:""}
            </div>
          </div>
          <div class="ps-ship__track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${i}" aria-label="Progress to free shipping">
            <span class="ps-ship__fill" data-ps-ship-fill style="width: ${t}%;"></span>
          </div>
        </div>`},mount(e,{s,ctx:r},p){const o=Number(window.Shopify?.currency?.rate||1),t=Math.round(s.threshold*100*o),i=a=>{const h=Math.max(0,t-a),n=t>0?Math.min(100,a/t*100):100;e.classList.toggle("is-unlocked",!h),e.classList.toggle("is-empty",!a),e.style.setProperty("--ps-p",Math.round(n)),e.querySelector("[data-ps-ship-fill]").style.width=`${n}%`,e.querySelector('[role="progressbar"]').setAttribute("aria-valuenow",Math.round(n)),e.querySelector(".ps-ship__msg--progress").innerHTML=c(s.progress_message,p.esc(p.money(h,r)),p)};if(p.previewState==="reached")return i(t);if(p.previewState==="empty")return i(0);o!==1&&(e.querySelector(".ps-ship__msg--empty").innerHTML=l(s.empty_message,p.esc(p.money(t,r)),p),i(r.cart?.total_price||0));const _=performance.getEntriesByType("resource").some(a=>/\/cart\/(add|change|update|clear)/.test(a.name)),g=p.liveCart.on(a=>e.isConnected?i(a.total_price):g?.(),_)}}])})();
