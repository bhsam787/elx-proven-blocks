/**
 * Widget CSS (injected once per document or shadow root). Everything is
 * scoped under `.elx-bd`; the look comes from custom properties set from
 * `BundleDesign` (designVars). Neutral, theme-friendly defaults: the theme's
 * font and text colour, hairline borders mixed from the text colour, the
 * accent defaulting to the text colour. Layout by container queries (the
 * widget sits in a 350–560 px buy box or full width). Logical properties
 * keep it RTL-safe.
 */
export const CSS = `
.elx-bd{--elx-r:12px;--elx-ease:cubic-bezier(.2,.7,.2,1);--elx-save:#0f7a45;--elx-gap:8px;container-type:inline-size;display:block;margin:16px 0;color:var(--elx-text,inherit);font:inherit;line-height:1.4;text-align:start;-webkit-tap-highlight-color:transparent}
.elx-bd:empty,.elx-bd[hidden]{display:none}
.elx-bd *,.elx-bd *::before,.elx-bd *::after{box-sizing:border-box}
.elx-bd p{margin:0}
.elx-bd.has-bg{background:var(--elx-bg);padding:16px;border-radius:calc(var(--elx-r) + 4px)}
.elx-bd__w{display:flex;flex-direction:column;gap:var(--elx-gap)}
.elx-bd__head{display:flex;flex-direction:column;gap:3px;margin-block-end:8px}
.elx-bd__title{font-weight:700;font-size:1.08em;line-height:1.25;letter-spacing:-.01em;display:flex;align-items:center;gap:10px}
.elx-bd__subhead{font-size:.88em;opacity:.7}
.elx-bd__sr{position:absolute!important;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0}
.elx-bd__in{position:absolute;opacity:0;width:1px;height:1px;margin:0;pointer-events:none}
.elx-bd__muted{opacity:.65;font-weight:400}
.elx-bd__label{font-size:.85em;font-weight:600;margin:4px 0 2px}

/* tiers */
.elx-bd__tiers{border:0;margin:0;padding:0;min-width:0;display:flex;flex-direction:column;gap:var(--elx-gap)}
.elx-bd__opt{position:relative;display:grid;grid-template-columns:auto auto minmax(0,1fr) auto;align-items:center;gap:12px;padding:12px 14px;margin:0;border:1px solid rgba(127,127,127,.28);border-color:var(--elx-line,color-mix(in srgb,currentColor 15%,transparent));border-radius:var(--elx-r);background:var(--elx-card,transparent);cursor:pointer;transition:border-color .2s var(--elx-ease),box-shadow .2s var(--elx-ease),background-color .2s var(--elx-ease),transform .2s var(--elx-ease);font-size:1em;font-weight:400;text-transform:none;letter-spacing:normal;min-height:0}
.elx-bd__opt:hover{border-color:color-mix(in srgb,var(--elx-accent) 45%,transparent);box-shadow:0 2px 10px -4px rgba(0,0,0,.12)}
.elx-bd__opt.is-on{border-color:var(--elx-accent);box-shadow:inset 0 0 0 1px var(--elx-accent),0 6px 18px -10px color-mix(in srgb,var(--elx-accent) 60%,transparent);background:var(--elx-sel,var(--elx-card,transparent));background:var(--elx-sel,color-mix(in srgb,var(--elx-accent) 6%,var(--elx-card,transparent)))}
.elx-bd__opt:has(.elx-bd__in:focus-visible){outline:2px solid var(--elx-accent);outline-offset:3px}
.elx-bd__dot{position:relative;width:20px;height:20px;border-radius:50%;border:1.5px solid color-mix(in srgb,currentColor 38%,transparent);flex:none;display:grid;place-items:center;transition:border-color .2s var(--elx-ease)}
.elx-bd__dot::after{content:"";width:10px;height:10px;border-radius:50%;background:var(--elx-accent);transform:scale(0);transition:transform .2s var(--elx-ease)}
.elx-bd__opt.is-on .elx-bd__dot{border:2px solid var(--elx-accent)}
.elx-bd__opt.is-on .elx-bd__dot::after{transform:scale(1)}
.elx-bd__img{display:block;width:44px;height:44px;object-fit:cover;border-radius:calc(var(--elx-r) * .65);background:rgba(127,127,127,.08);box-shadow:inset 0 0 0 1px rgba(0,0,0,.04);flex:none;max-width:none}
.elx-bd__opt:not(:has(.elx-bd__img)){grid-template-columns:auto minmax(0,1fr) auto}
.elx-bd__body{display:flex;flex-direction:column;gap:2px;min-width:0}
.elx-bd__name{font-weight:600;line-height:1.3;overflow-wrap:anywhere}
.elx-bd__sub{font-size:.85em;opacity:.72;line-height:1.35}
.elx-bd__price{display:flex;flex-direction:column;align-items:flex-end;gap:1px;text-align:end;white-space:nowrap}
.elx-bd__now{font-weight:700;font-size:1.05em;letter-spacing:-.01em}
.elx-bd__was{font-size:.82em;opacity:.55;text-decoration:line-through}
.elx-bd__save{display:inline-block;margin-block-start:2px;font-size:.76em;font-weight:700;line-height:1.2;padding:3px 8px;border-radius:999px;font-variant-numeric:tabular-nums;color:var(--elx-save);background:rgba(15,122,69,.1);background:color-mix(in srgb,var(--elx-save) 13%,transparent);white-space:nowrap}
.elx-bd__up{font-size:.78em;opacity:.7;white-space:nowrap}
.elx-bd__badge{position:absolute;inset-block-start:-10px;inset-inline-start:14px;font-size:.68em;font-weight:700;line-height:1;padding:5px 9px;border-radius:999px;background:var(--elx-accent);color:var(--elx-on,#fff);white-space:nowrap;letter-spacing:.04em;text-transform:uppercase;box-shadow:0 2px 6px -2px rgba(0,0,0,.25)}
.elx-bd__chips{display:flex;flex-wrap:wrap;gap:4px;margin-block-start:3px}
.elx-bd__chip{display:inline-flex;align-items:center;gap:4px;font-size:.75em;font-weight:500;line-height:1.2;padding:3px 8px;border-radius:999px;background:rgba(127,127,127,.1);background:color-mix(in srgb,currentColor 7%,transparent)}
.elx-bd__chip.is-gift{color:var(--elx-save);background:color-mix(in srgb,var(--elx-save) 11%,transparent);font-weight:600}
.elx-bd__chip.is-info{align-self:flex-start}

/* layouts: cards (default) / list / grid / compact */
.elx-bd__w[data-layout=cards] .elx-bd__opt{padding:14px 16px}
.elx-bd__w[data-layout=cards] .elx-bd__img{width:56px;height:56px}
.elx-bd__w[data-layout=cards] .elx-bd__opt.has-badge{margin-block-start:6px}
.elx-bd__w[data-layout=list] .elx-bd__tiers{gap:6px}
.elx-bd__w[data-layout=list] .elx-bd__opt{padding:10px 12px}
.elx-bd__w[data-layout=list] .elx-bd__badge,.elx-bd__w[data-layout=compact] .elx-bd__badge{position:static;align-self:flex-start;margin-block-start:2px;background:color-mix(in srgb,var(--elx-accent) 12%,transparent);color:var(--elx-text,inherit);box-shadow:none;letter-spacing:.03em}
.elx-bd__w[data-layout=list] .elx-bd__body{flex-direction:row;flex-wrap:wrap;align-items:center;column-gap:8px}
.elx-bd__w[data-layout=list] .elx-bd__sub,.elx-bd__w[data-layout=list] .elx-bd__chips{flex-basis:100%}
.elx-bd__w[data-layout=grid] .elx-bd__tiers{display:grid;grid-template-columns:repeat(auto-fit,minmax(118px,1fr));gap:10px;padding-block-start:8px}
.elx-bd__w[data-layout=grid] .elx-bd__opt{grid-template-columns:minmax(0,1fr);align-content:start;justify-items:center;text-align:center;gap:6px;padding:18px 10px 12px}
.elx-bd__w[data-layout=grid] .elx-bd__dot{position:absolute;inset-block-start:10px;inset-inline-end:10px;width:18px;height:18px}
.elx-bd__w[data-layout=grid] .elx-bd__dot::after{width:8px;height:8px}
.elx-bd__w[data-layout=grid] .elx-bd__img{width:76px;height:76px}
.elx-bd__w[data-layout=grid] .elx-bd__body{align-items:center}
.elx-bd__w[data-layout=grid] .elx-bd__price{align-items:center;text-align:center}
.elx-bd__w[data-layout=grid] .elx-bd__badge{inset-inline-start:50%;transform:translateX(-50%)}
[dir=rtl] .elx-bd__w[data-layout=grid] .elx-bd__badge{transform:translateX(50%)}
.elx-bd__w[data-layout=grid] .elx-bd__chips{justify-content:center}
.elx-bd__w[data-layout=compact] .elx-bd__tiers{flex-direction:row;flex-wrap:wrap;gap:6px}
.elx-bd__w[data-layout=compact] .elx-bd__opt{flex:1 1 92px;grid-template-columns:minmax(0,1fr);gap:2px;padding:9px 10px;text-align:center;justify-items:center;border-radius:calc(var(--elx-r) * .8)}
.elx-bd__w[data-layout=compact] .elx-bd__dot,.elx-bd__w[data-layout=compact] .elx-bd__img,.elx-bd__w[data-layout=compact] .elx-bd__sub,.elx-bd__w[data-layout=compact] .elx-bd__chips,.elx-bd__w[data-layout=compact] .elx-bd__was{display:none}
.elx-bd__w[data-layout=compact] .elx-bd__body,.elx-bd__w[data-layout=compact] .elx-bd__price{align-items:center;text-align:center}
.elx-bd__w[data-layout=compact] .elx-bd__badge{align-self:center;font-size:.68em;padding:2px 6px}
.elx-bd__w[data-layout=compact] .elx-bd__now{font-weight:500;font-size:.9em;opacity:.8}
.elx-bd__w[data-layout=compact] .elx-bd__opt.is-on .elx-bd__now{opacity:1;font-weight:700}
@container (max-width:340px){
.elx-bd__w[data-layout=grid] .elx-bd__tiers{display:flex}
.elx-bd__w[data-layout=grid] .elx-bd__opt{grid-template-columns:auto minmax(0,1fr) auto;align-content:center;justify-items:stretch;text-align:start;padding:12px}
.elx-bd__w[data-layout=grid] .elx-bd__img{display:none}
.elx-bd__w[data-layout=grid] .elx-bd__dot{position:static}
.elx-bd__w[data-layout=grid] .elx-bd__body{align-items:flex-start}
.elx-bd__w[data-layout=grid] .elx-bd__price{align-items:flex-end;text-align:end}
.elx-bd__w[data-layout=grid] .elx-bd__badge{inset-inline-start:14px;transform:none}
.elx-bd__opt{gap:10px;padding:11px 12px}
.elx-bd__w[data-layout=cards] .elx-bd__img{width:44px;height:44px}
}

/* per-unit variants, fields */
.elx-bd__units{display:flex;flex-direction:column;gap:8px;padding:12px 14px;border-radius:var(--elx-r);background:rgba(127,127,127,.06);background:color-mix(in srgb,currentColor 3.5%,transparent)}
.elx-bd__units .elx-bd__label{margin:0}
.elx-bd__ugrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:8px}
.elx-bd__field{display:flex;flex-direction:column;gap:3px;min-width:0;margin:0;font-size:1em}
.elx-bd__field.is-wide{grid-column:1/-1}
.elx-bd__flabel{font-size:.76em;font-weight:500;opacity:.68}
.elx-bd select.elx-bd__select{appearance:none;-webkit-appearance:none;display:block;width:100%;max-width:100%;min-height:38px;margin:0;padding:6px 30px 6px 11px;font:inherit;font-size:.88em;line-height:1.3;color:inherit;background-color:var(--elx-card,transparent);background-image:linear-gradient(45deg,transparent 50%,currentColor 50%),linear-gradient(135deg,currentColor 50%,transparent 50%);background-position:calc(100% - 15px) 52%,calc(100% - 10px) 52%;background-size:5px 5px;background-repeat:no-repeat;border:1px solid rgba(127,127,127,.4);border-color:var(--elx-line,color-mix(in srgb,currentColor 24%,transparent));border-radius:calc(var(--elx-r) * .65);box-shadow:none;cursor:pointer;text-overflow:ellipsis;transition:border-color .15s}
.elx-bd select.elx-bd__select:hover{border-color:color-mix(in srgb,currentColor 45%,transparent)}
[dir=rtl] .elx-bd select.elx-bd__select{padding:6px 10px 6px 30px;background-position:10px 52%,15px 52%}
.elx-bd select.elx-bd__select:focus-visible{outline:2px solid var(--elx-accent);outline-offset:1px}
.elx-bd select.elx-bd__select option{color:#111;background:#fff}

/* rows: set items + add-ons */
.elx-bd__rows,.elx-bd__addons{display:flex;flex-direction:column;gap:0;border:1px solid rgba(127,127,127,.28);border-color:var(--elx-line,color-mix(in srgb,currentColor 15%,transparent));border-radius:var(--elx-r);background:var(--elx-card,transparent);overflow:hidden}
.elx-bd__addons{gap:0}
.elx-bd__addons .elx-bd__label{padding:12px 14px 0;margin:0}
.elx-bd__row{display:grid;grid-template-columns:auto auto minmax(0,1fr) auto;align-items:center;gap:12px;padding:12px 14px;transition:background-color .2s var(--elx-ease)}
.elx-bd__rows .elx-bd__row.is-on{background:color-mix(in srgb,var(--elx-accent) 3%,transparent)}
.elx-bd__row+.elx-bd__row{border-block-start:1px solid rgba(127,127,127,.2);border-block-start-color:var(--elx-line,color-mix(in srgb,currentColor 12%,transparent))}
.elx-bd__row:not(:has(.elx-bd__img)){grid-template-columns:auto minmax(0,1fr) auto}
.elx-bd__rows .elx-bd__row:not(.is-on) .elx-bd__img,.elx-bd__rows .elx-bd__row:not(.is-on) .elx-bd__body,.elx-bd__rows .elx-bd__row:not(.is-on) .elx-bd__price{opacity:.45;transition:opacity .2s}
.elx-bd__row .elx-bd__select{margin-block-start:4px;max-width:220px}
.elx-bd__row .elx-bd__img{width:52px;height:52px}
.elx-bd__addons .elx-bd__row .elx-bd__img{width:44px;height:44px}
.elx-bd__check{position:relative;display:inline-flex;margin:0;cursor:pointer;padding:2px}
.elx-bd__check.is-fixed{cursor:default}
.elx-bd__box{width:20px;height:20px;border-radius:6px;border:1.5px solid color-mix(in srgb,currentColor 60%,transparent);opacity:.7;display:grid;place-items:center;transition:background-color .15s,opacity .15s}
.elx-bd__in:checked+.elx-bd__box,.elx-bd__box.is-on{opacity:1;background:var(--elx-accent);border-color:var(--elx-accent)}
.elx-bd__in:checked+.elx-bd__box::after,.elx-bd__box.is-on::after{content:"";width:9px;height:5px;border:2px solid var(--elx-on,#fff);border-top:0;border-right:0;transform:translateY(-1px) rotate(-45deg)}
.elx-bd__in:focus-visible+.elx-bd__box{outline:2px solid var(--elx-accent);outline-offset:2px}
.elx-bd__in:disabled+.elx-bd__box{opacity:.25}
.elx-bd__tag{display:inline-block;font-size:.68em;font-weight:700;letter-spacing:.03em;text-transform:uppercase;padding:2px 7px;border-radius:999px;vertical-align:2px;margin-inline-end:4px;background:color-mix(in srgb,currentColor 8%,transparent)}
@container (max-width:360px){.elx-bd__row{gap:10px;padding:10px}.elx-bd__row .elx-bd__img{width:44px;height:44px}}

/* bxgy */
.elx-bd__offer{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);align-items:stretch;gap:8px}
.elx-bd__side{display:flex;align-items:center;gap:10px;padding:10px 12px;border:1px solid rgba(127,127,127,.28);border-color:var(--elx-line,color-mix(in srgb,currentColor 15%,transparent));border-radius:var(--elx-r);background:var(--elx-card,transparent);min-width:0}
.elx-bd__side.is-get{border-style:dashed;border-color:color-mix(in srgb,var(--elx-save) 70%,transparent);background:color-mix(in srgb,var(--elx-save) 7%,var(--elx-card,transparent))}
.elx-bd__side .elx-bd__img{width:48px;height:48px}
.elx-bd__k{font-weight:600;font-size:.95em;line-height:1.25}
.elx-bd__side.is-get .elx-bd__k{color:var(--elx-save)}
.elx-bd__plus{align-self:center;width:28px;height:28px;display:grid;place-items:center;border-radius:50%;font-weight:700;background:var(--elx-card,#fff);border:1px solid var(--elx-line,color-mix(in srgb,currentColor 15%,transparent));box-shadow:0 2px 6px -3px rgba(0,0,0,.2)}
.elx-bd__done{font-size:.9em;font-weight:600;color:var(--elx-save)}
@container (max-width:340px){.elx-bd__side{flex-direction:column;text-align:center;gap:6px}}

/* total + button + note */
.elx-bd__total{display:flex;align-items:center;justify-content:space-between;gap:12px;padding-block:10px 2px;margin-block-start:4px;border-block-start:1px solid rgba(127,127,127,.22);border-block-start-color:var(--elx-line,color-mix(in srgb,currentColor 14%,transparent))}
.elx-bd__tl{font-weight:600;display:flex;flex-wrap:wrap;align-items:center;gap:4px 6px}
.elx-bd__tv{display:flex;align-items:baseline;gap:8px;white-space:nowrap}
.elx-bd__tv strong{font-size:1.22em;font-weight:800;letter-spacing:-.015em;font-variant-numeric:tabular-nums}
.elx-bd .elx-bd__btn{position:relative;display:flex;align-items:center;justify-content:center;width:100%;min-height:var(--elx-b-h,50px);margin:4px 0 0;padding:13px 20px;border:var(--elx-b-bd,0);border-radius:var(--elx-b-r,var(--elx-r));background:var(--elx-b-bg,var(--elx-accent));color:var(--elx-b-fg,var(--elx-on,#fff));font:inherit;font-family:var(--elx-b-font,inherit);font-weight:var(--elx-b-w,700);font-size:var(--elx-b-fs,1em);letter-spacing:var(--elx-b-ls,.01em);line-height:1.2;text-transform:var(--elx-b-tt,none);cursor:pointer;box-shadow:var(--elx-b-sh,0 8px 20px -12px color-mix(in srgb,var(--elx-accent) 80%,transparent));transition:opacity .15s,transform .15s var(--elx-ease),box-shadow .2s var(--elx-ease)}
.elx-bd .elx-bd__btn:hover{opacity:.92;transform:translateY(-1px);box-shadow:var(--elx-b-sh,0 12px 24px -12px color-mix(in srgb,var(--elx-accent) 85%,transparent))}
.elx-bd .elx-bd__btn:active{transform:scale(.99)}
.elx-bd .elx-bd__btn:focus-visible{outline:2px solid var(--elx-accent);outline-offset:3px}
.elx-bd .elx-bd__btn:disabled{opacity:.45;cursor:not-allowed;transform:none;box-shadow:none}
.elx-bd .elx-bd__btn.is-busy span{opacity:0}
.elx-bd .elx-bd__btn.is-busy::after{content:"";position:absolute;width:18px;height:18px;border-radius:50%;border:2px solid currentColor;border-inline-end-color:transparent;animation:elx-bd-spin .7s linear infinite}
.elx-bd__sum .elx-bd__btn:disabled{opacity:1;background:color-mix(in srgb,currentColor 4%,transparent);color:inherit;border:1.5px dashed var(--elx-line,color-mix(in srgb,currentColor 35%,transparent))}
.elx-bd .elx-bd__btn.is-ready{background:var(--elx-b-bg,var(--elx-save));color:var(--elx-b-fg,#fff)}
.elx-bd__themebtn{display:flex;align-items:center;justify-content:center;min-height:46px;margin-block-start:4px;border:1.5px dashed rgba(127,127,127,.5);border-radius:var(--elx-r);font-size:.85em;opacity:.65}
.elx-bd__opt.is-off{opacity:.5;cursor:not-allowed}
.elx-bd .elx-bd__go{align-self:center;margin:2px 0 0;padding:6px 8px;min-height:0;border:0;background:transparent;color:inherit;font:inherit;font-size:.9em;font-weight:600;letter-spacing:normal;text-transform:none;text-decoration:underline;text-underline-offset:3px;box-shadow:none;cursor:pointer}
.elx-bd .elx-bd__go:focus-visible{outline:2px solid var(--elx-accent);outline-offset:2px}
.elx-bd__note{font-size:.88em;min-height:0}
.elx-bd__note:empty{display:none}
.elx-bd__note.is-ok{color:var(--elx-save);font-weight:600}
.elx-bd__note.is-err{color:#c5280c}
.elx-bd__note a{color:inherit;text-decoration:underline;margin-inline-start:4px}
@keyframes elx-bd-spin{to{transform:rotate(360deg)}}

/* box */
.elx-bd__ladder{list-style:none;margin:0;padding:0;display:flex;gap:6px;overflow-x:auto;scrollbar-width:none}
.elx-bd__ladder li{flex:1 0 auto;display:flex;flex-direction:column;align-items:center;gap:1px;padding:8px 12px;border-radius:calc(var(--elx-r) * .8);border:1px solid rgba(127,127,127,.28);border-color:var(--elx-line,color-mix(in srgb,currentColor 14%,transparent));font-size:.82em;font-weight:600;transition:border-color .2s,background-color .2s;text-align:center;background:var(--elx-card,transparent)}
.elx-bd__ladder li span{opacity:.65;font-weight:500}
.elx-bd__ladder li.is-on{border-color:var(--elx-save);background:color-mix(in srgb,var(--elx-save) 10%,var(--elx-card,transparent))}
.elx-bd__ladder li.is-on span{color:var(--elx-save);opacity:1;font-weight:600}
.elx-bd__tabs{display:flex;gap:6px;overflow-x:auto;scrollbar-width:none;padding-block-end:2px}
.elx-bd .elx-bd__tab{flex:none;display:inline-flex;align-items:center;gap:6px;margin:0;padding:7px 13px;border:1px solid rgba(127,127,127,.28);border-color:var(--elx-line,color-mix(in srgb,currentColor 14%,transparent));border-radius:999px;background:transparent;color:inherit;font:inherit;font-size:.88em;font-weight:500;transition:background-color .15s,border-color .15s;line-height:1.2;cursor:pointer;text-transform:none;letter-spacing:normal;min-height:0;box-shadow:none}
.elx-bd .elx-bd__tab.is-on{background:var(--elx-accent);border-color:var(--elx-accent);color:var(--elx-on,#fff)}
.elx-bd .elx-bd__tab:focus-visible{outline:2px solid var(--elx-accent);outline-offset:2px}
.elx-bd__tnum{display:inline-grid;place-items:center;width:18px;height:18px;border-radius:50%;font-size:.8em;font-weight:700;background:color-mix(in srgb,currentColor 14%,transparent)}
.elx-bd__grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px}
@container (max-width:340px){.elx-bd__grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@container (min-width:900px){.elx-bd__w[data-kind=box]{display:grid;grid-template-columns:minmax(0,1fr) 320px;column-gap:24px;row-gap:var(--elx-gap);align-items:start}.elx-bd__w[data-kind=box]>*{grid-column:1}.elx-bd__w[data-kind=box]>.elx-bd__sum{grid-column:2;grid-row:1/span 8;position:sticky;top:16px}.elx-bd__grid{grid-template-columns:repeat(auto-fill,minmax(170px,1fr))}}
.elx-bd__card{display:flex;flex-direction:column;gap:6px;padding:8px 8px 10px;border:1px solid rgba(127,127,127,.28);border-color:var(--elx-line,color-mix(in srgb,currentColor 14%,transparent));border-radius:var(--elx-r);background:var(--elx-card,transparent);min-width:0;transition:border-color .2s var(--elx-ease),box-shadow .2s var(--elx-ease),transform .2s var(--elx-ease)}
.elx-bd__card:not(.is-skel):hover{box-shadow:0 8px 22px -14px rgba(0,0,0,.35);transform:translateY(-2px)}
.elx-bd__card.is-on{border-color:var(--elx-accent);box-shadow:inset 0 0 0 1px var(--elx-accent)}
.elx-bd__card.is-skel{min-height:210px;background:linear-gradient(90deg,rgba(127,127,127,.08),rgba(127,127,127,.16),rgba(127,127,127,.08));background-size:200% 100%;animation:elx-bd-sk 1.2s ease-in-out infinite}
@keyframes elx-bd-sk{to{background-position:-200% 0}}
.elx-bd__cimg{display:block;width:100%;height:auto;aspect-ratio:1;object-fit:cover;border-radius:calc(var(--elx-r) * .7);background:rgba(127,127,127,.08);max-width:none}
.elx-bd__ctitle{margin-block-start:2px;font-size:.9em;font-weight:600;line-height:1.3;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;min-height:2.6em}
.elx-bd__cprice{font-size:.88em;font-weight:600;opacity:.75;margin-block-end:2px}
.elx-bd__card .elx-bd__select{min-height:32px;padding-block:4px;font-size:.82em}
.elx-bd .elx-bd__cadd,.elx-bd .elx-bd__qbtn,.elx-bd .elx-bd__x{margin:0;font:inherit;color:inherit;text-transform:none;letter-spacing:normal;box-shadow:none;cursor:pointer;min-height:0}
.elx-bd .elx-bd__cadd{margin-block-start:auto;width:100%;min-height:38px;padding:6px 10px;border:1.5px solid var(--elx-accent);border-radius:calc(var(--elx-r) * .7);background:transparent;color:var(--elx-text,inherit);font-weight:600;font-size:.88em;transition:background-color .15s,color .15s}
.elx-bd .elx-bd__cadd:hover{background:var(--elx-accent);color:var(--elx-on,#fff)}
.elx-bd .elx-bd__cadd:disabled{opacity:.4;cursor:not-allowed;background:transparent;color:inherit}
.elx-bd__qty{margin-block-start:auto;display:grid;grid-template-columns:38px 1fr 38px;align-items:center;min-height:38px;border-radius:calc(var(--elx-r) * .7);background:var(--elx-accent);color:var(--elx-on,#fff)}
.elx-bd .elx-bd__qbtn{height:38px;border:0;background:transparent;color:inherit;font-size:1.15em;font-weight:600;padding:0}
.elx-bd .elx-bd__qbtn:disabled{opacity:.35;cursor:not-allowed}
.elx-bd .elx-bd__qbtn:focus-visible,.elx-bd .elx-bd__cadd:focus-visible,.elx-bd .elx-bd__x:focus-visible{outline:2px solid var(--elx-accent);outline-offset:2px}
.elx-bd__qn{text-align:center;font-weight:700}
.elx-bd__sum{display:flex;flex-direction:column;gap:10px;padding:14px;border-radius:calc(var(--elx-r) + 2px);border:1px solid rgba(127,127,127,.28);border-color:var(--elx-line,color-mix(in srgb,currentColor 14%,transparent));box-shadow:0 10px 30px -20px rgba(0,0,0,.3);background:var(--elx-bg,var(--elx-page,#fff));color:var(--elx-text,inherit)}
.elx-bd__sum .elx-bd__total{margin:0;padding-block-start:6px}
.elx-bd__prog{display:flex;flex-direction:column;gap:6px}
.elx-bd__bar{display:block;height:8px;border-radius:99px;background:color-mix(in srgb,currentColor 10%,transparent);overflow:hidden}
.elx-bd__bar span{display:block;height:100%;width:var(--p);border-radius:inherit;background:var(--elx-save);transition:width .4s var(--elx-ease)}
.elx-bd__ptext{font-size:.88em;font-weight:600}
.elx-bd__ptext:empty{display:none}
.elx-bd__sum.is-ready .elx-bd__ptext{color:var(--elx-save)}
.elx-bd__contents{list-style:none;margin:0;padding:0;display:flex;flex-wrap:wrap;gap:6px}
.elx-bd__contents li{display:inline-flex;align-items:center;gap:4px;font-size:.8em;padding:3px 4px 3px 9px;border-radius:999px;background:color-mix(in srgb,currentColor 7%,transparent)}
.elx-bd .elx-bd__x{width:20px;height:20px;border:0;border-radius:50%;background:transparent;line-height:1;padding:0;font-size:1.1em;opacity:.6}
.elx-bd .elx-bd__x:hover{opacity:1;background:color-mix(in srgb,currentColor 10%,transparent)}
@container (max-width:599px){.elx-bd__sum{position:sticky;bottom:8px;z-index:2;box-shadow:0 6px 24px rgba(0,0,0,.12)}}

/* admin preview: the part being edited */
.elx-bd .is-hl{outline:2px dashed #2c6ecb!important;outline-offset:3px}
@media (prefers-reduced-motion:reduce){.elx-bd *,.elx-bd *::before,.elx-bd *::after{transition:none!important;animation:none!important}}
`;

/** Injects the CSS once into a document or shadow root. */
export function injectCss(target: Document | ShadowRoot, extra = "") {
  const host = target instanceof Document ? target.head : target;
  if (!host) return;
  if (!host.querySelector?.("style[data-elx-bd]")) {
    const style = document.createElement("style");
    style.setAttribute("data-elx-bd", "");
    style.textContent = CSS;
    host.appendChild(style);
  }
  if (extra) {
    const style = document.createElement("style");
    style.setAttribute("data-elx-bd-x", "");
    style.textContent = extra;
    host.appendChild(style);
  }
}
