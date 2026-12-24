/**
 * Scroll an element into view WITHOUT `Element.scrollIntoView` (user bug 2026-12-24).
 *
 * The app runs in the Shopify admin's iframe, and `scrollIntoView` also scrolls the admin page
 * around the iframe. The admin page can't be scrolled back by the merchant, so the top of the app
 * stayed cut off ("I cannot scroll fully, gets cropped"). This only scrolls the nearest scrolling
 * box around the element, or the app's own page, never a parent frame.
 */
export function scrollToEl(
  el: Element | null | undefined,
  { block = "start", behavior = "smooth" }: { block?: "start" | "center" | "nearest"; behavior?: ScrollBehavior } = {},
) {
  if (!el) return;
  const box = scrollParent(el);
  const page = !box;
  const view = page
    ? { top: 0, height: window.innerHeight }
    : (() => {
        const r = box.getBoundingClientRect();
        return { top: r.top, height: box.clientHeight };
      })();
  const r = el.getBoundingClientRect();
  const margin = parseFloat(getComputedStyle(el).scrollMarginTop) || 0;
  const top = r.top - view.top;
  let delta: number;
  if (block === "start") delta = top - margin;
  else if (block === "center") delta = top - (view.height - r.height) / 2;
  else if (top < margin) delta = top - margin;
  else if (top + r.height > view.height) delta = Math.min(top - margin, top + r.height - view.height);
  else return;
  if (Math.abs(delta) < 1) return;
  if (page) window.scrollTo({ top: Math.max(0, window.scrollY + delta), behavior });
  else box.scrollTo({ top: Math.max(0, box.scrollTop + delta), behavior });
}

/** The nearest ancestor that scrolls vertically (null = the page). */
function scrollParent(el: Element): HTMLElement | null {
  for (let node = el.parentElement; node && node !== document.body && node !== document.documentElement; node = node.parentElement) {
    const overflow = getComputedStyle(node).overflowY;
    if ((overflow === "auto" || overflow === "scroll") && node.scrollHeight > node.clientHeight) return node;
  }
  return null;
}
