/**
 * Drawer styles (inside the shadow root): a static base sheet, the design's
 * tokens as CSS variables, the canvas sheet and the merchant's own CSS last.
 */
import type { CartDesign } from "../../cart-core/src/types";
import { cleanCartCss } from "../../cart-core/src/customCss";
import { CANVAS_CSS } from "./canvas";
import { clamp, cssValue, FONTS } from "./html";

const BASE_CSS = `
:host{display:block!important}
.elx{--elx-pad:16px;--elx-gap:14px;position:fixed;inset:0;z-index:2147483000;pointer-events:none;visibility:hidden;font-family:var(--elx-font);font-size:var(--elx-size);line-height:1.45;color:var(--elx-text);-webkit-font-smoothing:antialiased;text-align:left;font-weight:400;font-style:normal;letter-spacing:normal;word-spacing:normal;text-transform:none;transition:visibility 0s linear .35s}
.elx[data-density=compact]{--elx-pad:12px;--elx-gap:10px}
.elx[data-density=airy]{--elx-pad:22px;--elx-gap:20px}
.elx *,.elx *::before,.elx *::after{box-sizing:border-box}
.elx.is-open{pointer-events:auto;visibility:visible;transition:none}
.elx--preview{position:absolute;z-index:1}
.elx--preview .elx-drawer,.elx--preview .elx-overlay,.elx--preview .elx-added{transition:none!important}
.elx--bare .elx-overlay{display:none}
.elx--bare[data-device=desktop] .elx-drawer{left:50%;right:auto;transform:translateX(-50%)!important;box-shadow:0 0 0 1px rgba(0,0,0,.06),0 8px 30px rgba(0,0,0,.08)}
.elx--bare[data-device=phone]{left:50%;right:auto;width:390px;max-width:100%;transform:translateX(-50%)}
.elx--bare[data-device=phone] .elx-drawer{box-shadow:0 0 0 1px rgba(0,0,0,.06)}
.elx--bare.is-popup .elx-added-slot{background:rgba(0,0,0,.04)}
:where(.elx) :where(p,h2,h3,ul,li){margin:0;padding:0}
:where(.elx) :where(ul){list-style:none}
:where(.elx) :where(a){color:inherit}
:where(.elx) :where(button,input,select,textarea){font:inherit;color:inherit}
:where(.elx) :where(button){cursor:pointer}
:where(.elx) :where(button:disabled){cursor:default}
.elx :focus-visible{outline:2px solid var(--elx-accent);outline-offset:2px}
.elx-sr{position:absolute!important;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.elx-icon{flex:none;display:block}
.elx-flip{transform:scaleX(-1)}
.elx-flip-v{transform:scaleY(-1)}
.elx-overlay{position:absolute;inset:0;background:var(--elx-overlay);backdrop-filter:blur(var(--elx-blur));-webkit-backdrop-filter:blur(var(--elx-blur));opacity:0;transition:opacity .3s ease}
.elx.is-open .elx-overlay{opacity:1}
.elx-drawer{position:absolute;top:0;bottom:0;right:0;display:flex;width:min(var(--elx-width),100%);max-width:100%;background:var(--elx-bg);color:var(--elx-text);box-shadow:0 0 40px rgba(0,0,0,.18);outline:0;transform:translateX(104%);transition:transform .34s cubic-bezier(.2,.8,.2,1),opacity .25s ease}
.elx[data-side=left] .elx-drawer{right:auto;left:0;transform:translateX(-104%)}
.elx[data-anim=fade] .elx-drawer{transform:none;opacity:0}
.elx.is-open .elx-drawer{transform:none;opacity:1}
.elx[data-anim=none] .elx-drawer,.elx[data-anim=none] .elx-overlay{transition:none}
.elx[data-device=phone] .elx-drawer{width:min(var(--elx-width),90%)}
.elx[data-device=phone][data-mobile=full] .elx-drawer{width:100%}
.elx[data-device=phone][data-mobile=bottom] .elx-drawer{top:auto;left:0;right:0;width:100%;height:88%;border-radius:calc(var(--elx-radius) + 6px) calc(var(--elx-radius) + 6px) 0 0;transform:translateY(104%)}
.elx[data-device=phone][data-mobile=bottom][data-anim=fade] .elx-drawer{transform:none}
.elx[data-device=phone][data-mobile=bottom].is-open .elx-drawer{transform:none}
.elx[data-device=phone][data-mobile=bottom] .elx-header::before{content:"";position:absolute;top:6px;left:50%;width:36px;height:4px;margin-left:-18px;border-radius:4px;background:var(--elx-border)}
@media (prefers-reduced-motion:reduce){.elx-drawer,.elx-overlay{transition:none!important}.elx-ann__track{animation:none!important}}
.elx-panel{position:relative;display:flex;flex-direction:column;width:100%;height:100%;min-height:0}
.elx-header{position:relative;flex:none;display:flex;align-items:center;gap:12px;padding:calc(var(--elx-pad) - 2px) var(--elx-pad)}
.elx-header.has-divider{border-bottom:1px solid var(--elx-border)}
.elx-header--center .elx-header__titles{text-align:center;padding-left:44px}
.elx-header__titles{flex:1;min-width:0}
.elx-header__title{display:flex;align-items:center;gap:8px;font-family:var(--elx-heading-font);font-size:calc(var(--elx-size) + 4px);font-weight:600;line-height:1.25}
.elx-header--center .elx-header__title{justify-content:center}
.elx-header__sub{margin-top:2px;color:var(--elx-muted);font-size:calc(var(--elx-size) - 1px)}
.elx-count{font-weight:500}
.elx-count--brackets,.elx-count--text{color:var(--elx-muted);font-size:.8em}
.elx-count--pill{display:inline-flex;align-items:center;justify-content:center;min-width:22px;height:22px;padding:0 7px;border-radius:999px;background:var(--elx-accent);color:var(--elx-accent-text);font-size:12px;font-weight:600}
.elx-close{flex:none;display:inline-flex;align-items:center;justify-content:center;min-width:44px;height:44px;margin:-6px -10px -6px 0;padding:0 10px;border:0;border-radius:var(--elx-button-radius);background:transparent;color:var(--elx-text)}
.elx-close:hover{background:var(--elx-surface)}
.elx-close--circle{width:40px;min-width:40px;height:40px;margin-right:-4px;padding:0;border-radius:50%;background:var(--elx-surface)}
.elx-close--square{width:40px;min-width:40px;height:40px;margin-right:-4px;padding:0;border:1px solid var(--elx-border)}
.elx-close--text{text-decoration:underline;font-size:calc(var(--elx-size) - 1px)}
.elx-body{flex:1 1 auto;min-height:0;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;padding-bottom:var(--elx-pad)}
.elx-body>.elx-b{margin:var(--elx-gap) var(--elx-pad) 0}
.elx-body>.elx-b--announcement{margin:0;padding:8px var(--elx-pad)}
.elx-body>.elx-b--canvas,.elx-body>.elx-b--image{margin-left:0;margin-right:0}
.elx-body.is-empty{display:flex;flex-direction:column}
.elx-footer{flex:none;display:flex;flex-direction:column;gap:calc(var(--elx-gap) - 4px);max-height:58%;overflow-y:auto;padding:var(--elx-pad);border-top:1px solid var(--elx-border);background:var(--elx-bg)}
.elx-footer>.elx-b--announcement:first-child{margin:calc(var(--elx-pad) * -1) calc(var(--elx-pad) * -1) 0;padding:8px var(--elx-pad)}
.elx-muted{color:var(--elx-muted)}
.elx-heading{margin:0 0 10px;font-family:var(--elx-heading-font);font-size:calc(var(--elx-size) + 1px);font-weight:600}
.elx-row-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px}
.elx-row-head .elx-heading{margin:0}
.elx-price{font-weight:600}
.elx-price.is-sale{color:var(--elx-sale)}
.elx-compare{color:var(--elx-muted);font-weight:400;font-size:.92em}
.elx-error{margin-top:6px;color:var(--elx-sale);font-size:calc(var(--elx-size) - 1px)}
.elx-link{display:inline-flex;align-items:center;min-height:32px;padding:0;border:0;background:none;color:var(--elx-text);text-decoration:underline;text-underline-offset:2px;font-size:calc(var(--elx-size) - 1px)}
.elx-links{display:flex;justify-content:center;gap:18px}
.elx-label{display:block;margin-bottom:6px;font-weight:500}
.elx-input{width:100%;min-height:44px;padding:10px 12px;border:1px solid var(--elx-border);border-radius:var(--elx-button-radius);background:var(--elx-bg);color:var(--elx-text);font-size:max(16px,var(--elx-size))}
.elx-input:focus{outline:0;border-color:var(--elx-accent);box-shadow:0 0 0 1px var(--elx-accent)}
.elx-input[aria-invalid=true]{border-color:var(--elx-sale)}
.elx-note{display:block;min-height:76px;resize:vertical}
.elx-select{width:100%;max-width:220px;min-height:36px;margin-top:6px;padding:4px 28px 4px 10px;border:1px solid var(--elx-border);border-radius:var(--elx-button-radius);background:var(--elx-bg) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%23666' stroke-width='2'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E") no-repeat right 10px center;font-size:calc(var(--elx-size) - 1px);-webkit-appearance:none;appearance:none}
.elx-btn{position:relative;display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:40px;padding:0 16px;border:1px solid var(--elx-accent);border-radius:var(--elx-button-radius);background:var(--elx-accent);color:var(--elx-accent-text);font-weight:600;font-size:calc(var(--elx-size) - 1px);text-decoration:none;white-space:nowrap;transition:opacity .15s,transform .15s}
.elx-btn:hover:not(:disabled){opacity:.88}
.elx-btn:active:not(:disabled){transform:scale(.98)}
.elx-btn:disabled{opacity:.55}
.elx-btn.is-added{opacity:1;background:var(--elx-success);border-color:var(--elx-success);color:#fff}
.elx-btn--secondary{background:transparent;color:var(--elx-text);border-color:var(--elx-text)}
.elx-btn--text{background:transparent;border-color:transparent;color:var(--elx-text);text-decoration:underline}
.elx-btn--block{display:flex;width:100%;min-height:46px}
.elx-btn--plus,.elx-btn--bag{width:40px;padding:0}
.elx-btn::after{content:"";position:absolute;inset:-4px}
.elx-spinner{width:16px;height:16px;border:2px solid currentColor;border-right-color:transparent;border-radius:50%;animation:elx-spin .7s linear infinite}
@keyframes elx-spin{to{transform:rotate(360deg)}}
.elx-toggle{display:flex;align-items:center;gap:8px;width:100%;min-height:44px;padding:0;border:0;background:none;font-weight:500;text-align:left}
.elx-toggle>span{flex:1}
.elx-switch,.elx-check{flex:none;position:relative;margin:0;cursor:pointer;-webkit-appearance:none;appearance:none}
.elx-switch{width:42px;height:24px;border-radius:999px;background:var(--elx-border);transition:background .2s}
.elx-switch::after{content:"";position:absolute;top:3px;left:3px;width:18px;height:18px;border-radius:50%;background:#fff;box-shadow:0 1px 2px rgba(0,0,0,.25);transition:transform .2s}
.elx-switch:checked{background:var(--elx-accent)}
.elx-switch:checked::after{transform:translateX(18px)}
.elx-check{width:22px;height:22px;border:1.5px solid var(--elx-muted);border-radius:6px;background:var(--elx-bg)}
.elx-check:checked{border-color:var(--elx-accent);background:var(--elx-accent) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='white' stroke-width='3'%3E%3Cpath d='M5 12.5l4.5 4.5L19 7.5'/%3E%3C/svg%3E") center/14px no-repeat}
.elx-switch:disabled,.elx-check:disabled{opacity:.5}
.elx-ann{position:relative;display:flex;justify-content:center;gap:16px;min-height:20px;overflow:hidden;font-size:calc(var(--elx-size) - 1px);text-align:center}
.elx-ann__item{display:inline-flex;align-items:center;justify-content:center;gap:6px}
.elx-ann--rotate .elx-ann__item{position:absolute;inset:0;opacity:0;transform:translateY(6px);transition:opacity .35s,transform .35s}
.elx-ann--rotate .elx-ann__item.is-active{position:relative;opacity:1;transform:none}
.elx-ann--still{flex-wrap:wrap;gap:4px 16px}
.elx-ann--ticker{justify-content:flex-start}
.elx-ann__track{display:flex;flex:none;gap:32px;padding-right:32px;white-space:nowrap;animation:elx-ticker 20s linear infinite}
.elx-ann__track .elx-ann__item{flex:none}
@keyframes elx-ticker{to{transform:translateX(-50%)}}
.elx-rw__text{margin-bottom:8px;font-size:calc(var(--elx-size) - 1px);text-align:center}
.elx-rw__bar{position:relative}
.elx-rw__bar.has-ms{margin:10px 12px 0}
.elx-rw__track{position:relative;width:100%;overflow:hidden;border-radius:999px}
.elx-rw__fill{height:100%;border-radius:inherit;transition:width .5s ease}
.elx-rw__ms{position:absolute;top:50%;display:flex;align-items:center;justify-content:center;width:26px;height:26px;margin:-13px 0 0 -13px;border-radius:50%;background:var(--elx-bg);border:1.5px solid var(--elx-border);color:var(--elx-muted)}
.elx-rw__ms.is-done{color:var(--elx-accent-text);background:var(--elx-accent);border-color:var(--elx-accent)}
.elx-rw__ms--outline.is-done{background:var(--elx-bg);color:var(--elx-accent)}
.elx-rw__ms--plain{border-color:transparent;background:transparent}
.elx-rw__ms--plain.is-done{background:transparent;color:var(--elx-accent)}
.elx-rw__labels{position:relative;height:18px;margin:8px 12px 0;font-size:11px;color:var(--elx-muted)}
.elx-rw__labels .elx-rw__label{position:absolute;transform:translateX(-50%);white-space:nowrap}
.elx-rw__labels .elx-rw__label:last-child{transform:translateX(-90%)}
.elx-rw__label.is-done{color:var(--elx-text);font-weight:500}
.elx-rw__steps{display:flex;gap:6px}
.elx-rw__step{flex:1;min-width:0}
.elx-rw__step .elx-rw__label{display:flex;align-items:center;gap:4px;margin-top:6px;font-size:11px;color:var(--elx-muted)}
.elx-rw__step.is-done .elx-rw__label{color:var(--elx-text)}
.elx-rw__note{margin-top:8px;font-size:12px;color:var(--elx-muted);text-align:center}
.elx-rw__gifts{margin-top:12px;text-align:left}
.elx-rw__gifts-title{margin:0 0 8px;font-weight:600;font-size:calc(var(--elx-size) - 1px)}
.elx-rw__gifts .elx-select{margin-top:6px}
.elx-lines{display:flex;flex-direction:column}
.elx-line{display:flex;gap:12px;padding:12px 0;transition:opacity .2s}
.elx-line:first-child{padding-top:0}
.elx-line.has-divider+.elx-line{border-top:1px solid var(--elx-border)}
.elx-line.is-busy{opacity:.6}
.elx-line__media{flex:none;display:block;overflow:hidden;border-radius:var(--elx-image-radius);background:var(--elx-image-bg)}
.elx-line__img,.elx-card__img,.elx-addon__img{display:block;width:100%;height:100%;object-fit:cover}
.elx-img--empty{display:block;width:100%;height:100%;min-height:40px;background:var(--elx-image-bg)}
.elx-line__info{flex:1;min-width:0;display:flex;flex-direction:column;gap:6px}
.elx-line__top{display:flex;gap:10px;justify-content:space-between}
.elx-line__text{min-width:0}
.elx-line__vendor{color:var(--elx-muted);font-size:11px;text-transform:uppercase;letter-spacing:.04em}
.elx-line__title{display:block;font-weight:500;text-decoration:none;overflow-wrap:anywhere}
.elx-line__title:hover{text-decoration:underline}
.elx-line__variant,.elx-line__prop,.elx-line__unit{margin-top:2px;color:var(--elx-muted);font-size:calc(var(--elx-size) - 1px)}
.elx-giftgone{margin:0 0 8px;padding:8px 10px;border:1px solid var(--elx-border);border-radius:8px;color:var(--elx-text)}
.elx-line__disc{display:flex;align-items:center;gap:4px;margin-top:2px;color:var(--elx-success);font-size:12px}
.elx-line__price{flex:none;display:flex;flex-direction:column;align-items:flex-end;text-align:right}
.elx-line__controls{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.elx-line__controls .elx-line__price{margin-left:auto;flex-direction:row;gap:6px;align-items:baseline}
.elx-pill{display:inline-flex;align-items:center;margin-top:4px;padding:2px 8px;border-radius:999px;background:color-mix(in srgb,var(--elx-success) 12%,transparent);color:var(--elx-success);font-size:11px;font-weight:600}
.elx-line__stock{margin-top:4px;color:var(--elx-sale);font-size:12px;font-weight:500}
.elx-ok{color:var(--elx-success);font-weight:600}
.elx-checkout__chip{display:inline-flex;align-items:center;padding:2px 8px;border-radius:999px;background:rgba(255,255,255,.18);font-size:12px;font-weight:600}
.elx-badge{display:inline-block;margin-top:4px;padding:2px 8px;border-radius:999px;background:color-mix(in srgb,var(--elx-sale) 12%,transparent);color:var(--elx-sale);font-size:11px;font-weight:600}
.elx-qty{display:inline-flex;align-items:center;border:1px solid var(--elx-border);border-radius:var(--elx-button-radius)}
.elx-qty__btn{position:relative;display:inline-flex;align-items:center;justify-content:center;width:34px;height:34px;padding:0;border:0;background:none;color:var(--elx-text)}
.elx-qty__btn::after{content:"";position:absolute;inset:-5px -2px}
.elx-qty__btn:disabled{opacity:.4}
.elx-qty__value{min-width:26px;text-align:center;font-variant-numeric:tabular-nums;font-weight:500}
.elx-qty--pill{border-radius:999px}
.elx-qty--boxed{gap:4px;border:0}
.elx-qty--boxed .elx-qty__btn{border:1px solid var(--elx-border);border-radius:var(--elx-button-radius);background:var(--elx-surface)}
.elx-qty--minimal{border:0}
.elx-qty--minimal .elx-qty__btn{width:30px}
.elx-remove{display:inline-flex;align-items:center;justify-content:center;min-width:36px;min-height:36px;padding:0;border:0;background:none;color:var(--elx-muted)}
.elx-remove:hover{color:var(--elx-text)}
.elx-remove--text{min-width:0;text-decoration:underline;font-size:calc(var(--elx-size) - 2px)}
.elx-sub{display:flex;align-items:center;gap:8px;font-size:calc(var(--elx-size) - 1px);cursor:pointer}
.elx-sub .elx-switch{width:36px;height:20px}
.elx-sub .elx-switch::after{width:14px;height:14px}
.elx-sub .elx-switch:checked::after{transform:translateX(16px)}
.elx-cards{display:flex;flex-direction:column;gap:10px}
.elx-cards--grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}
.elx-cards--carousel{flex-direction:row;overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none;margin:0 calc(var(--elx-pad) * -1);padding:0 var(--elx-pad);scroll-padding:0 var(--elx-pad)}
.elx-cards--carousel::-webkit-scrollbar{display:none}
.elx-cards--carousel>.elx-card{flex:0 0 82%;scroll-snap-align:start}
.elx-cards--carousel>.elx-card--stack{flex-basis:44%}
.elx-nav{display:flex;gap:6px}
.elx-nav__btn{display:inline-flex;align-items:center;justify-content:center;width:32px;height:32px;padding:0;border:1px solid var(--elx-border);border-radius:50%;background:var(--elx-bg)}
.elx-nav__btn:disabled{opacity:.35}
.elx-card{display:flex;align-items:center;gap:10px;min-width:0;padding:10px;border-radius:var(--elx-radius);background:var(--elx-surface)}
.elx-card--stack{flex-direction:column;align-items:stretch;text-align:left}
.elx-card .elx-card__img,.elx-card .elx-img--empty{width:64px;height:64px;border-radius:var(--elx-image-radius);background:var(--elx-image-bg)}
.elx-card__media{flex:none;display:block}
.elx-card--stack .elx-card__img,.elx-card--stack .elx-img--empty{width:100%;height:auto;aspect-ratio:1}
.elx-card__info{flex:1;min-width:0}
.elx-card__title{display:block;overflow:hidden;font-weight:500;text-decoration:none;text-overflow:ellipsis;white-space:nowrap}
.elx-card--stack .elx-card__title{white-space:normal;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.elx-card__price{margin-top:2px;font-size:calc(var(--elx-size) - 1px)}
.elx-card__action{flex:none}
.elx-card--stack .elx-btn{width:100%}
.elx-card.is-locked{opacity:.6}
.elx-card.is-chosen{box-shadow:inset 0 0 0 1.5px var(--elx-success)}
.elx-soldout{color:var(--elx-muted);font-size:12px}
.elx-gift__locked{display:flex;align-items:center;gap:6px;margin:-4px 0 10px;font-size:calc(var(--elx-size) - 1px)}
.elx-addon{display:flex;align-items:center;gap:12px;padding:12px;border:1px solid var(--elx-border);border-radius:var(--elx-radius)}
.elx-addon.is-on{border-color:var(--elx-accent)}
.elx-addon__icon{display:flex;align-items:center;justify-content:center;width:40px;height:40px;flex:none;border-radius:50%;background:var(--elx-surface);color:var(--elx-accent)}
.elx-addon__img{width:44px;height:44px;flex:none;border-radius:var(--elx-image-radius)}
.elx-addon__text{flex:1;min-width:0;display:flex;flex-direction:column}
.elx-addon__title{font-weight:500}
.elx-addon__price{color:var(--elx-muted);font-weight:400}
.elx-addon__sub{color:var(--elx-muted);font-size:calc(var(--elx-size) - 1px)}
.elx-dc__form{display:flex;gap:8px;margin-top:4px}
.elx-dc__form .elx-input{flex:1;min-width:0}
.elx-dc__form .elx-btn{min-height:44px}
.elx-dc__form--inline{align-items:center}
.elx-dc__inline-label{flex:none;font-weight:500}
.elx-chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}
.elx-chip{display:inline-flex;align-items:center;gap:6px;padding:2px 2px 2px 10px;border-radius:999px;background:var(--elx-surface);font-size:12px;font-weight:600}
.elx-chip__x{display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;padding:0;border:0;border-radius:50%;background:none}
.elx-savings{color:var(--elx-success);text-align:center}
.elx-savings__amount{font-weight:700}
.elx-tot{display:flex;flex-direction:column;gap:4px}
.elx-tot__row{display:flex;justify-content:space-between;gap:12px}
.elx-tot__row.is-sale>span:last-child{color:var(--elx-success)}
.elx-tot__row.is-total{font-weight:700;font-size:calc(var(--elx-size) + 2px)}
.elx-tot__note{margin-top:4px;color:var(--elx-muted);font-size:12px;text-align:center}
.elx-checkout{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;padding:0 18px;border:0;border-radius:var(--elx-button-radius);background:var(--elx-accent);color:var(--elx-accent-text);font-weight:600;font-size:calc(var(--elx-size) + 1px);letter-spacing:.01em;transition:opacity .15s,transform .15s}
.elx-checkout:hover{opacity:.9}
.elx-checkout:active{transform:scale(.99)}
.elx-checkout.is-split{justify-content:space-between}
.elx-checkout.is-split .elx-btn__label{flex:1;text-align:left}
.elx-or{display:flex;align-items:center;gap:10px;color:var(--elx-muted);font-size:12px}
.elx-or::before,.elx-or::after{content:"";flex:1;border-top:1px solid var(--elx-border)}
.elx-express{display:block;margin-top:8px}
.elx-express--mock{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.elx-xb{display:flex;align-items:center;justify-content:center;height:42px;border-radius:var(--elx-button-radius);font:600 14px/1 -apple-system,sans-serif;color:#fff}
.elx-xb--shop{background:#5a31f4}
.elx-xb--pp{background:#ffc439;color:#003087;font-style:italic}
.elx-xb--gp{background:#000}
.elx-pay{display:flex;flex-wrap:wrap;gap:6px}
.elx-pay li{display:flex}
.elx-pay svg{display:block;width:auto;height:var(--elx-pay)}
.elx-pay.is-gray svg{filter:grayscale(1)}
.elx-trust{display:flex;gap:10px}
.elx-trust--row,.elx-trust--columns{justify-content:space-around;text-align:center}
.elx-trust--row .elx-trust__item,.elx-trust--columns .elx-trust__item{flex:1;flex-direction:column;align-items:center}
.elx-trust--columns .elx-trust__item{padding:10px 6px;border-radius:var(--elx-radius);background:var(--elx-surface)}
.elx-trust--list{flex-direction:column}
.elx-trust--inline{flex-wrap:wrap;justify-content:center;gap:4px 14px;font-size:12px}
.elx-trust.has-dividers .elx-trust__item+.elx-trust__item{border-left:1px solid var(--elx-border)}
.elx-trust--list.has-dividers .elx-trust__item+.elx-trust__item{border-left:0;border-top:1px solid var(--elx-border);padding-top:10px}
.elx-trust__item{display:flex;align-items:flex-start;gap:8px;min-width:0}
.elx-trust--inline .elx-trust__item{align-items:center;gap:5px}
.elx-trust__icon{display:flex;color:var(--elx-accent)}
.elx-trust--inline .elx-trust__icon svg{width:16px;height:16px}
.elx-trust__text{display:flex;flex-direction:column;min-width:0}
.elx-trust__title{font-size:calc(var(--elx-size) - 1px);font-weight:500}
.elx-trust--row .elx-trust__title,.elx-trust--columns .elx-trust__title{font-size:12px}
.elx-trust__sub{color:var(--elx-muted);font-size:12px}
.elx-banner{display:flex;align-items:center;gap:12px;overflow:hidden;padding:14px;border-radius:var(--elx-radius);background:var(--elx-surface)}
.elx-banner--left{flex-direction:row-reverse}
.elx-banner .elx-banner__img{flex:none;width:96px;height:96px;object-fit:cover;border-radius:var(--elx-image-radius)}
.elx-banner--background{position:relative;min-height:150px;color:#fff}
.elx-banner--background .elx-banner__img{position:absolute;inset:0;width:100%;height:100%;border-radius:0}
.elx-banner--background .elx-banner__text{position:relative;text-shadow:0 1px 8px rgba(0,0,0,.35)}
.elx-banner--background::after{content:"";position:absolute;inset:0;background:linear-gradient(transparent,rgba(0,0,0,.45))}
.elx-banner--background .elx-banner__text{z-index:1;align-self:flex-end}
.elx-banner__text{flex:1;min-width:0;display:flex;flex-direction:column;align-items:flex-start;gap:4px}
.elx-banner__title{font-weight:600;font-size:calc(var(--elx-size) + 1px)}
.elx-banner__sub{font-size:calc(var(--elx-size) - 1px);opacity:.85}
.elx-banner__cta{margin-top:6px;min-height:36px}
.elx-banner--background .elx-banner__cta{color:#fff;border-color:#fff}
.elx-notice{display:flex;align-items:center;gap:8px;flex-wrap:wrap;color:var(--elx-muted);font-size:calc(var(--elx-size) - 1px)}
.elx-notice>span{flex:1;min-width:0}
.elx-countdown{display:flex;align-items:center;justify-content:center;gap:6px;padding:8px 12px;border-radius:var(--elx-radius);background:var(--elx-surface);font-size:calc(var(--elx-size) - 1px)}
.elx-time{font-weight:700;font-variant-numeric:tabular-nums}
.elx-text--heading{font-family:var(--elx-heading-font);font-size:calc(var(--elx-size) + 4px);font-weight:600;line-height:1.25}
.elx-text--small{color:var(--elx-muted);font-size:calc(var(--elx-size) - 2px)}
.elx-image{display:block;overflow:hidden}
.elx-image__img{display:block;width:100%;height:100%;object-fit:cover}
.elx-divider{margin:0;border:0;border-top:1px solid var(--elx-border)}
.elx-pop{position:absolute;inset:0;z-index:5;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(0,0,0,.35)}
.elx-pop__card{position:relative;max-width:100%;max-height:80%;overflow:auto;padding:24px 20px 20px;border-radius:var(--elx-radius);background:var(--elx-bg);box-shadow:0 10px 40px rgba(0,0,0,.25)}
.elx-pop__close{position:absolute;top:6px;right:8px;margin:0}
.elx-added-slot{display:none}
.elx.is-popup .elx-drawer{display:none}
.elx.is-popup .elx-added-slot{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:20px;pointer-events:none}
.elx-added{width:min(440px,100%);max-height:90%;overflow:auto;padding:18px 20px 16px;border-radius:calc(var(--elx-radius) + 4px);background:var(--elx-bg);box-shadow:0 20px 60px rgba(0,0,0,.25);pointer-events:auto;outline:0;opacity:0;transform:translateY(12px) scale(.98);transition:opacity .25s ease,transform .25s ease}
.elx.is-open.is-popup .elx-added{opacity:1;transform:none}
.elx-added__head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:12px}
.elx-added__title{display:flex;align-items:center;gap:8px;font-weight:600;font-size:calc(var(--elx-size) + 2px)}
.elx-added__title .elx-icon{color:var(--elx-success)}
.elx-added__lines{display:flex;flex-direction:column;gap:10px;margin-bottom:16px}
.elx-added__line{display:flex;align-items:center;gap:12px}
.elx-added__img,.elx-added__line .elx-img--empty{flex:none;width:64px;height:64px;object-fit:cover;border-radius:var(--elx-image-radius);background:var(--elx-image-bg)}
.elx-added__info{flex:1;min-width:0}
.elx-added__actions{display:flex;flex-direction:column;align-items:center;gap:8px}
.elx-added__actions .elx-btn{min-height:50px;font-size:var(--elx-size)}
@media (prefers-reduced-motion:reduce){.elx-added{transition:none}}
.elx-b{transition:outline-color .12s}
.elx--select [data-elx-block]{cursor:pointer}
.elx--select .elx-b:hover,.elx--select .elx-header:hover{outline:1.5px dashed #005bd3;outline-offset:-1.5px}
.elx--select [data-elx-part]:hover{outline:1.5px solid #005bd3;outline-offset:1px}
.elx .is-selected{outline:2px dashed #005bd3!important;outline-offset:-2px}
.elx-placeholder{display:flex;align-items:center;justify-content:center;min-height:64px;border:1px dashed var(--elx-border);border-radius:var(--elx-radius);color:var(--elx-muted);font-size:12px;text-align:center}
`;

/** Token CSS variables (one "--name:value" per entry). */
function tokenVars(t: CartDesign["tokens"], b: CartDesign["behavior"]): string[] {
  const font = t.font === "display" && t.fontCustom ? t.fontCustom.replace(/[^a-zA-Z0-9 ,"'-]/g, "") : FONTS[t.font] ?? "inherit";
  const clean = (stack: string) => stack.replace(/[^a-zA-Z0-9 ,"'-]/g, "");
  const heading = t.headingFontCustom?.trim() ? clean(t.headingFontCustom) : t.headingFont ? FONTS[t.headingFont] ?? font : font;
  return [
    `--elx-font:${font}`,
    `--elx-heading-font:${heading}`,
    `--elx-size:${clamp(t.baseSize, 12, 20, 14)}px`,
    `--elx-text:${cssValue(t.text) || "#1a1a1a"}`,
    `--elx-muted:${cssValue(t.muted) || "#6b6b6b"}`,
    `--elx-bg:${cssValue(t.background) || "#fff"}`,
    `--elx-surface:${cssValue(t.surface) || "#f6f6f6"}`,
    `--elx-border:${cssValue(t.border) || "#e6e6e6"}`,
    `--elx-accent:${cssValue(t.accent) || "#1a1a1a"}`,
    `--elx-accent-text:${cssValue(t.accentText) || "#fff"}`,
    `--elx-sale:${cssValue(t.sale) || "#c4302b"}`,
    `--elx-success:${cssValue(t.success) || "#1f7a4d"}`,
    `--elx-radius:${clamp(t.radius, 0, 40, 10)}px`,
    `--elx-button-radius:${clamp(t.buttonRadius, 0, 40, 8)}px`,
    `--elx-image-radius:${clamp(t.imageRadius, 0, 40, 8)}px`,
    `--elx-image-bg:${cssValue(t.imageBackground) || "transparent"}`,
    `--elx-width:${clamp(b.width, 300, 720, 420)}px`,
    `--elx-overlay:${cssValue(b.overlay) || "rgba(0,0,0,.45)"}`,
    `--elx-blur:${clamp(b.overlayBlur, 0, 20, 0)}px`,
  ];
}

/** The design's tokens as CSS variables on `.elx`, plus the phone values that differ. */
export function tokenCss(design: CartDesign): string {
  const vars = tokenVars(design.tokens, design.behavior);
  const phoneTokens = design.phone?.tokens;
  const phone = phoneTokens ? tokenVars({ ...design.tokens, ...phoneTokens }, design.behavior).filter((line) => !vars.includes(line)) : [];
  return `.elx{${vars.join(";")}}${phone.length ? `.elx[data-device=phone]{${phone.join(";")}}` : ""}`;
}

/** Everything the shadow root needs: base, canvas, tokens, then the merchant's CSS. */
export function drawerCss(design: CartDesign): string {
  return BASE_CSS + CANVAS_CSS + tokenCss(design) + cleanCartCss(design.customCss);
}
