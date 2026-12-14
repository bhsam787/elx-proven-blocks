import type { CanvasBlock } from "../../../packages/cart-core/src/types";
import { childrenOf, cloneElement, type CanvasElement } from "../../../packages/cart-core/src/canvas";

/**
 * Pure tree operations on one canvas block: the block is the root (its id is
 * the parent id of top-level layers), shapes hold children.
 */

export interface Location {
  element: CanvasElement;
  /** The shape holding it, or undefined on the canvas itself. */
  parent?: CanvasElement;
  /** The canvas id or the parent shape's id. */
  parentId: string;
  index: number;
  /** Ids of the shapes above it, outermost first. */
  path: string[];
}

export function locate(block: CanvasBlock, id: string): Location | undefined {
  const visit = (list: CanvasElement[], parent: CanvasElement | undefined, path: string[]): Location | undefined => {
    for (let index = 0; index < list.length; index++) {
      const element = list[index];
      if (element.id === id) return { element, parent, parentId: parent?.id ?? block.id, index, path };
      const found = visit(childrenOf(element), element, [...path, element.id]);
      if (found) return found;
    }
    return undefined;
  };
  return visit(block.children, undefined, []);
}

/** The children list of a parent (the canvas or a shape). */
export function childList(block: CanvasBlock, parentId: string): CanvasElement[] {
  if (parentId === block.id) return block.children;
  const parent = locate(block, parentId)?.element;
  return parent ? childrenOf(parent) : [];
}

const mapList = (list: CanvasElement[], fn: (element: CanvasElement) => CanvasElement): CanvasElement[] =>
  list.map((element) => {
    const mapped = fn(element);
    return mapped.type === "shape" && mapped.children ? { ...mapped, children: mapList(mapped.children, fn) } : mapped;
  });

/** Replaces one layer by `fn(layer)`. */
export function mapElement(block: CanvasBlock, id: string, fn: (element: CanvasElement) => CanvasElement): CanvasBlock {
  let hit = false;
  const children = mapList(block.children, (element) => {
    if (element.id !== id) return element;
    hit = true;
    return fn(element);
  });
  return hit ? { ...block, children } : block;
}

export function updateElement(block: CanvasBlock, id: string, patch: Partial<CanvasElement>): CanvasBlock {
  return mapElement(block, id, (element) => {
    const next = { ...element, ...patch } as CanvasElement;
    // `undefined` in a patch removes the field (keeps stored designs small).
    for (const [key, value] of Object.entries(patch)) if (value === undefined) delete (next as unknown as Record<string, unknown>)[key];
    return next;
  });
}

/** Sets the children of a parent (the canvas or a shape). */
export function setChildren(block: CanvasBlock, parentId: string, children: CanvasElement[]): CanvasBlock {
  if (parentId === block.id) return { ...block, children };
  return mapElement(block, parentId, (parent) => (parent.type === "shape" ? { ...parent, children } : parent));
}

export function insertElement(block: CanvasBlock, parentId: string, element: CanvasElement, index?: number): CanvasBlock {
  const list = [...childList(block, parentId)];
  list.splice(index === undefined ? list.length : Math.max(0, Math.min(index, list.length)), 0, element);
  return setChildren(block, parentId, list);
}

export function removeElement(block: CanvasBlock, id: string): CanvasBlock {
  const location = locate(block, id);
  if (!location) return block;
  return setChildren(
    block,
    location.parentId,
    childList(block, location.parentId).filter((element) => element.id !== id),
  );
}

/** Moves a layer into `parentId` at `index` (never into itself). */
export function moveElement(block: CanvasBlock, id: string, parentId: string, index?: number): CanvasBlock {
  const location = locate(block, id);
  if (!location || id === parentId) return block;
  if (parentId !== block.id && locate(block, parentId)?.path.includes(id)) return block;
  const removed = removeElement(block, id);
  return insertElement(removed, parentId, location.element, index);
}

/** Moves `activeId` to where `overId` is, among the same siblings (arrayMove). */
export function reorder(block: CanvasBlock, activeId: string, overId: string): CanvasBlock {
  const from = locate(block, activeId);
  const to = locate(block, overId);
  if (!from || !to || from.parentId !== to.parentId || activeId === overId) return block;
  const list = [...childList(block, from.parentId)];
  const [moved] = list.splice(from.index, 1);
  list.splice(to.index, 0, moved);
  return setChildren(block, from.parentId, list);
}

/** A copy right after the layer (fresh ids). */
export function duplicateElement(block: CanvasBlock, id: string): { block: CanvasBlock; newId?: string } {
  const location = locate(block, id);
  if (!location) return { block };
  const copy = cloneElement(location.element);
  return { block: insertElement(block, location.parentId, copy, location.index + 1), newId: copy.id };
}
