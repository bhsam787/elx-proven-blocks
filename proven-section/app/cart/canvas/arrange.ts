import type { CanvasBlock } from "../../../packages/cart-core/src/types";
import {
  CANVAS_WIDTH,
  canvasId,
  cloneElement,
  type CanvasElement,
  type Frame,
  type ShapeElement,
} from "../../../packages/cart-core/src/canvas";
import { childList, insertElement, locate, mapElement, removeElement, updateElement } from "./tree";

/** Figma-style arrange operations on canvas layers. All pure: a block in, a new block out. */

export type Align = "left" | "hcenter" | "right" | "top" | "vmiddle" | "bottom";

/** The common parent id of `ids`, or undefined when they sit in different frames. */
function sharedParent(block: CanvasBlock, ids: string[]): string | undefined {
  const parents = ids.map((id) => locate(block, id)?.parentId);
  const first = parents[0];
  return first && parents.every((parent) => parent === first) ? first : undefined;
}

function bounds(frames: Frame[]): Frame {
  const x = Math.min(...frames.map((frame) => frame.x));
  const y = Math.min(...frames.map((frame) => frame.y));
  const right = Math.max(...frames.map((frame) => frame.x + frame.w));
  const bottom = Math.max(...frames.map((frame) => frame.y + frame.h));
  return { x, y, w: right - x, h: bottom - y };
}

const elementsOf = (block: CanvasBlock, ids: string[]) =>
  ids.map((id) => locate(block, id)?.element).filter((element): element is CanvasElement => Boolean(element));

/** Puts layers that share a parent into a new frame ("Group", ⌘G) sized to fit them. */
export function groupLayers(block: CanvasBlock, ids: string[]): { block: CanvasBlock; groupId: string } | null {
  const parentId = sharedParent(block, ids);
  const elements = elementsOf(block, ids);
  if (!parentId || elements.length === 0) return null;
  const box = bounds(elements.map((element) => element.frame));
  const siblings = childList(block, parentId);
  // Keep the paint order of the grouped layers.
  const ordered = siblings.filter((child) => ids.includes(child.id));
  const top = Math.max(...ordered.map((child) => siblings.indexOf(child)));
  const group: ShapeElement = {
    id: canvasId("sh"),
    type: "shape",
    name: "Group",
    frame: box,
    children: ordered.map((child) => ({ ...child, frame: { ...child.frame, x: child.frame.x - box.x, y: child.frame.y - box.y } })),
  };
  let next = block;
  for (const id of ids) next = removeElement(next, id);
  return { block: insertElement(next, parentId, group, top - (ordered.length - 1)), groupId: group.id };
}

/** Replaces a frame by its layers (⇧⌘G), placed where they were. */
export function ungroupLayer(block: CanvasBlock, id: string): { block: CanvasBlock; ids: string[] } | null {
  const location = locate(block, id);
  const element = location?.element;
  if (!location || element?.type !== "shape" || !element.children?.length) return null;
  const origin = element.frame;
  const children = element.children.map((child) => ({
    ...child,
    frame: { ...child.frame, x: child.frame.x + origin.x, y: child.frame.y + origin.y },
  }));
  let next = removeElement(block, id);
  children.forEach((child, offset) => {
    next = insertElement(next, location.parentId, child, location.index + offset);
  });
  return { block: next, ids: children.map((child) => child.id) };
}

/** Aligns layers to each other (several) or to their parent (one, `parentSize`). */
export function alignLayers(block: CanvasBlock, ids: string[], align: Align, parentSize: { w: number; h: number }): CanvasBlock {
  const elements = elementsOf(block, ids);
  if (elements.length === 0) return block;
  const box = elements.length === 1 ? { x: 0, y: 0, w: parentSize.w, h: parentSize.h } : bounds(elements.map((element) => element.frame));
  return elements.reduce((next, element) => {
    const frame = { ...element.frame };
    if (align === "left") frame.x = box.x;
    if (align === "hcenter") frame.x = Math.round(box.x + (box.w - frame.w) / 2);
    if (align === "right") frame.x = box.x + box.w - frame.w;
    if (align === "top") frame.y = box.y;
    if (align === "vmiddle") frame.y = Math.round(box.y + (box.h - frame.h) / 2);
    if (align === "bottom") frame.y = box.y + box.h - frame.h;
    return updateElement(next, element.id, { frame });
  }, block);
}

/** Spaces 3+ layers evenly between the outer two (Figma's "Distribute"). */
export function distributeLayers(block: CanvasBlock, ids: string[], axis: "x" | "y"): CanvasBlock {
  const elements = elementsOf(block, ids);
  if (elements.length < 3) return block;
  const size = axis === "x" ? "w" : "h";
  const sorted = [...elements].sort((a, b) => a.frame[axis] - b.frame[axis]);
  const first = sorted[0].frame;
  const last = sorted[sorted.length - 1].frame;
  const total = sorted.reduce((sum, element) => sum + element.frame[size], 0);
  const gap = (last[axis] + last[size] - first[axis] - total) / (sorted.length - 1);
  let position = first[axis];
  return sorted.reduce((next, element) => {
    const frame = { ...element.frame, [axis]: Math.round(position) };
    position += element.frame[size] + gap;
    return updateElement(next, element.id, { frame });
  }, block);
}

/** Pastes copies of `elements` (fresh ids) into `parentId`, offset so they don't hide the originals. */
export function pasteLayers(block: CanvasBlock, parentId: string, elements: CanvasElement[], offset: number): { block: CanvasBlock; ids: string[] } {
  let next = block;
  const ids: string[] = [];
  for (const element of elements) {
    const copy = cloneElement(element);
    copy.frame = { ...copy.frame, x: copy.frame.x + offset, y: copy.frame.y + offset };
    next = insertElement(next, parentId, copy);
    ids.push(copy.id);
  }
  return { block: next, ids };
}

/** Pastes copies with their top-left corner at (x, y) inside `parentId`. */
export function pasteAt(block: CanvasBlock, parentId: string, elements: CanvasElement[], x: number, y: number): { block: CanvasBlock; ids: string[] } {
  if (!elements.length) return { block, ids: [] };
  const box = bounds(elements.map((element) => element.frame));
  const moved = elements.map((element) => ({ ...element, frame: { ...element.frame, x: element.frame.x - box.x + x, y: element.frame.y - box.y + y } }));
  return pasteLayers(block, parentId, moved, 0);
}

/** Applies several frame changes at once (moving a multi-selection). */
export function setFrames(block: CanvasBlock, frames: { id: string; frame: Frame }[]): CanvasBlock {
  return frames.reduce((next, { id, frame }) => mapElement(next, id, (element) => ({ ...element, frame })), block);
}

/** Size of the area inside the canvas or a shape. */
export function areaOf(block: CanvasBlock, parentId: string): { w: number; h: number } | undefined {
  if (parentId === block.id) return { w: CANVAS_WIDTH, h: block.height };
  const element = locate(block, parentId)?.element;
  return element ? { w: element.frame.w, h: element.frame.h } : undefined;
}

const overlaps = (a: Frame, b: Frame) => a.x < b.x + b.w - 1 && a.x + a.w > b.x + 1 && a.y < b.y + b.h - 1 && a.y + a.h > b.y + 1;

/** Where a copy of `frame` goes: to its right when free and it fits, else the next free row, else below. */
export function placeCopy(frame: Frame, siblings: Frame[], width: number, gap = 12): Frame {
  const free = (candidate: Frame) => !siblings.some((sibling) => overlaps(candidate, sibling));
  const right = { ...frame, x: frame.x + frame.w + gap };
  if (right.x + right.w <= width + 0.5 && free(right)) return right;
  const rowStart = Math.min(frame.x, ...siblings.filter((sibling) => Math.abs(sibling.y - frame.y) < 2).map((sibling) => sibling.x));
  for (let y = frame.y + frame.h + gap; y < frame.y + 20 * (frame.h + gap); y += frame.h + gap) {
    for (const x of [rowStart, frame.x]) {
      const candidate = { ...frame, x, y };
      if (free(candidate)) return candidate;
    }
  }
  return { ...frame, y: frame.y + frame.h + gap };
}

/** Makes room for a layer ending at `bottom` inside `parentId`: the frame or the canvas grows. */
export function growToFit(block: CanvasBlock, parentId: string, bottom: number, padding = 0): CanvasBlock {
  const area = areaOf(block, parentId);
  if (!area || bottom + padding <= area.h) return block;
  const extra = Math.ceil(bottom + padding - area.h);
  if (parentId === block.id) return { ...block, height: Math.min(4000, block.height + extra) };
  const location = locate(block, parentId);
  if (!location) return block;
  const frame = { ...location.element.frame, h: location.element.frame.h + extra };
  const next = updateElement(block, parentId, { frame });
  return growToFit(next, location.parentId, frame.y + frame.h, padding);
}
