(()=>{const n=(s,e,r)=>r.esc(s).split("{amount}").join(`<strong data-ps-ship-amount>${e}</strong>`),l=(s,e,r)=>r.esc(s).split("{threshold}").join(`<strong>${e}</strong>`);(window.PSQ=window.PSQ||[]).push(["free-shipping-bar",{cls:(s,e)=>`ps-ship ps-ship--${e.or(s.s.look,"classic")} ${e.live(s)[3]??""}`,style:(s,e)=>`${e.style(s.s)}--ps-p: ${e.live(s)[2]};`,attrs:({s})=>({"data-threshold":Math.round(s.threshold*100)}),html(s,e){const{s:r,ctx:t}=s,[i,p,o]=e.live(s);return`<div class="ps-ship__box ps-surface${r.show_border?" ps-surface--bordered":""}">
          <div class="ps-ship__top">
            ${r.show_icon?`<span class="ps-icon-badge ps-ship__badge">${e.icon(e.or(r.icon,"truck"))}</span>`:""}
            <div class="ps-ship__copy" aria-live="polite">
              <p class="ps-ship__msg ps-ship__msg--progress" data-template="${e.esc(r.progress_message)}">${n(r.progress_message,i,e)}</p>
              <p class="ps-ship__msg ps-ship__msg--empty">${l(r.empty_message,e.esc(e.money(r.threshold*100,t)),e)}</p>
              <p class="ps-ship__msg ps-ship__msg--success"><strong>${r.success_message??""}</strong></p>
              ${e.has(r.cheer_message)?`<p class="ps-ship__cheer ps-muted">${r.cheer_message}</p>`:""}
            </div>
          </div>
          <div class="ps-ship__track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${o}" aria-label="Progress to free shipping">
            <span class="ps-ship__fill" data-ps-ship-fill style="width: ${p}%;"></span>
          </div>
        </div>`},mount(s,{s:e,ctx:r},t){const i=Number(window.Shopify?.currency?.rate||1),p=Math.round(e.threshold*100*i),o=a=>{const h=Math.max(0,p-a),c=p>0?Math.min(100,a/p*100):100;s.classList.toggle("is-unlocked",!h),s.classList.toggle("is-empty",!a),s.style.setProperty("--ps-p",Math.round(c)),s.querySelector("[data-ps-ship-fill]").style.width=`${c}%`,s.querySelector('[role="progressbar"]').setAttribute("aria-valuenow",Math.round(c)),s.querySelector(".ps-ship__msg--progress").innerHTML=n(e.progress_message,t.esc(t.money(h,r)),t)};if(t.previewState==="reached")return o(p);if(t.previewState==="empty")return o(0);i!==1&&(s.querySelector(".ps-ship__msg--empty").innerHTML=l(e.empty_message,t.esc(t.money(p,r)),t),o(r.cart?.total_price||0));const g=performance.getEntriesByType("resource").some(a=>/\/cart\/(add|change|update|clear)/.test(a.name)),_=t.liveCart.on(a=>s.isConnected?o(a.total_price):_?.(),g)}}])})();
