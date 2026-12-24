/**
 * App-wide rule (user, 2026-12-24): in a one-of-several choice (segmented controls, Desktop | Mobile,
 * filter chips, tabs, period links, layout tiles, icon pickers…) the option that is already selected
 * can't be clicked again: the click is ignored and the pointer is the normal arrow.
 *
 * An option counts as "selected" when it is pressed (`aria-pressed="true"`, a pressed Polaris
 * `s-press-button`), current (`aria-current`), a selected tab (`role="tab"` + `aria-selected`) or has
 * the class `is-on` / `is-current`, AND it sits in a group with at least one other option.
 *
 * Opt out (common sense: a second click must still do something):
 * - `data-multi` on a group where several can be on (e.g. Placement page types): pressing again turns it off.
 * - `data-repress` on an option or group where a second click has its own meaning (sort direction,
 *   "click again to clear").
 * Single toggles (save heart, "Missing only") are never touched: they have no sibling options.
 */

const OPTION = "button, a[href], s-press-button, s-button, [role='tab'], [role='radio']";

function isOption(el: Element) {
  return el.matches(OPTION);
}

function isSelected(el: Element) {
  if (el.getAttribute("aria-pressed") === "true") return true;
  if (el.getAttribute("aria-checked") === "true" && el.getAttribute("role") === "radio") return true;
  if (el.getAttribute("role") === "tab" && el.getAttribute("aria-selected") === "true") return true;
  const current = el.getAttribute("aria-current");
  if (current && current !== "false") return true;
  if (el.classList.contains("is-on") || el.classList.contains("is-current")) return true;
  if (el.tagName === "S-PRESS-BUTTON" && (el as HTMLElement & { pressed?: boolean }).pressed === true) return true;
  return false;
}

/** The selected option the event landed on, when it must be locked; else null. */
export function lockedChoice(target: EventTarget | null): Element | null {
  if (!(target instanceof Element)) return null;
  const el = target.closest(OPTION);
  if (!el || !isSelected(el)) return null;
  // switches are on/off by nature; marked toggles and multi-select groups keep their second click
  if (el.getAttribute("role") === "switch") return null;
  if (el.closest("[data-repress], [data-multi]")) return null;
  const group = el.parentElement;
  if (!group) return null;
  const siblings = Array.from(group.children).filter((child) => child !== el && isOption(child));
  return siblings.length ? el : null;
}

/** Installs the rule on the admin document; returns the cleanup. */
export function installSelectedLock(doc: Document = document) {
  const block = (event: Event) => {
    if (!lockedChoice(event.target)) return;
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
  };
  // The pointer shows a plain arrow over a locked option (set while hovered, removed on leave).
  const over = (event: Event) => {
    const el = lockedChoice(event.target);
    if (el) el.setAttribute("data-pv-locked", "");
  };
  const out = (event: Event) => {
    if (event.target instanceof Element) event.target.closest("[data-pv-locked]")?.removeAttribute("data-pv-locked");
  };
  doc.addEventListener("click", block, true);
  doc.addEventListener("pointerover", over, true);
  doc.addEventListener("pointerout", out, true);
  return () => {
    doc.removeEventListener("click", block, true);
    doc.removeEventListener("pointerover", over, true);
    doc.removeEventListener("pointerout", out, true);
  };
}
