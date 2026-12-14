import type { CanvasBlock } from "../../../packages/cart-core/src/types";
import { CANVAS_WIDTH, childrenOf, type CanvasElement, type Frame } from "../../../packages/cart-core/src/canvas";

/** A layer on the canvas with its absolute position (canvas units). */
export interface LayerEntry {
  element: CanvasElement;
  /** Position on the canvas (frames are relative to the parent layer). */
  abs: Frame;
  /** The canvas or the shape holding this layer. */
  parentId: string;
  /** Ids of the shapes above this layer, outermost first. */
  ancestors: string[];
  /** Visible area when a clipping parent cuts the layer off. */
  clip?: Frame;
}

const intersect = (a: Frame, b: Frame | undefined): Frame => {
  if (!b) return a;
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  return { x, y, w: Math.max(0, Math.min(a.x + a.w, b.x + b.w) - x), h: Math.max(0, Math.min(a.y + a.h, b.y + b.h) - y) };
};

/** Shapes hold layers, like Figma frames. */
export const isFrameLayer = (element: CanvasElement): boolean => element.type === "shape";

/** Every layer in paint order (parents before their children, later siblings on top). */
export function flattenLayers(block: CanvasBlock): LayerEntry[] {
  const entries: LayerEntry[] = [];
  const visit = (children: CanvasElement[], parentId: string, origin: { x: number; y: number }, ancestors: string[], clip: Frame | undefined) => {
    for (const element of children) {
      const abs = { ...element.frame, x: origin.x + element.frame.x, y: origin.y + element.frame.y };
      entries.push({ element, abs, parentId, ancestors, clip });
      if (element.type === "shape")
        visit(childrenOf(element), element.id, abs, [...ancestors, element.id], element.clip ? intersect(abs, clip) : clip);
    }
  };
  visit(block.children, block.id, { x: 0, y: 0 }, [], undefined);
  return entries;
}

export const contains = (frame: Frame, x: number, y: number) =>
  x >= frame.x && x <= frame.x + frame.w && y >= frame.y && y <= frame.y + frame.h;

/** Whether a click at (x, y) lands on the visible part of a layer. */
export const hits = (entry: LayerEntry, x: number, y: number) =>
  contains(entry.abs, x, y) && (!entry.clip || contains(entry.clip, x, y));

/** The size of a layer's parent, used for snapping and centering. */
export function parentSize(block: CanvasBlock, entries: LayerEntry[], parentId: string): { w: number; h: number } {
  const parent = entries.find((entry) => entry.element.id === parentId);
  return parent ? { w: parent.abs.w, h: parent.abs.h } : { w: CANVAS_WIDTH, h: block.height };
}

/** Absolute origin of a parent (the canvas is at 0,0). */
export function parentOrigin(entries: LayerEntry[], parentId: string): { x: number; y: number } {
  const parent = entries.find((entry) => entry.element.id === parentId);
  return parent ? { x: parent.abs.x, y: parent.abs.y } : { x: 0, y: 0 };
}

/** The deepest visible shape under a point, where a dropped or moved layer goes. */
export function frameAt(block: CanvasBlock, entries: LayerEntry[], x: number, y: number, exclude?: string): string {
  for (let index = entries.length - 1; index >= 0; index--) {
    const entry = entries[index];
    if (!isFrameLayer(entry.element) || entry.element.hidden) continue;
    if (exclude && (entry.element.id === exclude || entry.ancestors.includes(exclude))) continue;
    if (hits(entry, x, y)) return entry.element.id;
  }
  return block.id;
}

/**
 * Figma-like click selection: the top-most layer under the point, taken at
 * the level being worked in (siblings of the selection or of its ancestors).
 * `deep` (⌘/Ctrl-click) selects the innermost layer directly.
 */
export function pickAt(entries: LayerEntry[], canvasId: string, selectedId: string | null, x: number, y: number, deep: boolean): LayerEntry | null {
  let hit: LayerEntry | null = null;
  for (let index = entries.length - 1; index >= 0; index--) {
    const entry = entries[index];
    if (!entry.element.hidden && hits(entry, x, y)) {
      hit = entry;
      break;
    }
  }
  if (!hit || deep) return hit;
  const selected = entries.find((entry) => entry.element.id === selectedId);
  const levels = new Set([canvasId, ...(selected?.ancestors ?? [])]);
  const chain = [...hit.ancestors, hit.element.id];
  for (let depth = chain.length - 1; depth >= 0; depth--) {
    const entry = entries.find((candidate) => candidate.element.id === chain[depth]);
    if (entry && levels.has(entry.parentId)) return entry;
  }
  return entries.find((candidate) => candidate.element.id === chain[0]) ?? hit;
}

/** Double-click: the layer one level inside the selected frame, under the point. */
export function enterAt(entries: LayerEntry[], selectedId: string, x: number, y: number): LayerEntry | null {
  for (let index = entries.length - 1; index >= 0; index--) {
    const entry = entries[index];
    if (entry.element.hidden || !hits(entry, x, y)) continue;
    const position = entry.ancestors.indexOf(selectedId);
    if (position === -1) continue;
    const childId = entry.ancestors[position + 1] ?? entry.element.id;
    return entries.find((candidate) => candidate.element.id === childId) ?? null;
  }
  return null;
}
