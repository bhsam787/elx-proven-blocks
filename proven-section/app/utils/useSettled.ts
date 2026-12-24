import { useEffect, useState } from "react";

/**
 * A slow part of a page's loader data: the loader returns the promise without waiting
 * (it must not reject), so the page shows first. `value` is undefined until the first
 * answer; while a refresh runs it stays the old one, with `pending` true.
 */
export function useSettled<T>(part: T | Promise<T>): { value: T | undefined; pending: boolean } {
  const [last, setLast] = useState<{ part: unknown; value?: T }>(() => (part instanceof Promise ? { part: null } : { part, value: part }));
  useEffect(() => {
    let current = true;
    void Promise.resolve(part).then((value) => {
      if (current) setLast({ part, value });
    });
    return () => {
      current = false;
    };
  }, [part]);
  return { value: last.value, pending: last.part !== part };
}
