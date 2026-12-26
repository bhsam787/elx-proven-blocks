// QA: does every setting of every section do something?
// For each type it renders the defaults, then changes ONE setting at a time
// (each select option, each checkbox, a range to its other end, a colour to
// magenta, a text to a marker) and compares the rendered section: layout
// boxes, computed styles and text. A change that leaves the section exactly as
// it was is reported as "no visible effect". With a `look` (Design style)
// setting, selects and checkboxes are re-tested under every look, so options
// a look ignores show up too. Writes scripts/qa/out/settings-audit.json.
//   node scripts/qa/settings-audit.mjs [type...]
//   CHROMIUM=/path/to/chrome   WORKERS=6
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { listBlocks, previewDocument, readBlock, sampleContext } from "../../app/preview/renderer.server.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(here, "out", "audit");
fs.mkdirSync(out, { recursive: true });
const stages = JSON.parse(fs.readFileSync(path.join(here, "../../app/sections/stages.json"), "utf8"));
const only = process.argv.slice(2);
const handles = listBlocks()
  .map((b) => b.handle)
  .filter((h) => !only.length || only.includes(h));
const assetBase = `file:///${path.resolve(here, "../../public").replace(/\\/g, "/")}/`;
const MARK = "ZQXW";

const browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});

// One record per element inside the section (and any portaled layer).
const SIGNATURE = () => {
  const roots = [...document.querySelectorAll(".ps")].filter((r) => !r.parentElement.closest(".ps"));
  const rows = [];
  for (const root of roots) {
    for (const el of [root, ...root.querySelectorAll("*")]) {
      if (el.matches("script,style")) continue;
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join(" ");
      rows.push(
        [
          el.tagName,
          el.className?.baseVal ?? el.className,
          Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height),
          cs.color, cs.backgroundColor, cs.borderTopColor, cs.borderTopWidth, cs.fontSize, cs.fontWeight, cs.fontStyle,
          cs.textAlign, cs.borderRadius, cs.boxShadow, cs.opacity, cs.display, cs.visibility, cs.textTransform,
          cs.letterSpacing, cs.fill, cs.stroke, cs.backgroundImage, cs.gridTemplateColumns, cs.flexDirection,
          cs.justifyContent, cs.alignItems, cs.objectFit, cs.aspectRatio, cs.marginTop, cs.marginBottom, cs.paddingTop, el.getAttribute("d") ?? "",
          own, el.getAttribute("href") ?? "", el.getAttribute("src") ?? "", el.getAttribute("placeholder") ?? "",
          el.getAttribute("aria-label") ?? "", el.getAttribute("alt") ?? "", el.getAttribute("title") ?? "",
        ].join("|"),
      );
    }
  }
  let x1 = 1e9, y1 = 1e9, x2 = 0, y2 = 0;
  for (const root of [...roots, ...document.querySelectorAll(".ps-portal")]) { const b = root.getBoundingClientRect(); if (!b.width && !b.height) continue; x1 = Math.min(x1, b.left + scrollX); y1 = Math.min(y1, b.top + scrollY); x2 = Math.max(x2, b.right + scrollX); y2 = Math.max(y2, b.bottom + scrollY); }
  const clip = x2 > x1 ? { x: Math.max(0, x1 - 60), y: Math.max(0, y1 - 80), width: Math.min(document.documentElement.scrollWidth, x2 + 60) - Math.max(0, x1 - 60), height: y2 - y1 + 160 } : null;
  return { rows, clip, html: roots.map((r) => r.outerHTML).join("") };
};

// Preview states (Guide opened, Goal reached…) from app/widgets/previewStates.ts, as JSON
// (scripts/qa/out/preview-states.json): an option that changes nothing in the default
// state is re-checked in each of them, like a merchant would with the "Show:" select.
const statesFile = path.join(here, "out", "preview-states.json");
const STATES = fs.existsSync(statesFile) ? JSON.parse(fs.readFileSync(statesFile, "utf8")) : {};
// Blank must-have values the editor fills for its preview (app/widgets/previewExamples.ts).
const EXAMPLES = { "promo-code-box": { code: "WELCOME10" } };

async function render(page, handle, settings, state = "") {
  const filled = { ...settings };
  for (const [key, value] of Object.entries(EXAMPLES[handle] ?? {})) if (!String(filled[key] ?? "").trim()) filled[key] = value;
  const html = await previewDocument(handle, { settings: filled, stage: stages[handle] ?? "bare", assetBase, context: sampleContext(), interactive: false, state });
  const file = path.join(out, `${handle}-${process.pid}-${page._wid}.html`);
  fs.writeFileSync(file, html);
  await page.goto(`file:///${file.replace(/\\/g, "/")}`, { waitUntil: "load" });
  await page.waitForFunction(() => !document.querySelector(".ps-js[data-ps-type]:not([data-ps-mounted])"), null, { timeout: 3000 }).catch(() => {});
  await page.waitForTimeout(page._wait);
  const sig = await page.evaluate(SIGNATURE);
  sig.shot = sig.clip ? (await page.screenshot({ fullPage: true, clip: sig.clip, animations: "disabled" })).toString("base64") : "";
  delete sig.clip;
  return sig;
}

function variants(defs) {
  const list = [];
  const settings = defs.settings.filter((s) => s.id);
  for (const s of settings) {
    const d = s.default ?? (s.type === "checkbox" ? false : s.type === "range" ? s.min : "");
    if (s.type === "select") {
      // Icon pickers: one other icon is enough; long lists: the first three others.
      const others = s.options.filter((o) => o.value !== d);
      const pick = /icon/i.test(s.id) && !/style|size|position/i.test(s.id) ? others.slice(0, 1) : others.length > 8 ? others.slice(0, 3) : others;
      for (const o of pick) list.push({ s, value: o.value, label: o.label, kind: "option" });
    }
    else if (s.type === "checkbox") list.push({ s, value: !d, kind: "toggle" });
    else if (s.type === "range" || s.type === "number") {
      const min = s.min ?? 0, max = s.max ?? (Number(d) || 0) + 10;
      list.push({ s, value: Number(d) === max ? min : max, kind: "range" });
    } else if (s.type === "color") list.push({ s, value: d?.toLowerCase?.() === "#ff00ff" ? "#00ff00" : "#ff00ff", kind: "color" });
    else if (["text", "textarea", "richtext", "url", "video_url"].includes(s.type)) list.push({ s, value: s.type === "url" ? `https://${MARK.toLowerCase()}.example/x` : `${MARK} ${s.id}`, kind: "text" });
  }
  return list;
}

const same = (base, again, v) => {
  // Pixels decide when the defaults render the same twice; else (timers, animation) the element records do.
  if (!again || again.shot === base.shot) return v.shot === base.shot;
  if (base.rows.length !== v.rows.length) return false;
  for (let i = 0; i < base.rows.length; i++) {
    if (again && again.rows.length === base.rows.length && again.rows[i] !== base.rows[i]) continue; // unstable row (timers, animation)
    if (base.rows[i] !== v.rows[i]) return false;
  }
  return true;
};

/** Whether the change shows in one of the section's preview states. */
async function worksInAState(page, handle, settings, v) {
  for (const state of STATES[handle] ?? []) {
    const sbase = await render(page, handle, settings, state);
    const sagain = await render(page, handle, settings, state);
    const sig = await render(page, handle, { ...settings, [v.s.id]: v.value }, state);
    if (!same(sbase, sagain, sig)) return true;
  }
  return false;
}

async function auditType(page, handle) {
  const { defs } = readBlock(handle);
  const report = { handle, name: defs.name, unstable: 0, dead: [], lookDead: [], textHidden: [], errors: [] };
  const errors = [];
  page.removeAllListeners("pageerror");
  page.on("pageerror", (e) => errors.push(e.message));
  const looks = (defs.settings.find((s) => s.id === "look")?.options ?? []).map((o) => o.value).filter((v) => v !== "classic");
  const base = await render(page, handle, {});
  const again = await render(page, handle, {});
  report.unstable = base.rows.filter((r, i) => again.rows[i] !== r).length;
  if (!base.rows.length) report.errors.push("renders nothing with its defaults");
  for (const v of variants(defs)) {
    if (v.s.id === "look") continue;
    const sig = await render(page, handle, { [v.s.id]: v.value });
    if (v.kind === "text") {
      const needle = v.s.type === "url" ? `${MARK.toLowerCase()}.example` : MARK;
      if (!sig.html.includes(needle)) report.textHidden.push({ id: v.s.id, label: v.s.label });
    } else if (same(base, again, sig) && !(await worksInAState(page, handle, {}, v))) report.dead.push({ id: v.s.id, label: v.s.label, kind: v.kind, value: v.label ?? v.value });
  }
  for (const look of looks) {
    const lbase = await render(page, handle, { look });
    const lagain = await render(page, handle, { look });
    for (const v of variants(defs).filter((x) => x.kind === "option" || x.kind === "toggle")) {
      if (v.s.id === "look") continue;
      const sig = await render(page, handle, { look, [v.s.id]: v.value });
      if (same(lbase, lagain, sig) && !(await worksInAState(page, handle, { look }, v))) report.lookDead.push({ look, id: v.s.id, label: v.s.label, value: v.label ?? v.value });
    }
  }
  report.errors.push(...new Set(errors));
  return report;
}

const partialFile = path.join(here, "out", "settings-audit.partial.json");
const resumed = process.env.RESUME && fs.existsSync(partialFile) ? JSON.parse(fs.readFileSync(partialFile, "utf8")) : [];
const queue = handles.filter((h) => !resumed.some((r) => r.handle === h));
const results = [...resumed];
const workers = Number(process.env.WORKERS || 6);
await Promise.all(
  Array.from({ length: workers }, async (_, w) => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" });
    page._wid = w;
    page._wait = 150;
    while (queue.length) {
      const handle = queue.shift();
      try {
        const r = await auditType(page, handle);
        results.push(r);
        // Saved after every section, so a stopped run keeps what it measured.
        fs.writeFileSync(path.join(here, "out", "settings-audit.partial.json"), JSON.stringify(results, null, 1));
        console.log(`${handle}: ${r.dead.length} dead, ${r.lookDead.length} ignored by a look, ${r.textHidden.length} text not shown${r.errors.length ? `, errors: ${r.errors.join("; ")}` : ""}`);
      } catch (e) {
        results.push({ handle, errors: [String(e.message || e)] });
        console.log(`${handle}: FAILED ${e.message}`);
      }
    }
    await page.close();
  }),
);
await browser.close();
results.sort((a, b) => a.handle.localeCompare(b.handle));
fs.writeFileSync(path.join(here, "out", "settings-audit.json"), JSON.stringify(results, null, 1));
for (const f of fs.readdirSync(out)) fs.unlinkSync(path.join(out, f));
console.log("done", results.length);
