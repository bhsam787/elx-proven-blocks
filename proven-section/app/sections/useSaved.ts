import { useEffect, useMemo, useState } from "react";
import { useSubmit } from "react-router";

/**
 * Saved sections with an instant heart (BUG-005, 2026-12-19).
 * Before: one shared fetcher sent "toggle"; a new click cancelled the one before, and the heart only
 * changed when the slow loader reload came back. Now each click sets the wanted state locally at once,
 * sends that state (save=1/0, not a toggle) on its own fetcher per section, and the local value is
 * dropped once the server's list agrees.
 */
export function useSavedSections(saved: string[]) {
  const submit = useSubmit();
  const [wanted, setWanted] = useState<Record<string, boolean>>({});
  const server = useMemo(() => new Set(saved), [saved]);

  useEffect(() => {
    setWanted((prev) => {
      const next = { ...prev };
      let changed = false;
      for (const id of Object.keys(prev))
        if (server.has(id) === prev[id]) {
          delete next[id];
          changed = true;
        }
      return changed ? next : prev;
    });
  }, [server]);

  const savedSet = useMemo(() => {
    const set = new Set(server);
    for (const [id, on] of Object.entries(wanted)) {
      if (on) set.add(id);
      else set.delete(id);
    }
    return set;
  }, [server, wanted]);

  const toggle = (sectionId: string) => {
    const on = !savedSet.has(sectionId);
    setWanted((prev) => ({ ...prev, [sectionId]: on }));
    submit(
      { intent: "toggle-save", sectionId, save: on ? "1" : "0" },
      {
        method: "post",
        navigate: false,
        fetcherKey: `save:${sectionId}`,
        preventScrollReset: true,
      },
    );
  };

  return { savedSet, toggle };
}
