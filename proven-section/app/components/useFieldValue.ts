import { useCallback, useEffect, useRef } from "react";

/**
 * Polaris fields (`s-select`, `s-search-field`, …) fire native `input` / `change` events that
 * React 18 doesn't map for custom elements. This callback ref listens on whichever element is
 * mounted (it re-binds if React replaces it) and keeps the element's `value` property in sync.
 *
 * Polaris can't hold an empty option value (it falls back to the option text), so "all" options
 * use the `ALL` sentinel; it reaches `onValue` as "".
 */
export const ALL = "__all";

export function useFieldValue<T extends HTMLElement & { value: string }>(
  event: "input" | "change",
  value: string,
  onValue: (value: string) => void,
) {
  const node = useRef<T | null>(null);
  const latest = useRef(onValue);
  latest.current = onValue;
  const handle = useCallback((e: Event) => {
    const raw = (e.currentTarget as T).value ?? "";
    latest.current(raw === ALL ? "" : raw);
  }, []);
  const ref = useCallback(
    (element: T | null) => {
      if (node.current === element) return;
      node.current?.removeEventListener(event, handle);
      node.current = element;
      element?.addEventListener(event, handle);
    },
    [event, handle],
  );
  useEffect(() => {
    const element = node.current;
    if (!element) return;
    const wanted = value === "" && element.tagName === "S-SELECT" ? ALL : value;
    if (element.value !== wanted) element.value = wanted;
  });
  return ref;
}
