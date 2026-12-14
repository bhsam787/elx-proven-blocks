import type { CanvasBlock } from "../../../packages/cart-core/src/types";
import { cloneElement, type CanvasElement, type Frame, type ListLayout, type ShapeElement } from "../../../packages/cart-core/src/canvas";
import { growToFit } from "./arrange";
import { insertElement, locate, mapElement, removeElement } from "./tree";

/**
 * Smart lists: a shape with `list` lays its items out one after another
 * (Figma's auto layout). After every change the list is laid out again and
 * its frame or the canvas grows to fit.
 */

export type ListFrame = ShapeElement & { list: ListLayout };

export const isList = (element: CanvasElement | undefined): element is ListFrame =>
  element?.type === "shape" && Boolean(element.list);

/** Places a list's items: a column (as wide as the list), a row, or a grid of equal cells. */
export function layoutList(list: ListFrame): ListFrame {
  const items = list.children ?? [];
  const frame = list.frame;
  if (!items.length) return list;
  const { direction, gap } = list.list;
  const first = items[0].frame;
  if (direction === "column") {
    let y = 0;
    const children = items.map((item) => {
      const placed = { ...item, frame: { x: 0, y, w: frame.w, h: item.frame.h } };
      y += item.frame.h + gap;
      return placed;
    });
    return { ...list, children, frame: { ...frame, h: Math.max(8, y - gap) } };
  }
  if (direction === "row") {
    let x = 0;
    const children = items.map((item) => {
      const placed = { ...item, frame: { x, y: 0, w: item.frame.w, h: first.h } };
      x += item.frame.w + gap;
      return placed;
    });
    return { ...list, children, frame: { ...frame, h: first.h } };
  }
  const columns = Math.max(1, list.list.columns ?? 2);
  const cell = Math.floor((frame.w - gap * (columns - 1)) / columns);
  const children = items.map((item, index) => ({
    ...item,
    frame: { x: (index % columns) * (cell + gap), y: Math.floor(index / columns) * (first.h + gap), w: cell, h: first.h },
  }));
  const rows = Math.ceil(items.length / columns);
  return { ...list, children, frame: { ...frame, h: rows * first.h + (rows - 1) * gap } };
}

/** Lays a list out again (and makes room for it). */
export function relayout(block: CanvasBlock, listId: string): CanvasBlock {
  const location = locate(block, listId);
  const list = location?.element;
  if (!location || !isList(list)) return block;
  const laid = layoutList(list);
  const next = mapElement(block, listId, () => laid);
  return growToFit(next, location.parentId, laid.frame.y + laid.frame.h);
}

/** The list an item belongs to, if any. */
export function listOf(block: CanvasBlock, itemId: string): ListFrame | undefined {
  const parent = locate(block, itemId)?.parent;
  return isList(parent) ? parent : undefined;
}

/** Adds an item: a copy of `afterId` (or of the last item) right after it. */
export function addItem(block: CanvasBlock, listId: string, afterId?: string): { block: CanvasBlock; itemId?: string } {
  const list = locate(block, listId)?.element;
  if (!isList(list) || !list.children?.length) return { block };
  const index = afterId ? list.children.findIndex((child) => child.id === afterId) : list.children.length - 1;
  const item = cloneElement(list.children[Math.max(0, index)]);
  return { block: relayout(insertElement(block, listId, item, Math.max(0, index) + 1), listId), itemId: item.id };
}

export function removeItem(block: CanvasBlock, itemId: string): CanvasBlock {
  const list = listOf(block, itemId);
  return list ? relayout(removeElement(block, itemId), list.id) : removeElement(block, itemId);
}

/** Moves an item one place earlier (-1) or later (+1). */
export function moveItem(block: CanvasBlock, itemId: string, delta: -1 | 1): CanvasBlock {
  const list = listOf(block, itemId);
  if (!list?.children) return block;
  const items = [...list.children];
  const from = items.findIndex((child) => child.id === itemId);
  const to = from + delta;
  if (from < 0 || to < 0 || to >= items.length) return block;
  [items[from], items[to]] = [items[to], items[from]];
  return relayout(mapElement(block, list.id, () => ({ ...list, children: items })), list.id);
}

/** A copy of an item right after it; the list re-flows. */
export function duplicateItem(block: CanvasBlock, itemId: string): { block: CanvasBlock; itemId?: string } {
  const list = listOf(block, itemId);
  const index = list?.children?.findIndex((child) => child.id === itemId) ?? -1;
  if (!list?.children || index < 0) return { block };
  const copy = cloneElement(list.children[index]);
  return { block: relayout(insertElement(block, list.id, copy, index + 1), list.id), itemId: copy.id };
}

/** After an item was dragged: the order follows where it was dropped. */
export function reorderByPosition(block: CanvasBlock, listId: string): CanvasBlock {
  const list = locate(block, listId)?.element;
  if (!isList(list)) return block;
  const key = (frame: Frame) =>
    list.list.direction === "row"
      ? frame.x + frame.w / 2
      : list.list.direction === "column"
        ? frame.y + frame.h / 2
        : Math.round((frame.y + frame.h / 2) / Math.max(1, frame.h)) * 100000 + frame.x + frame.w / 2;
  const items = [...(list.children ?? [])].sort((a, b) => key(a.frame) - key(b.frame));
  return relayout(mapElement(block, listId, () => ({ ...list, children: items })), listId);
}

/** After an item was resized: every item takes that size (rows keep their own widths). */
export function resizeAll(block: CanvasBlock, itemId: string): CanvasBlock {
  const list = listOf(block, itemId);
  const source = locate(block, itemId)?.element;
  if (!list?.children || !source) return block;
  const { w, h } = source.frame;
  const size = list.list.direction === "row" ? { h } : { w, h };
  const children = list.children.map((child) => ({ ...child, frame: { ...child.frame, ...size } }));
  return relayout(mapElement(block, list.id, () => ({ ...list, children })), list.id);
}

export function setListLayout(block: CanvasBlock, listId: string, patch: Partial<ListLayout>): CanvasBlock {
  const list = locate(block, listId)?.element;
  if (!isList(list)) return block;
  return relayout(mapElement(block, listId, () => ({ ...list, list: { ...list.list, ...patch } })), listId);
}

/** Turns a frame into a smart list (or back into a plain frame). */
export function toggleList(block: CanvasBlock, id: string, on: boolean): CanvasBlock {
  const element = locate(block, id)?.element;
  if (element?.type !== "shape") return block;
  if (!on) return mapElement(block, id, () => ({ ...element, list: undefined }));
  const next = mapElement(block, id, () => ({ ...element, list: { direction: "column", gap: 8 } as ListLayout }));
  return relayout(next, id);
}
