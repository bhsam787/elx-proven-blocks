import type { ContentRow, ContentTarget } from "./productContent";

/* ---- One row per picked product (or collection) and section: a second one could never show. ---- */

type Picked = Exclude<ContentTarget, { kind: "rule" }>;
const pickedIds = (target: ContentTarget): string[] => (target.kind === "products" ? target.productIds : target.kind === "collections" ? target.collectionIds : []);

/** Which row each picked product (or collection) is in already: id → row id. */
export function pickedIn(rows: Pick<ContentRow, "id" | "target">[], kind: Picked["kind"], exceptRow?: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const row of rows) {
    if (row.id === exceptRow || row.target.kind !== kind) continue;
    for (const id of pickedIds(row.target)) if (!out.has(id)) out.set(id, row.id);
  }
  return out;
}

/** The target without the ids in `taken`, and what was left out. */
export function withoutPicked<T extends Picked>(target: T, taken: { has(id: string): boolean }): { target: T; dropped: string[] } {
  const ids = pickedIds(target);
  const keep = ids.filter((id) => !taken.has(id));
  const labels = Object.fromEntries(Object.entries(target.labels ?? {}).filter(([id]) => keep.includes(id)));
  return {
    target: { ...target, ...(target.kind === "products" ? { productIds: keep } : { collectionIds: keep }), labels },
    dropped: ids.filter((id) => taken.has(id)),
  };
}

/** Rows (in priority order) that repeat a product or collection an earlier row already has. */
export function repeatedRows(rows: Pick<ContentRow, "id" | "target">[]): Set<string> {
  const seen = new Set<string>();
  const out = new Set<string>();
  for (const row of rows)
    for (const id of pickedIds(row.target)) {
      const key = `${row.target.kind}:${id}`;
      if (seen.has(key)) out.add(row.id);
      else seen.add(key);
    }
  return out;
}

/** "Bag", "Bag and Shoe", "Bag, Shoe and 3 more". */
export function namesOf(ids: string[], labels: Record<string, string> | undefined, noun: string): string {
  const names = ids.slice(0, ids.length > 3 ? 2 : 3).map((id) => labels?.[id] || `${noun} ${id}`);
  if (ids.length > names.length) return `${names.join(", ")} and ${ids.length - names.length} more`;
  return names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : (names[0] ?? "");
}

/** A row can be saved once it says where it applies: something picked, or a condition with a value. */
export function targetReady(target: ContentTarget | null): target is ContentTarget {
  if (!target) return false;
  if (target.kind === "rule") return target.groups.some((group) => group.conditions.some((condition) => condition.values.some((item) => item.value.trim() !== "")));
  return (target.kind === "products" ? target.productIds : target.collectionIds).length > 0;
}

/** What still has to be picked before saving. */
export const missingTarget = (target: ContentTarget) =>
  target.kind === "rule" ? "Fill in at least one condition first." : `Pick at least one ${target.kind === "products" ? "product" : "collection"} first.`;
