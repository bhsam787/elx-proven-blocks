import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import type { CanvasBlock } from "../../../packages/cart-core/src/types";
import { CANVAS_WIDTH, type Frame } from "../../../packages/cart-core/src/canvas";
import { CANVAS_CSS, renderCanvas, type CanvasRenderContext } from "../../../packages/cart-renderer/src/canvas";
import { HANDLES, resize, snapMove, type Guide, type Handle } from "./geometry";
import {
  contains,
  enterAt,
  flattenLayers,
  frameAt,
  hits,
  isFrameLayer,
  parentOrigin,
  parentSize,
  pickAt,
  type LayerEntry,
} from "./layers";

export const ELEMENT_MIME = "application/x-elx-canvas-element";

/** Font for "theme font" texts in the editor (the storefront uses the theme's). */
export const PREVIEW_FONT = `-apple-system, BlinkMacSystemFont, "San Francisco", "Segoe UI", Roboto, "Helvetica Neue", sans-serif`;

interface CanvasStageProps {
  block: CanvasBlock;
  context: CanvasRenderContext;
  /** CSS declarations for the render root (drawer tokens as variables). */
  tokenVars: string;
  zoom: number;
  /** Selected layers; the last one is the primary (shown in the inspector). */
  selectedIds: string[];
  canEditText: boolean;
  onSelect: (ids: string[]) => void;
  /** Live frame updates while dragging; `key` groups them into one undo step. */
  onFrames: (frames: { id: string; frame: Frame }[], key: string) => void;
  /** A moved layer was dropped into another frame (or back onto the canvas). */
  onReparent: (id: string, parentId: string, frame: Frame, key: string) => void;
  onHeight: (height: number, key: string) => void;
  /** An element from the panel was dropped at (x, y) inside `parentId`. */
  onDropElement: (key: string, parentId: string, x: number, y: number) => void;
  onText: (id: string, text: string) => void;
  /** A drag or resize finished (lists re-flow their items then). */
  onGestureEnd: (gesture: { kind: "move" | "resize"; ids: string[]; key: string }) => void;
  onContextMenu: (menu: { clientX: number; clientY: number; parentId: string; x: number; y: number }) => void;
}

interface MovedLayer {
  id: string;
  parentId: string;
  start: Frame;
}

type Gesture =
  | { kind: "move"; id: string; parentId: string; start: Frame; layers: MovedLayer[]; x: number; y: number; key: string; moved: boolean }
  | { kind: "marquee"; from: { x: number; y: number }; to: { x: number; y: number } }
  | { kind: "resize"; id: string; parentId: string; start: Frame; handle: Handle; x: number; y: number; key: string }
  | { kind: "height"; start: number; y: number; key: string };

/** How far around its list an item can be dragged and still stay in it (canvas units). */
const LIST_MARGIN = 48;
/** Pointer travel (screen px) before a press becomes a drag, so clicks don't nudge layers. */
const DRAG_THRESHOLD = 3;

const rectOf = (a: { x: number; y: number }, b: { x: number; y: number }): Frame => ({
  x: Math.min(a.x, b.x),
  y: Math.min(a.y, b.y),
  w: Math.abs(a.x - b.x),
  h: Math.abs(a.y - b.y),
});
const intersects = (a: Frame, b: Frame) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const boxStyle = (frame: Frame) => ({ left: frame.x, top: frame.y, width: frame.w, height: frame.h });

/**
 * The editable canvas: the real storefront rendering (shadow DOM, the same
 * `renderCanvas`) with an editing layer on top. Works like Figma: click
 * selects at the current level, double-click goes into a frame or edits a
 * text, ⌘/Ctrl-click selects the innermost layer, dragging a layer into a
 * frame puts it inside, Shift keeps proportions, Alt turns off snapping.
 */
export function CanvasStage({
  block,
  context,
  tokenVars,
  zoom,
  selectedIds,
  canEditText,
  onSelect,
  onFrames,
  onReparent,
  onHeight,
  onDropElement,
  onText,
  onContextMenu,
  onGestureEnd,
}: CanvasStageProps) {
  const host = useRef<HTMLDivElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const [gesture, setGesture] = useState<Gesture | null>(null);
  const [guides, setGuides] = useState<Guide[]>([]);
  const [dropping, setDropping] = useState(false);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  /** Frame a moved layer would go into when released. */
  const [targetId, setTargetId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  /** Bumped to throw away an in-place edit (re-renders the canvas). */
  const [renderVersion, setRenderVersion] = useState(0);
  const lastFrame = useRef<Frame | null>(null);
  const height = Math.max(24, block.height);

  const entries = useMemo(() => flattenLayers(block), [block]);
  // Locked and hidden layers (and everything inside them) can't be picked on the canvas.
  const pickable = useMemo(() => {
    const locked = new Set(entries.filter((entry) => entry.element.locked || entry.element.hidden).map((entry) => entry.element.id));
    return entries.filter((entry) => !locked.has(entry.element.id) && !entry.ancestors.some((id) => locked.has(id)));
  }, [entries]);
  const entryOf = (id: string | null) => (id ? entries.find((entry) => entry.element.id === id) : undefined);
  const selectedId = selectedIds[selectedIds.length - 1] ?? null;
  const selection = selectedIds.map((id) => entryOf(id)).filter((entry): entry is LayerEntry => Boolean(entry));
  const selected = selection.length === 1 ? selection[0] : undefined;

  // Render the canvas exactly like the storefront (at 1:1 the stage is 390 wide).
  useEffect(() => {
    const element = host.current;
    if (!element) return;
    const shadow = element.shadowRoot ?? element.attachShadow({ mode: "open" });
    shadow.innerHTML = `<style>${CANVAS_CSS} :host{display:block;pointer-events:none} .elx-root{${tokenVars}} .elx-root *{pointer-events:none} [contenteditable]{outline:none;cursor:text} a,button{pointer-events:none}</style><div class="elx-root">${renderCanvas(
      { ...block, height },
      { ...context, editor: true },
    )}</div>`;
  }, [block, height, context, tokenVars, renderVersion]);

  // In-place text editing: the rendered text itself becomes editable.
  useEffect(() => {
    const entry = entryOf(editingId);
    const element = editingId
      ? host.current?.shadowRoot?.querySelector<HTMLElement>(`[data-elx-layer="${CSS.escape(editingId)}"] > .elx-cv__text`)
      : null;
    if (!entry || !element || entry.element.type !== "text") return;
    const original = entry.element.text;
    const hostElement = host.current!;
    hostElement.style.pointerEvents = "auto";
    element.style.pointerEvents = "auto";
    // The raw text with its tokens, not the filled-in values.
    element.textContent = original;
    element.contentEditable = "plaintext-only";
    element.focus();
    const range = document.createRange();
    range.selectNodeContents(element);
    const selectionRange = window.getSelection();
    selectionRange?.removeAllRanges();
    selectionRange?.addRange(range);

    let cancelled = false;
    const finish = () => {
      element.removeEventListener("blur", finish);
      element.contentEditable = "false";
      element.style.pointerEvents = "";
      hostElement.style.pointerEvents = "";
      setEditingId(null);
      const text = element.innerText.replace(/\n$/, "");
      if (cancelled || text === original) {
        setRenderVersion((version) => version + 1);
        return;
      }
      onText(entry.element.id, text);
    };
    const onKey = (event: KeyboardEvent) => {
      event.stopPropagation();
      if (event.key === "Escape") {
        cancelled = true;
        element.blur();
      } else if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        element.blur();
      }
    };
    element.addEventListener("blur", finish);
    element.addEventListener("keydown", onKey);
    return () => {
      element.removeEventListener("blur", finish);
      element.removeEventListener("keydown", onKey);
    };
    // Only (re)starts when another layer is edited.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingId]);

  const toCanvas = (clientX: number, clientY: number) => {
    const rect = layer.current!.getBoundingClientRect();
    return { x: (clientX - rect.left) / zoom, y: (clientY - rect.top) / zoom };
  };

  const siblings = (exclude: string[], parentId: string) =>
    entries.filter((entry) => entry.parentId === parentId && !exclude.includes(entry.element.id) && !entry.element.hidden).map((entry) => entry.element.frame);

  const offsetGuides = (list: Guide[], origin: { x: number; y: number }) =>
    list.map((guide) => ({ ...guide, at: guide.at + (guide.axis === "x" ? origin.x : origin.y) }));

  /** The pane the canvas scrolls in. */
  const scroller = () => layer.current?.closest<HTMLElement>("[data-cvx-scroller]") ?? null;
  /** Scroll position when the gesture started: scrolling while dragging moves the layer too. */
  const scrollStart = useRef(0);
  const scrolled = () => ((scroller()?.scrollTop ?? 0) - scrollStart.current) / zoom;

  const start = (event: ReactPointerEvent, next: Gesture) => {
    event.stopPropagation();
    event.preventDefault();
    // preventDefault keeps focus where it was (a field, or the admin outside
    // this modal's iframe): take it, so keyboard shortcuts work right away.
    const active = document.activeElement as HTMLElement | null;
    if (active && active !== document.body) active.blur();
    window.focus();
    layer.current?.setPointerCapture(event.pointerId);
    lastFrame.current = null;
    scrollStart.current = scroller()?.scrollTop ?? 0;
    setGesture(next);
  };

  /** Dragging near the top or bottom of the pane scrolls it. */
  const autoScroll = (clientY: number) => {
    const element = scroller();
    if (!element) return;
    const rect = element.getBoundingClientRect();
    const edge = 48;
    if (clientY > rect.bottom - edge) element.scrollTop += Math.ceil((clientY - (rect.bottom - edge)) / 3);
    else if (clientY < rect.top + edge) element.scrollTop -= Math.ceil((rect.top + edge - clientY) / 3);
  };

  /** Which layer a click at (x, y) selects. The selection keeps priority so it can be dragged even under others. */
  const pick = (x: number, y: number, deep: boolean): LayerEntry | null => {
    if (!deep) {
      const held = selection.find((entry) => !entry.element.hidden && !entry.element.locked && hits(entry, x, y));
      if (held) return held;
    }
    return pickAt(pickable, block.id, selectedId, x, y, deep);
  };

  const onPointerDown = (event: ReactPointerEvent) => {
    if (event.button !== 0) return;
    const point = toCanvas(event.clientX, event.clientY);
    const entry = pick(point.x, point.y, event.metaKey || event.ctrlKey);
    if (!entry) {
      // Empty area: drag a selection box (Shift adds to the selection).
      if (!event.shiftKey) onSelect([]);
      start(event, { kind: "marquee", from: point, to: point });
      return;
    }
    const id = entry.element.id;
    const ids = event.shiftKey
      ? selectedIds.includes(id)
        ? selectedIds.filter((candidate) => candidate !== id)
        : [...selectedIds, id]
      : selectedIds.includes(id)
        ? [...selectedIds.filter((candidate) => candidate !== id), id]
        : [id];
    onSelect(ids);
    if (!ids.includes(id)) return;
    const layers = ids
      .map((candidate) => entryOf(candidate))
      .filter((candidate): candidate is LayerEntry => Boolean(candidate && !candidate.element.locked))
      .map((candidate) => ({ id: candidate.element.id, parentId: candidate.parentId, start: candidate.element.frame }));
    start(event, {
      kind: "move",
      id,
      parentId: entry.parentId,
      start: entry.element.frame,
      layers,
      x: event.clientX,
      y: event.clientY,
      key: `move:${id}:${Date.now()}`,
      moved: false,
    });
  };

  const onRightClick = (event: ReactMouseEvent) => {
    event.preventDefault();
    const point = toCanvas(event.clientX, event.clientY);
    const entry = pick(point.x, point.y, event.metaKey || event.ctrlKey);
    if (!entry) onSelect([]);
    else if (!selectedIds.includes(entry.element.id)) onSelect([entry.element.id]);
    const parentId = frameAt(block, pickable, point.x, point.y);
    const origin = parentOrigin(entries, parentId);
    onContextMenu({ clientX: event.clientX, clientY: event.clientY, parentId, x: Math.round(point.x - origin.x), y: Math.round(point.y - origin.y) });
  };

  const onDoubleClick = (event: ReactMouseEvent) => {
    if (!selected) return;
    const point = toCanvas(event.clientX, event.clientY);
    if (isFrameLayer(selected.element)) {
      const inner = enterAt(pickable, selected.element.id, point.x, point.y);
      if (inner) onSelect([inner.element.id]);
      return;
    }
    if (canEditText && selected.element.type === "text") setEditingId(selected.element.id);
  };

  const onPointerMove = (event: ReactPointerEvent) => {
    if (!gesture) {
      const point = toCanvas(event.clientX, event.clientY);
      const id = pick(point.x, point.y, event.metaKey || event.ctrlKey)?.element.id ?? null;
      if (id !== hoveredId) setHoveredId(id);
      return;
    }
    const threshold = 5 / zoom;
    const snap = !event.altKey;
    autoScroll(event.clientY);
    if (gesture.kind === "marquee") {
      const to = toCanvas(event.clientX, event.clientY);
      setGesture({ ...gesture, to });
      const box = rectOf(gesture.from, to);
      // Like Figma: the box picks layers at the top level it touches.
      const touched = pickable.filter((entry) => entry.parentId === block.id && !entry.element.hidden && intersects(entry.abs, box)).map((entry) => entry.element.id);
      const ids = event.shiftKey ? [...new Set([...selectedIds, ...touched])] : touched;
      if (ids.join() !== selectedIds.join()) onSelect(ids);
      return;
    }
    if (gesture.kind === "height") {
      onHeight(Math.max(24, Math.round(gesture.start + (event.clientY - gesture.y) / zoom + scrolled())), gesture.key);
      return;
    }
    if (gesture.kind === "move" && !gesture.moved) {
      if (Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y) < DRAG_THRESHOLD) return;
      setGesture({ ...gesture, moved: true });
    }
    const dx = (event.clientX - gesture.x) / zoom;
    const dy = (event.clientY - gesture.y) / zoom + scrolled();
    const bounds = parentSize(block, entries, gesture.parentId);
    const origin = parentOrigin(entries, gesture.parentId);
    const moving = gesture.kind === "move" ? gesture.layers.map((moved) => moved.id) : [gesture.id];
    const others = siblings(moving, gesture.parentId);
    const result =
      gesture.kind === "move"
        ? snapMove({ ...gesture.start, x: gesture.start.x + dx, y: gesture.start.y + dy }, others, bounds, threshold, snap)
        : resize(gesture.start, gesture.handle, dx, dy, others, bounds, threshold, { snap, keepRatio: event.shiftKey });
    setGuides(offsetGuides(result.guides, origin));
    lastFrame.current = result.frame;
    if (gesture.kind === "move") {
      // The others keep their distance to the layer under the pointer.
      const deltaX = result.frame.x - gesture.start.x;
      const deltaY = result.frame.y - gesture.start.y;
      onFrames(
        gesture.layers.map((moved) =>
          moved.id === gesture.id
            ? { id: moved.id, frame: result.frame }
            : { id: moved.id, frame: { ...moved.start, x: moved.start.x + deltaX, y: moved.start.y + deltaY } },
        ),
        gesture.key,
      );
    } else {
      onFrames([{ id: gesture.id, frame: result.frame }], gesture.key);
    }

    if (gesture.kind === "move" && gesture.layers.length === 1) {
      const cx = origin.x + result.frame.x + result.frame.w / 2;
      const cy = origin.y + result.frame.y + result.frame.h / 2;
      // A list item stays in its list while dragged around it (to reorder); it leaves only when dragged clearly away.
      const list = entryOf(gesture.parentId);
      const nearList =
        list?.element.type === "shape" &&
        list.element.list &&
        contains({ x: list.abs.x - LIST_MARGIN, y: list.abs.y - LIST_MARGIN, w: list.abs.w + LIST_MARGIN * 2, h: list.abs.h + LIST_MARGIN * 2 }, cx, cy);
      const target = nearList ? gesture.parentId : frameAt(block, entries, cx, cy, gesture.id);
      setTargetId(target === gesture.parentId ? null : target);
    }
    // Grow the canvas when a layer is dragged past its bottom.
    const bottom = origin.y + result.frame.y + result.frame.h;
    if (bottom > height) onHeight(Math.round(bottom + 8), gesture.key);
  };

  const end = () => {
    if (gesture?.kind === "move" && gesture.layers.length === 1 && targetId && lastFrame.current) {
      const from = parentOrigin(entries, gesture.parentId);
      const to = targetId === block.id ? { x: 0, y: 0 } : parentOrigin(entries, targetId);
      const frame = lastFrame.current;
      onReparent(gesture.id, targetId, { ...frame, x: Math.round(from.x + frame.x - to.x), y: Math.round(from.y + frame.y - to.y) }, gesture.key);
    }
    if (gesture?.kind === "move" && gesture.moved) onGestureEnd({ kind: "move", ids: gesture.layers.map((moved) => moved.id), key: gesture.key });
    if (gesture?.kind === "resize") onGestureEnd({ kind: "resize", ids: [gesture.id], key: gesture.key });
    setGesture(null);
    setGuides([]);
    setTargetId(null);
  };

  const onDragOver = (event: DragEvent) => {
    if (!event.dataTransfer.types.includes(ELEMENT_MIME)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
    setDropping(true);
    const point = toCanvas(event.clientX, event.clientY);
    const target = frameAt(block, entries, point.x, point.y);
    setTargetId(target === block.id ? null : target);
  };

  const onDrop = (event: DragEvent) => {
    const key = event.dataTransfer.getData(ELEMENT_MIME);
    setDropping(false);
    setTargetId(null);
    if (!key) return;
    event.preventDefault();
    const point = toCanvas(event.clientX, event.clientY);
    const parentId = frameAt(block, entries, point.x, point.y);
    const origin = parentOrigin(entries, parentId);
    onDropElement(key, parentId, point.x - origin.x, point.y - origin.y);
  };

  const hovered = hoveredId && !selectedIds.includes(hoveredId) && !gesture ? entryOf(hoveredId) : undefined;
  const selectionBox =
    selection.length > 1
      ? rectOf(
          { x: Math.min(...selection.map((entry) => entry.abs.x)), y: Math.min(...selection.map((entry) => entry.abs.y)) },
          { x: Math.max(...selection.map((entry) => entry.abs.x + entry.abs.w)), y: Math.max(...selection.map((entry) => entry.abs.y + entry.abs.h)) },
        )
      : null;
  const parent = selected && selected.parentId !== block.id ? entryOf(selected.parentId) : undefined;
  const target = entryOf(targetId);

  // Distances to the parent's edges while dragging or resizing, like Figma.
  const measuring = gesture && ((gesture.kind === "move" && gesture.moved) || gesture.kind === "resize");
  const measured = measuring ? (selectionBox ?? selected?.abs) : undefined;
  const measureParent = (() => {
    if (!measured) return undefined;
    const parentId = selection.length === 1 ? selection[0].parentId : block.id;
    if (parentId === block.id) return { x: 0, y: 0, w: CANVAS_WIDTH, h: height };
    return entryOf(parentId)?.abs;
  })();
  const editing = Boolean(editingId);
  /** Handles and labels keep their screen size at any zoom. */
  const unscaled = { transform: `scale(${1 / zoom})` };

  return (
    <div className="cvx-canvas" style={{ width: CANVAS_WIDTH * zoom, height: height * zoom }}>
      <div className="cvx-canvas__scale" style={{ width: CANVAS_WIDTH, height, transform: `scale(${zoom})` }}>
        <div ref={host} className="cvx-canvas__render" style={{ fontFamily: PREVIEW_FONT }} />
        <div
          ref={layer}
          className={`cvx-canvas__layer${dropping && !target ? " is-dropping" : ""}${gesture ? " is-busy" : ""}${editing ? " is-editing" : ""}`}
          role="presentation"
          data-cvx-layer-host
          onPointerDown={onPointerDown}
          onDoubleClick={onDoubleClick}
          onContextMenu={onRightClick}
          onPointerMove={onPointerMove}
          onPointerLeave={() => !gesture && setHoveredId(null)}
          onPointerUp={end}
          onPointerCancel={end}
          onDragOver={onDragOver}
          onDragLeave={() => {
            setDropping(false);
            setTargetId(null);
          }}
          onDrop={onDrop}
        >
          {parent && <div className="cvx-box is-parent" style={boxStyle(parent.abs)} />}
          {hovered && <div className="cvx-box is-hover" style={boxStyle(hovered.abs)} />}
          {target && <div className="cvx-box is-target" style={boxStyle(target.abs)} />}
          {selection.length > 1 && selection.map((entry) => <div key={entry.element.id} className="cvx-box is-member" style={boxStyle(entry.abs)} />)}
          {selectionBox && (
            <div className="cvx-box is-selected" style={boxStyle(selectionBox)}>
              <span className="cvx-box__size" style={unscaled}>
                {selection.length} layers
              </span>
            </div>
          )}
          {gesture?.kind === "marquee" && <div className="cvx-marquee" style={boxStyle(rectOf(gesture.from, gesture.to))} />}
          {selected && (
            <div className={`cvx-box is-selected${selected.element.hidden ? " is-hidden" : ""}`} style={boxStyle(selected.abs)} data-cvx-selected>
              {!editing && !selected.element.locked && (
                <>
                  <span className="cvx-box__size" style={unscaled}>
                    {selected.abs.w} × {selected.abs.h}
                  </span>
                  {HANDLES.map((handle) => (
                    <span
                      key={handle}
                      className={`cvx-handle cvx-handle--${handle}`}
                      style={unscaled}
                      data-cvx-handle={handle}
                      onPointerDown={(event) =>
                        start(event, {
                          kind: "resize",
                          id: selected.element.id,
                          parentId: selected.parentId,
                          start: selected.element.frame,
                          handle,
                          x: event.clientX,
                          y: event.clientY,
                          key: `resize:${selected.element.id}:${Date.now()}`,
                        })
                      }
                    />
                  ))}
                </>
              )}
            </div>
          )}
          {!gesture && selected && <ListGaps entries={entries} item={selected} zoom={zoom} />}
          {measured && measureParent && <Distances box={measured} parent={measureParent} zoom={zoom} />}
          {guides.map((guide, index) =>
            guide.axis === "x" ? (
              <span key={index} className="cvx-guide cvx-guide--x" style={{ left: guide.at, borderLeftWidth: 1 / zoom }} />
            ) : (
              <span key={index} className="cvx-guide cvx-guide--y" style={{ top: guide.at, borderTopWidth: 1 / zoom }} />
            ),
          )}
          {block.children.length === 0 && !dropping && (
            <div className="cvx-empty" style={unscaled}>
              Drag elements here from the left
            </div>
          )}
        </div>
        <button
          type="button"
          className="cvx-canvas__height"
          aria-label="Drag to change the canvas height"
          title="Drag to change the height"
          onPointerDown={(event) => start(event, { kind: "height", start: height, y: event.clientY, key: `height:${Date.now()}` })}
          style={unscaled}
        >
          ⇕
        </button>
      </div>
    </div>
  );
}

/** Red distance lines from a box to its parent's four edges (canvas px). */
function Distances({ box, parent, zoom }: { box: Frame; parent: Frame; zoom: number }) {
  const midX = box.x + box.w / 2;
  const midY = box.y + box.h / 2;
  const lines = [
    { axis: "x", from: parent.x, to: box.x, at: midY },
    { axis: "x", from: box.x + box.w, to: parent.x + parent.w, at: midY },
    { axis: "y", from: parent.y, to: box.y, at: midX },
    { axis: "y", from: box.y + box.h, to: parent.y + parent.h, at: midX },
  ] as const;
  return (
    <>
      {lines.map((line, index) => {
        const length = Math.round(line.to - line.from);
        if (length <= 0) return null;
        const style =
          line.axis === "x"
            ? { left: line.from, top: line.at, width: length, borderTopWidth: 1 / zoom }
            : { left: line.at, top: line.from, height: length, borderLeftWidth: 1 / zoom };
        return (
          <span key={index} className={`cvx-distance cvx-distance--${line.axis}`} style={style}>
            <span className="cvx-distance__label" style={{ transform: `translate(-50%, -50%) scale(${1 / zoom})` }}>
              {length}
            </span>
          </span>
        );
      })}
    </>
  );
}

/** The spacing between the items of a smart list, shown while one of its items is selected. */
function ListGaps({ entries, item, zoom }: { entries: LayerEntry[]; item: LayerEntry; zoom: number }) {
  const list = entries.find((entry) => entry.element.id === item.parentId);
  if (list?.element.type !== "shape" || !list.element.list) return null;
  const direction = list.element.list.direction;
  const items = entries.filter((entry) => entry.parentId === list.element.id);
  const gaps: Frame[] = [];
  for (let index = 1; index < items.length; index++) {
    const a = items[index - 1].abs;
    const b = items[index].abs;
    if (direction !== "row" && b.y > a.y + a.h - 0.5 && Math.abs(a.x - b.x) < 1) gaps.push({ x: b.x, y: a.y + a.h, w: b.w, h: b.y - (a.y + a.h) });
    else if (direction !== "column" && b.x > a.x + a.w - 0.5 && Math.abs(a.y - b.y) < 1) gaps.push({ x: a.x + a.w, y: a.y, w: b.x - (a.x + a.w), h: a.h });
  }
  return (
    <>
      {gaps
        .filter((gap) => gap.w > 0 && gap.h > 0)
        .map((gap, index) => (
          <span key={index} className="cvx-gap" style={boxStyle(gap)}>
            {index === 0 && (
              <span className="cvx-gap__label" style={{ transform: `translate(-50%, -50%) scale(${1 / zoom})` }}>
                {Math.round(direction === "row" ? gap.w : gap.h)}
              </span>
            )}
          </span>
        ))}
    </>
  );
}
