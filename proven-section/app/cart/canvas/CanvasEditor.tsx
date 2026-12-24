import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useFetcher } from "react-router";
import type { Block, CanvasBlock, CartDesign } from "../../../packages/cart-core/src/types";
import {
  CANVAS_ELEMENT_LABELS,
  CANVAS_WIDTH,
  canvasStarter,
  childrenOf,
  elementLabel,
  type CanvasElement,
  type Frame,
} from "../../../packages/cart-core/src/canvas";
import { canvasTokenVars, type CanvasRenderContext } from "../../../packages/cart-renderer/src/canvas";
import { icon } from "../../../packages/cart-renderer/src/icons";
import { SAMPLE_PAYMENT_ICONS } from "../../../packages/cart-renderer/src/sample";
import { Segmented } from "../../widgets/polaris";
import { useHistory } from "../useHistory";
import { CanvasStage, ELEMENT_MIME } from "./CanvasStage";
import { CanvasPreview } from "./CanvasPreview";
import { PALETTE, placeElement, searchElements, SIDE_MARGIN, type PaletteElement } from "./elements";
import { isFrameLayer } from "./layers";
import {
  alignLayers,
  areaOf,
  distributeLayers,
  groupLayers,
  growToFit,
  pasteAt,
  pasteLayers,
  placeCopy,
  setFrames,
  ungroupLayer,
  type Align,
} from "./arrange";
import { AlignBar } from "./AlignBar";
import { duplicateItem, isList, listOf, relayout, reorderByPosition, resizeAll, toggleList } from "./lists";
import { ListPanel } from "./ListPanel";
import { ContextMenu, type MenuEntry } from "./ContextMenu";
import { LayerEffectsFields } from "./LayerEffectsFields";
import { LayerBoxFields } from "./LayerBoxFields";
import { ContentFields, DesignFields } from "./Inspector";
import { LayerTree } from "./LayerTree";
import { childList, duplicateElement, insertElement, locate, moveElement, removeElement, reorder, updateElement } from "./tree";
import { ColorField, FieldRow, NumberField, SearchField, SelectField, TextField } from "./fields";
import { previewMoney, sampleCart } from "./sampleCart";
import { LiveBlocks } from "./LiveBlocks";
import { newBlock } from "../design";
import { sampleCart as storeSampleCart, type PreviewProduct } from "../sample";
import { scrollToEl } from "../../utils/scroll";

export interface CanvasEditorProps {
  drawerId: string;
  drawerName: string;
  /** Every canvas block of the drawer, in drawer order. */
  canvases: CanvasBlock[];
  /** The canvas to open, or "new": a new canvas section on top of the body. */
  startId: string;
  /** The whole draft: tokens for the look, the rewards block for progress bars, the other blocks around the canvases. */
  design: CartDesign;
  currency: string;
  store: { products: PreviewProduct[]; moneyFormat?: string };
}

type LeftTab = "elements" | "layers" | "templates";

interface SaveResult {
  ok: boolean;
  error?: string;
  blocks?: CanvasBlock[];
}

type CanvasMap = Record<string, CanvasBlock>;

function newCanvas(index: number): CanvasBlock {
  return { ...(newBlock("canvas") as CanvasBlock), name: `Canvas ${index}` };
}

/** Body ids with the new canvas on top when the editor opens with "new". */
function startLayout(design: CartDesign, canvases: CanvasBlock[], startId: string) {
  const map: CanvasMap = Object.fromEntries(canvases.map((block) => [block.id, block]));
  const body = design.body.map((block) => block.id);
  const added: Record<string, string | null> = {};
  let first = startId;
  if (startId === "new") {
    const block = newCanvas(canvases.length + 1);
    map[block.id] = block;
    body.unshift(block.id);
    added[block.id] = null;
    first = block.id;
  }
  return { map, body, added, first };
}

/** Drawer widths to preview the canvas at (it scales with the drawer): phone 390, desktop the drawer's own width. */
function drawerWidths(design: CartDesign) {
  const desktop = Math.min(720, Math.max(300, Math.round(design.behavior?.width || 420)));
  return [
    { id: "phone", label: "Phone (390 px)", width: 390 },
    { id: "desktop", label: `Desktop (${desktop} px)`, width: desktop },
  ];
}

/**
 * Tells the cart editor (which opened this page in a full-screen modal) that
 * the canvas is done, with the saved block so it can merge it without a reload.
 */
function notifyDone(drawerId: string, blocks: CanvasBlock[]) {
  const message = { type: "elx:cart-canvas-done", drawerId, blocks };
  window.parent?.postMessage(message, window.location.origin);
  if (window.opener) window.opener.postMessage(message, window.location.origin);
}

/**
 * Full-screen canvas editor (Chopi's): elements on the left (drag onto the
 * canvas), the canvas in the middle (move, resize, smart guides), the
 * selection's settings on the right.
 */
export function CanvasEditor({ drawerId, drawerName, canvases, startId, design, currency, store }: CanvasEditorProps) {
  const [start] = useState(() => startLayout(design, canvases, startId));
  /** All canvases in one undo history; `history` below edits the active one. */
  const all = useHistory<CanvasMap>(start.map);
  const [pickedId, setActiveId] = useState(start.first);
  /** Body order (block ids), with canvas sections added here. */
  const [bodyOrder, setBodyOrder] = useState(start.body);
  // Undoing "+ Add a canvas section" takes the open canvas away: another one opens.
  const activeId = pickedId in all.value ? pickedId : (bodyOrder.find((id) => id in all.value) ?? Object.keys(all.value)[0]);
  /** New canvases not in the draft yet: id → the block they go after (null = first). */
  const [added, setAdded] = useState(start.added);
  const [saved, setSaved] = useState<CanvasMap>(start.map);
  const history = useMemo(
    () => ({
      value: all.value[activeId],
      set: (next: CanvasBlock | ((current: CanvasBlock) => CanvasBlock), key?: string) =>
        all.set((current) => {
          const before = current[activeId];
          const value = typeof next === "function" ? next(before) : next;
          return value === before ? current : { ...current, [activeId]: value };
        }, key),
      undo: all.undo,
      redo: all.redo,
      canUndo: all.canUndo,
      canRedo: all.canRedo,
    }),
    [all, activeId],
  );
  const block = history.value;
  // Undo/redo of another canvas's change brings that canvas up.
  const lastMap = useRef(all.value);
  useEffect(() => {
    const previous = lastMap.current;
    lastMap.current = all.value;
    if (previous[activeId] !== all.value[activeId]) return;
    const changed = Object.keys(all.value).find((id) => previous[id] !== all.value[id]);
    if (changed) {
      setActiveId(changed);
      setSelectedIds([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [all.value]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const selectedId = selectedIds[selectedIds.length - 1] ?? null;
  const setSelectedId = useCallback((id: string | null) => setSelectedIds(id ? [id] : []), []);
  /** Each layer's place before "Full width" (this session). */
  const fullWidthMemory = useRef(new Map<string, Frame>());
  /** Layers copied with ⌘C, pasted with ⌘V. */
  const clipboard = useRef<CanvasElement[]>([]);
  const [zoom, setZoom] = useState(1);
  const widths = useMemo(() => drawerWidths(design), [design]);
  const [widthId, setWidthId] = useState("phone");
  const drawerWidth = widths.find((width) => width.id === widthId)?.width ?? CANVAS_WIDTH;
  /** Design px to screen px: the zoom times the drawer width over the design width. */
  const stageScale = zoom * (drawerWidth / CANVAS_WIDTH);
  const [elementQuery, setElementQuery] = useState("");
  const [tab, setTab] = useState<LeftTab>(start.map[start.first]?.children.length ? "elements" : "templates");
  const [templatePreview, setTemplatePreview] = useState<CanvasBlock | null>(null);
  const starters = useMemo(() => canvasStarter(), []);
  const fetcher = useFetcher<SaveResult>();
  const closeAfterSave = useRef(false);
  const submitted = useRef<CanvasMap | null>(null);

  const selectedLocation = selectedId ? locate(block, selectedId) : undefined;
  const selected = selectedLocation?.element;
  const selectedParentId = selectedLocation?.parentId ?? block.id;
  const multiple = selectedIds.length > 1;
  const parentArea = areaOf(block, selectedParentId) ?? { w: CANVAS_WIDTH, h: block.height };
  const dirtyIds = Object.keys(all.value).filter((id) => all.value[id] !== saved[id]);
  const dirty = dirtyIds.length > 0;
  const saving = fetcher.state !== "idle";

  const context: CanvasRenderContext = useMemo(
    () => ({
      design,
      // The same sample cart as the live blocks around the canvases (the store's products).
      cart: store.products.length ? storeSampleCart(store.products, currency) : sampleCart(currency),
      money: previewMoney(currency),
      icon: (name) => icon(name, 20),
      paymentIcons: SAMPLE_PAYMENT_ICONS,
      rate: 1,
    }),
    [design, currency, store.products],
  );
  const tokenVars = useMemo(() => canvasTokenVars(design.tokens), [design.tokens]);
  const canvasBackground = block.background || design.tokens?.background || "#ffffff";

  const save = useCallback(
    (close: boolean) => {
      closeAfterSave.current = close;
      if (!dirty) {
        if (close) notifyDone(drawerId, []);
        return;
      }
      // Drawer order, so a new canvas placed after another new one finds it.
      const order = [...bodyOrder, ...Object.keys(all.value).filter((id) => !bodyOrder.includes(id))];
      // A new canvas left empty isn't saved: one placed after it goes after the block before it.
      const saveAfter = (id: string) => {
        let after = added[id];
        while (after && after in added && !dirtyIds.includes(after)) after = added[after];
        return after;
      };
      const items = order
        .filter((id) => dirtyIds.includes(id))
        .map((id) => (id in added ? { block: all.value[id], isNew: true, after: saveAfter(id) } : { block: all.value[id] }));
      submitted.current = Object.fromEntries(dirtyIds.map((id) => [id, all.value[id]]));
      fetcher.submit({ items: JSON.stringify(items) }, { method: "post" });
    },
    [all.value, bodyOrder, added, dirty, dirtyIds, fetcher, drawerId],
  );

  useEffect(() => {
    if (fetcher.state !== "idle" || !fetcher.data) return;
    if (!fetcher.data.ok) {
      shopify.toast.show(fetcher.data.error ?? "Couldn't save", { isError: true });
      closeAfterSave.current = false;
      return;
    }
    const done = submitted.current ?? {};
    setSaved((current) => ({ ...current, ...done }));
    // Saved new canvases are in the draft now.
    setAdded((current) => Object.fromEntries(Object.entries(current).filter(([id]) => !(id in done))));
    shopify.toast.show("Canvas saved");
    if (closeAfterSave.current) notifyDone(drawerId, fetcher.data.blocks ?? Object.values(done));
    closeAfterSave.current = false;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetcher.state, fetcher.data]);

  // Leaving with unsaved changes: the browser asks first.
  useEffect(() => {
    if (!dirty) return;
    const onLeave = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", onLeave);
    return () => window.removeEventListener("beforeunload", onLeave);
  }, [dirty]);

  const setFrame = useCallback((id: string, frame: Frame, key: string) => history.set((current) => updateElement(current, id, { frame }), key), [history]);
  const updateFrames = useCallback((frames: { id: string; frame: Frame }[], key: string) => history.set((current) => setFrames(current, frames), key), [history]);
  const setHeight = useCallback(
    (height: number, key: string) => history.set((current) => ({ ...current, height: Math.min(4000, Math.max(24, Math.round(height))) }), key),
    [history],
  );
  const patch = useCallback(
    (id: string, change: Partial<CanvasElement>, key?: string) => history.set((current) => updateElement(current, id, change), key ?? `${id}:${Object.keys(change).join(",")}`),
    [history],
  );

  /** Adds an element: at the drop point inside the frame under it, or below the lowest layer. */
  const addElement = useCallback(
    (key: string, drop?: { parentId: string; x: number; y: number }) => {
      const element = PALETTE.find((candidate) => candidate.key === key);
      if (!element) return;
      const parentId = drop?.parentId ?? block.id;
      const inFrame = parentId !== block.id;
      const bounds = areaOf(block, parentId) ?? { w: CANVAS_WIDTH, h: block.height };
      const lowest = block.children.reduce((bottom, child) => Math.max(bottom, child.frame.y + child.frame.h), 0);
      const point = drop ?? { x: bounds.w / 2, y: lowest + 12 + element.size.h / 2 };
      const node = placeElement(element, point.x, point.y, bounds, inFrame ? 0 : SIDE_MARGIN);
      history.set((current) => {
        const target = locate(current, parentId)?.element;
        const next = insertElement(current, parentId, node);
        const grown = growToFit(next, parentId, node.frame.y + node.frame.h, inFrame ? 0 : 12);
        return isList(target) ? relayout(grown, parentId) : grown;
      });
      setSelectedId(node.id);
    },
    [block, history, setSelectedId],
  );

  /** A layer dragged into another frame (or out onto the canvas) keeps its place on screen. */
  const reparent = useCallback(
    (id: string, parentId: string, frame: Frame, key: string) =>
      history.set((current) => {
        const leftList = listOf(current, id);
        const moved = updateElement(moveElement(current, id, parentId), id, { frame });
        const target = locate(moved, parentId)?.element;
        let next = leftList && leftList.id !== parentId ? relayout(moved, leftList.id) : moved;
        if (isList(target)) next = reorderByPosition(next, parentId);
        return next;
      }, key),
    [history],
  );

  /** After dragging or resizing list items, the list re-flows (same undo step). */
  const onGestureEnd = useCallback(
    ({ kind, ids, key }: { kind: "move" | "resize"; ids: string[]; key: string }) =>
      history.set((current) => {
        let next = current;
        for (const id of ids) {
          const list = listOf(next, id);
          if (!list) continue;
          next = kind === "resize" ? resizeAll(next, id) : reorderByPosition(next, list.id);
        }
        return next;
      }, key),
    [history],
  );

  /** Moves the selected layer in the layer order (later = on top). */
  const arrange = (to: "front" | "forward" | "backward" | "back") => {
    if (!selectedLocation) return;
    const siblings = childList(block, selectedLocation.parentId);
    const index = selectedLocation.index;
    const last = siblings.length - 1;
    const target = to === "front" ? last : to === "back" ? 0 : to === "forward" ? Math.min(last, index + 1) : Math.max(0, index - 1);
    if (target === index) return;
    history.set((current) => reorder(current, selectedLocation.element.id, siblings[target].id));
  };

  const selectedElements = selectedIds.map((id) => locate(block, id)?.element).filter((element): element is CanvasElement => Boolean(element));

  const removeSelected = () => {
    history.set((current) =>
      selectedElements.reduce((next, element) => {
        const list = listOf(next, element.id);
        const removed = removeElement(next, element.id);
        return list ? relayout(removed, list.id) : removed;
      }, current),
    );
    setSelectedIds([]);
  };

  const copySelected = () => {
    clipboard.current = selectedElements.map((element) => structuredClone(element));
  };

  /** Pastes next to the selection: into the same frame, or onto the canvas. */
  const paste = () => {
    if (!clipboard.current.length) return;
    const parentId = selectedLocation?.parentId ?? block.id;
    const result = pasteLayers(block, parentId, clipboard.current, 16);
    history.set(isList(locate(block, parentId)?.element) ? relayout(result.block, parentId) : result.block);
    setSelectedIds(result.ids);
    clipboard.current = clipboard.current.map((element) => ({ ...element, frame: { ...element.frame, x: element.frame.x + 16, y: element.frame.y + 16 } }));
  };

  const group = () => {
    const result = groupLayers(block, selectedIds);
    if (!result) {
      shopify.toast.show("Only layers in the same frame can be grouped", { isError: true });
      return;
    }
    history.set(result.block);
    setSelectedIds([result.groupId]);
  };

  const ungroup = () => {
    if (!selected) return;
    const result = ungroupLayer(block, selected.id);
    if (!result) return;
    history.set(result.block);
    setSelectedIds(result.ids);
  };

  const align = (mode: Align) => history.set(alignLayers(block, selectedIds, mode, parentArea));
  const distribute = (axis: "x" | "y") => history.set(distributeLayers(block, selectedIds, axis));

  const toggle = (field: "hidden" | "locked") => {
    if (!selectedElements.length) return;
    const value = !selectedElements.every((element) => element[field]);
    history.set(selectedElements.reduce((next, element) => updateElement(next, element.id, { [field]: value || undefined }), block));
  };

  /** ⌘D: one layer goes to the next free spot (like a grid filling up); several are offset together. */
  const duplicate = () => {
    let next = block;
    const ids: string[] = [];
    for (const element of selectedElements) {
      if (listOf(next, element.id)) {
        const copied = duplicateItem(next, element.id);
        next = copied.block;
        if (copied.itemId) ids.push(copied.itemId);
        continue;
      }
      const location = locate(next, element.id);
      const result = duplicateElement(next, element.id);
      if (!result.newId || !location) continue;
      let frame = { ...element.frame, x: element.frame.x + 16, y: element.frame.y + 16 };
      if (selectedElements.length === 1) {
        const siblings = childList(next, location.parentId).map((child) => child.frame);
        frame = placeCopy(element.frame, siblings, areaOf(next, location.parentId)?.w ?? CANVAS_WIDTH);
      }
      next = updateElement(result.block, result.newId, { frame });
      next = growToFit(next, location.parentId, frame.y + frame.h);
      ids.push(result.newId);
    }
    if (!ids.length) return;
    history.set(next);
    setSelectedIds(ids);
  };

  // Keyboard shortcuts, as in Figma.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.composedPath()[0] as HTMLElement | undefined;
      const typing = Boolean(
        target && (/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || target.isContentEditable || target.tagName.startsWith("S-")),
      );
      const mod = event.metaKey || event.ctrlKey;
      const key = event.key.toLowerCase();
      if (mod && key === "s") {
        event.preventDefault();
        if (!saving) save(false);
        return;
      }
      if (typing) return;
      const has = selectedElements.length > 0;
      const handled = () => event.preventDefault();
      if (mod && key === "z") {
        handled();
        if (event.shiftKey) history.redo();
        else history.undo();
      } else if (mod && key === "y") {
        handled();
        history.redo();
      } else if (mod && key === "a") {
        handled();
        setSelectedIds(childList(block, selectedParentId).filter((element) => !element.locked).map((element) => element.id));
      } else if (mod && key === "c" && has) {
        handled();
        copySelected();
      } else if (mod && key === "x" && has) {
        handled();
        copySelected();
        removeSelected();
      } else if (mod && key === "v") {
        handled();
        paste();
      } else if (mod && key === "g" && has) {
        handled();
        if (event.shiftKey) ungroup();
        else group();
      } else if (mod && key === "d" && has) {
        handled();
        duplicate();
      } else if (mod && event.shiftKey && key === "l" && has) {
        handled();
        toggle("locked");
      } else if (mod && event.shiftKey && key === "h" && has) {
        handled();
        toggle("hidden");
      } else if (mod && (event.key === "]" || event.key === "[") && selected) {
        handled();
        arrange(event.key === "]" ? (event.altKey ? "front" : "forward") : event.altKey ? "back" : "backward");
      } else if (event.key === "Escape" && templatePreview) {
        setTemplatePreview(null);
      } else if (event.key === "Escape") {
        // Like Figma: Esc selects the frame around the layer.
        setSelectedId(!multiple && selectedLocation?.parent ? selectedLocation.parent.id : null);
      } else if (event.key === "Enter" && selected && isFrameLayer(selected) && childrenOf(selected).length) {
        handled();
        const children = childrenOf(selected);
        setSelectedId(children[children.length - 1].id);
      } else if (has && event.key.startsWith("Arrow")) {
        handled();
        const step = event.shiftKey ? 10 : 1;
        const dx = event.key === "ArrowLeft" ? -step : event.key === "ArrowRight" ? step : 0;
        const dy = event.key === "ArrowUp" ? -step : event.key === "ArrowDown" ? step : 0;
        updateFrames(
          selectedElements
            .filter((element) => !element.locked)
            .map((element) => ({ id: element.id, frame: { ...element.frame, x: element.frame.x + dx, y: element.frame.y + dy } })),
          `nudge:${selectedIds.join()}`,
        );
      } else if (has && (event.key === "Delete" || event.key === "Backspace")) {
        handled();
        if (selectedElements.every((element) => !element.locked)) removeSelected();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  /** The smart list the selection is, or is an item of. */
  const activeList = selected ? (isList(selected) ? selected : listOf(block, selected.id)) : undefined;
  /** A list item: the list places it, so X/Y and aligning don't apply. */
  const inList = Boolean(activeList && selected && !isList(selected));

  // Right-click menu.
  const [menu, setMenu] = useState<{ clientX: number; clientY: number; parentId: string; x: number; y: number } | null>(null);
  const closeMenu = useCallback(() => setMenu(null), []);
  const pasteHere = () => {
    if (!menu || !clipboard.current.length) return;
    const result = pasteAt(block, menu.parentId, clipboard.current, menu.x, menu.y);
    history.set(result.block);
    setSelectedIds(result.ids);
  };
  const menuEntries = (): MenuEntry[] => {
    const has = selectedElements.length > 0;
    const single = selectedElements.length === 1 ? selectedElements[0] : undefined;
    const entries: MenuEntry[] = [{ label: "Paste here", onSelect: pasteHere, disabled: !clipboard.current.length }];
    if (!has) {
      entries.push({ label: "Select all", keys: "⌘A", onSelect: () => setSelectedIds(block.children.filter((element) => !element.locked).map((element) => element.id)) });
      return entries;
    }
    entries.push(
      "separator",
      { label: "Duplicate", keys: "⌘D", onSelect: duplicate },
      { label: "Copy", keys: "⌘C", onSelect: copySelected },
      { label: "Cut", keys: "⌘X", onSelect: () => (copySelected(), removeSelected()) },
      { label: "Paste", keys: "⌘V", onSelect: paste, disabled: !clipboard.current.length },
      "separator",
      { label: "Group", keys: "⌘G", onSelect: group, disabled: selectedElements.length < 2 },
      { label: "Ungroup", keys: "⇧⌘G", onSelect: ungroup, disabled: !(single && isFrameLayer(single) && childrenOf(single).length) },
    );
    if (single?.type === "shape" && childrenOf(single).length)
      entries.push({ label: single.list ? "Turn into a plain frame" : "Turn into a smart list", onSelect: () => history.set(toggleList(block, single.id, !single.list)) });
    if (single) {
      entries.push(
        "separator",
        { label: "Bring to front", keys: "⌥⌘]", onSelect: () => arrange("front") },
        { label: "Bring forward", keys: "⌘]", onSelect: () => arrange("forward") },
        { label: "Send backward", keys: "⌘[", onSelect: () => arrange("backward") },
        { label: "Send to back", keys: "⌥⌘[", onSelect: () => arrange("back") },
      );
    }
    entries.push(
      "separator",
      { label: selectedElements.every((element) => element.locked) ? "Unlock" : "Lock", keys: "⇧⌘L", onSelect: () => toggle("locked") },
      { label: selectedElements.every((element) => element.hidden) ? "Show" : "Hide", keys: "⇧⌘H", onSelect: () => toggle("hidden") },
    );
    if (single && selectedLocation?.parent) {
      const parentId = selectedLocation.parent.id;
      entries.push({ label: "Select parent", keys: "Esc", onSelect: () => setSelectedId(parentId) });
    }
    entries.push("separator", { label: "Delete", keys: "⌫", onSelect: removeSelected, critical: true });
    return entries;
  };

  // Elements panel: live previews and a hover card.
  const found = searchElements(elementQuery);
  const groups = [...new Set(found.map((element) => element.group))];
  const tilePreviews = useMemo(
    () =>
      new Map(
        PALETTE.map((element) => {
          const created = element.create();
          const preview: CanvasBlock = { id: `tile-${element.key}`, type: "canvas", height: element.size.h, children: [{ ...created, frame: { ...created.frame, x: 0, y: 0 } }] };
          return [element.key, preview];
        }),
      ),
    [],
  );
  const [hovered, setHovered] = useState<{ key: string; center: number } | null>(null);
  const hoverTimer = useRef<number | undefined>(undefined);
  const showHover = (key: string, target: HTMLElement) => {
    window.clearTimeout(hoverTimer.current);
    const rect = target.getBoundingClientRect();
    hoverTimer.current = window.setTimeout(() => setHovered({ key, center: rect.top + rect.height / 2 }), 250);
  };
  const hideHover = () => {
    window.clearTimeout(hoverTimer.current);
    setHovered(null);
  };

  const applyTemplate = (starter: CanvasBlock) => {
    setTemplatePreview(null);
    history.set((current) => ({ ...current, children: structuredClone(starter.children), height: starter.height, background: starter.background }));
    setSelectedIds([]);
    setTab("elements");
    shopify.toast.show(`“${starter.name}” placed on the canvas`);
  };
  const chooseTemplate = (starter: CanvasBlock) => {
    if (block.children.length) {
      setSelectedIds([]);
      setTemplatePreview(starter);
    } else applyTemplate(starter);
  };

  const isFullWidth = Boolean(selected && selected.frame.x === 0 && selected.frame.w === parentArea.w);
  const setSelectedFrame = (change: Partial<Frame>) => selected && setFrame(selected.id, { ...selected.frame, ...change }, `frame:${selected.id}`);
  const toggleFullWidth = () => {
    if (!selected) return;
    const memory = fullWidthMemory.current;
    if (!isFullWidth) {
      memory.set(selected.id, selected.frame);
      setSelectedFrame({ x: 0, w: parentArea.w });
      return;
    }
    const previous = memory.get(selected.id);
    memory.delete(selected.id);
    setSelectedFrame(previous ? { x: previous.x, w: previous.w } : { x: 16, w: Math.max(8, parentArea.w - 32) });
  };

  /** Canvas ids in drawer order (body as edited here, then footer and empty cart). */
  const canvasIds = useMemo(() => {
    const rest = Object.keys(all.value).filter((id) => !bodyOrder.includes(id));
    return [...bodyOrder.filter((id) => id in all.value), ...rest];
  }, [all.value, bodyOrder]);

  /** The drawer top to bottom: canvas sections, and runs of the other blocks between them. */
  const drawerParts = useMemo(() => {
    type Part = { kind: "canvas"; id: string } | { kind: "live"; key: string; zone: "body" | "footer"; blocks: Block[] };
    const parts: Part[] = [];
    const byId = new Map(design.body.map((candidate) => [candidate.id, candidate]));
    let run: Block[] = [];
    const flush = () => {
      if (run.length) parts.push({ kind: "live", key: `b-${run[0].id}`, zone: "body", blocks: run });
      run = [];
    };
    for (const id of bodyOrder) {
      if (id in all.value) {
        flush();
        parts.push({ kind: "canvas", id });
      } else {
        const found = byId.get(id);
        if (found && !found.hidden) run.push(found);
      }
    }
    flush();
    // Canvases in the footer: shown in their place among the footer blocks.
    let footerRun: Block[] = [];
    for (const candidate of design.footer ?? []) {
      if (candidate.type === "canvas" && candidate.id in all.value) {
        if (footerRun.length) parts.push({ kind: "live", key: `f-${footerRun[0].id}`, zone: "footer", blocks: footerRun });
        footerRun = [];
        parts.push({ kind: "canvas", id: candidate.id });
      } else if (!candidate.hidden) footerRun.push(candidate);
    }
    if (footerRun.length) parts.push({ kind: "live", key: `f-${footerRun[0].id}`, zone: "footer", blocks: footerRun });
    // Empty-cart canvases last.
    for (const candidate of design.empty ?? []) if (candidate.type === "canvas" && candidate.id in all.value) parts.push({ kind: "canvas", id: candidate.id });
    return parts;
    // `all.value` only matters for which ids are canvases.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [design, bodyOrder, canvasIds.join(",")]);

  const switchTo = (id: string) => {
    if (id === activeId) return;
    setTemplatePreview(null);
    setSelectedIds([]);
    setActiveId(id);
    requestAnimationFrame(() =>
      scrollToEl(document.querySelector(".cvx-section.is-active"), { block: "nearest" }),
    );
  };

  /** A new canvas section in the body, after `afterId`; saved with the next Save. */
  const addCanvasSection = (afterId: string) => {
    const created = newCanvas(canvasIds.length + 1);
    const at = bodyOrder.indexOf(afterId);
    // A canvas outside the body (footer, empty cart) adds the new one at the end of the body.
    const index = at < 0 ? bodyOrder.length : at + 1;
    const after = index === 0 ? null : bodyOrder[index - 1];
    all.set((current) => ({ ...current, [created.id]: created }));
    setSaved((current) => ({ ...current, [created.id]: created }));
    setBodyOrder((current) => [...current.slice(0, index), created.id, ...current.slice(index)]);
    setAdded((current) => ({ ...current, [created.id]: after }));
    setTemplatePreview(null);
    setSelectedIds([]);
    setActiveId(created.id);
    setTab("templates");
  };

  const layerActions = (
    <s-stack direction="inline" gap="small-200">
      <s-button icon="duplicate" variant="tertiary" accessibilityLabel="Duplicate" onClick={duplicate} />
      <s-button icon="delete" variant="tertiary" tone="critical" accessibilityLabel="Delete" onClick={removeSelected} />
    </s-stack>
  );

  const hoveredElement = hovered ? PALETTE.find((element) => element.key === hovered.key) : undefined;

  return (
    <div className="cvx">
      <header className="cvx__bar">
        <div className="cvx__title">
          <s-icon type="layout-block" />
          <s-text type="strong">{drawerName}</s-text>
          {canvasIds.length > 1 ? (
            <div className="cvx__pick">
              <SelectField
                label="Canvas section"
                hideLabel
                value={activeId}
                options={canvasIds.map((id) => ({ value: id, label: all.value[id].name || "Canvas" }))}
                onChange={switchTo}
              />
            </div>
          ) : (
            <s-text color="subdued">· {block.name || "Canvas"}</s-text>
          )}
          {dirty ? <s-badge tone="warning">Unsaved changes</s-badge> : <s-badge tone="success">Saved</s-badge>}
        </div>
        <div className="cvx__tools">
          <s-button icon="undo" variant="tertiary" accessibilityLabel="Undo" disabled={!history.canUndo || undefined} onClick={history.undo} />
          <s-button icon="redo" variant="tertiary" accessibilityLabel="Redo" disabled={!history.canRedo || undefined} onClick={history.redo} />
          <span className="cvx__sep" />
          <s-button icon="minus" variant="tertiary" accessibilityLabel="Zoom out" onClick={() => setZoom((value) => Math.max(0.5, +(value - 0.1).toFixed(2)))} />
          <s-button variant="tertiary" accessibilityLabel="Reset zoom" onClick={() => setZoom(1)}>
            {`${Math.round(zoom * 100)}%`}
          </s-button>
          <s-button icon="plus" variant="tertiary" accessibilityLabel="Zoom in" onClick={() => setZoom((value) => Math.min(2, +(value + 0.1).toFixed(2)))} />
          <span className="cvx__sep" />
          <div className="cvx__width">
            <SelectField label="Drawer width" hideLabel value={widthId} options={widths.map((width) => ({ value: width.id, label: width.label }))} onChange={setWidthId} />
          </div>
        </div>
        <div className="cvx__actions">
          {dirty && (
            <s-button
              variant="tertiary"
              disabled={saving || undefined}
              onClick={() => {
                all.set(saved);
                setSelectedIds([]);
              }}
            >
              Discard changes
            </s-button>
          )}
          <s-button disabled={!dirty || saving || undefined} loading={(saving && !closeAfterSave.current) || undefined} onClick={() => save(false)}>
            Save
          </s-button>
          <s-button variant="primary" loading={(saving && closeAfterSave.current) || undefined} onClick={() => save(true)}>
            Done
          </s-button>
        </div>
      </header>

      <aside className="cvx__left" onScroll={hideHover}>
        <div className="cvx__left-head">
          <Segmented
            label="Panel"
            fill
            value={tab}
            options={[
              { value: "elements", label: "Elements" },
              { value: "layers", label: "Layers" },
              { value: "templates", label: "Templates" },
            ]}
            onValue={(value) => setTab(value as LeftTab)}
          />
          {tab === "elements" && (
            <SearchField
              label="Search elements"
              placeholder="Search elements, e.g. progress, chip"
              value={elementQuery}
              onChange={setElementQuery}
              onKeyDown={(event) => {
                if (event.key === "Enter" && found[0]) {
                  event.preventDefault();
                  addElement(found[0].key);
                }
              }}
            />
          )}
        </div>
        {tab === "templates" ? (
          <div className="cvx__panel">
            <s-text color="subdued">Start from a design: it&apos;s placed on the canvas as layers you can move and change.</s-text>
            {templatePreview && (
              <s-banner tone="info" heading={`Previewing “${templatePreview.name}”`}>
                <s-stack gap="small-300">
                  <s-text>Using it replaces this canvas; you can undo that.</s-text>
                  <s-stack direction="inline" gap="small-200">
                    <s-button variant="primary" onClick={() => applyTemplate(templatePreview)}>
                      Use this design
                    </s-button>
                    <s-button onClick={() => setTemplatePreview(null)}>Cancel</s-button>
                  </s-stack>
                </s-stack>
              </s-banner>
            )}
            <div className="cvx__templates">
              {starters.map((starter) => (
                <s-clickable
                  key={starter.id}
                  border="base"
                  borderRadius="base"
                  padding="small"
                  accessibilityLabel={`Use ${starter.name}`}
                  onClick={() => chooseTemplate(starter)}
                >
                  <s-stack gap="small-200">
                    <CanvasPreview block={starter} context={context} tokenVars={tokenVars} width={240} background={design.tokens?.background || "#fff"} />
                    <s-text type="strong">{starter.name}</s-text>
                  </s-stack>
                </s-clickable>
              ))}
            </div>
          </div>
        ) : tab === "elements" ? (
          <div className="cvx__panel">
            {found.length === 0 ? (
              <s-stack gap="small-200">
                <s-text color="subdued">No elements match “{elementQuery}”.</s-text>
                <s-button variant="tertiary" onClick={() => setElementQuery("")}>
                  Show all elements
                </s-button>
              </s-stack>
            ) : (
              <s-text color="subdued">{elementQuery ? `${found.length} found · Enter adds the first one.` : "Drag onto the canvas, or click to add."}</s-text>
            )}
            {groups.map((group) => (
              <div key={group} className="cvx__group">
                <s-heading>{group}</s-heading>
                <div className="cvx__tiles">
                  {found
                    .filter((element) => element.group === group)
                    .map((element) => (
                      <ElementTile
                        key={element.key}
                        element={element}
                        preview={tilePreviews.get(element.key)!}
                        context={context}
                        tokenVars={tokenVars}
                        onAdd={() => {
                          hideHover();
                          addElement(element.key);
                        }}
                        onHover={showHover}
                        onLeave={hideHover}
                      />
                    ))}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="cvx__panel">
            {block.children.length === 0 ? (
              <s-text color="subdued">No layers yet.</s-text>
            ) : (
              <LayerTree
                elements={block.children}
                depth={0}
                selectedIds={selectedIds}
                selectedPath={selectedLocation?.path ?? []}
                onSelect={(id, additive) =>
                  setSelectedIds((current) => (!additive ? [id] : current.includes(id) ? current.filter((candidate) => candidate !== id) : [...current, id]))
                }
                onReorder={(active, over) => history.set((current) => {
                  const next = reorder(current, active, over);
                  const list = listOf(next, active);
                  return list ? relayout(next, list.id) : next;
                })}
                onPatch={(id, change) => history.set((current) => updateElement(current, id, change))}
              />
            )}
          </div>
        )}
      </aside>

      {menu && (
        <ContextMenu
          x={menu.clientX}
          y={menu.clientY}
          entries={menuEntries()}
          onAddElement={(key) => addElement(key, { parentId: menu.parentId, x: menu.x, y: menu.y })}
          onClose={closeMenu}
        />
      )}

      {hovered && hoveredElement && (
        <div className="cvx-hover" style={{ top: Math.min(Math.max(hovered.center - 120, 64), window.innerHeight - 300) }} role="tooltip">
          <div className="cvx-hover__head">
            <s-text type="strong">{hoveredElement.label}</s-text>
            <s-text color="subdued">{hoveredElement.description}</s-text>
          </div>
          <div className="cvx-hover__preview">
            <CanvasPreview
              block={tilePreviews.get(hoveredElement.key)!}
              context={context}
              tokenVars={tokenVars}
              width={Math.min(360, hoveredElement.size.w)}
              crop={{ x: 0, y: 0, w: hoveredElement.size.w, h: hoveredElement.size.h }}
            />
          </div>
          <div className="cvx-hover__foot">
            <s-text color="subdued">Drag onto the canvas or click to add</s-text>
          </div>
        </div>
      )}

      <main className="cvx__stage" data-cvx-scroller>
        {templatePreview && (
          <div className="cvx-preview-bar" role="status">
            <s-text>
              Previewing <strong>{templatePreview.name}</strong>: it replaces this canvas (you can undo).
            </s-text>
            <s-button variant="primary" onClick={() => applyTemplate(templatePreview)}>
              Use this design
            </s-button>
            <s-button onClick={() => setTemplatePreview(null)}>Cancel</s-button>
          </div>
        )}
        <div className="cvx__drawer" style={{ background: design.tokens?.background || "#ffffff", width: CANVAS_WIDTH * stageScale }}>
          <div className="cvx__drawer-head">
            <s-text type="strong">{design.header?.title || "Your cart"}</s-text>
            <s-text color="subdued">
              {canvasIds.length} canvas section{canvasIds.length === 1 ? "" : "s"} · {drawerWidth}px wide
            </s-text>
          </div>
          {drawerParts.map((part) =>
            part.kind === "live" ? (
              <LiveBlocks
                key={part.key}
                design={design}
                blocks={part.blocks}
                zone={part.zone}
                width={drawerWidth}
                scale={zoom}
                store={store}
                currency={currency}
              />
            ) : part.id === activeId ? (
              <div key={part.id} className="cvx-section is-active">
                <span className="cvx-section__tag">
                  <s-icon type="layout-block" size="small" />
                  {block.name || "Canvas"} · editing
                </span>
                <div style={{ background: canvasBackground }}>
                  {templatePreview ? (
                    <CanvasPreview block={templatePreview} context={context} tokenVars={tokenVars} width={CANVAS_WIDTH * stageScale} background={canvasBackground} />
                  ) : (
                    <CanvasStage
                      block={block}
                      context={context}
                      tokenVars={tokenVars}
                      zoom={stageScale}
                      selectedIds={selectedIds}
                      canEditText
                      onSelect={setSelectedIds}
                      onFrames={updateFrames}
                      onReparent={reparent}
                      onHeight={setHeight}
                      onDropElement={(key, parentId, x, y) => addElement(key, { parentId, x, y })}
                      onContextMenu={setMenu}
                      onGestureEnd={onGestureEnd}
                      onText={(id, text) => history.set((current) => updateElement(current, id, { text }))}
                    />
                  )}
                </div>
                <button type="button" className="cvx-section__add" onClick={() => addCanvasSection(part.id)}>
                  + Add a canvas section here
                </button>
              </div>
            ) : (
              <button
                key={part.id}
                type="button"
                className="cvx-section"
                aria-label={`Edit ${all.value[part.id].name || "Canvas"}`}
                onClick={() => switchTo(part.id)}
              >
                <span className="cvx-section__tag">
                  <s-icon type="edit" size="small" />
                  {all.value[part.id].name || "Canvas"} · click to edit
                </span>
                <CanvasPreview
                  block={all.value[part.id]}
                  context={context}
                  tokenVars={tokenVars}
                  width={CANVAS_WIDTH * stageScale}
                  background={all.value[part.id].background || design.tokens?.background || "#ffffff"}
                />
              </button>
            ),
          )}
        </div>
        <p className="cvx__hint">
          Double-click to go inside a frame or edit a text · ⌘/Ctrl-click selects inside · drag into a frame to group · Esc selects the frame · Shift keeps
          proportions · Alt turns off snapping · arrows nudge (Shift = 10px)
        </p>
      </main>

      <aside className="cvx__right">
        {multiple ? (
          <s-stack gap="base">
            <s-stack direction="inline" justifyContent="space-between" alignItems="center">
              <s-heading>{selectedElements.length} layers selected</s-heading>
              {layerActions}
            </s-stack>
            <AlignBar count={selectedElements.length} onAlign={align} onDistribute={distribute} />
            <s-stack direction="inline" gap="small-200">
              <s-button onClick={group}>Group (⌘G)</s-button>
              <s-button onClick={() => toggle("locked")}>Lock / unlock</s-button>
              <s-button onClick={() => toggle("hidden")}>Hide / show</s-button>
            </s-stack>
            <s-text color="subdued">Shift-click layers or drag a box on the canvas to select several. Drag one to move them all.</s-text>
          </s-stack>
        ) : selected ? (
          <s-stack gap="base">
            <s-stack direction="inline" justifyContent="space-between" alignItems="center">
              <s-stack gap="none">
                <s-heading>{elementLabel(selected)}</s-heading>
                <s-text color="subdued">{isList(selected) ? "Smart list" : CANVAS_ELEMENT_LABELS[selected.type]}</s-text>
              </s-stack>
              {layerActions}
            </s-stack>
            {activeList && (
              <>
                <ListPanel block={block} list={activeList} selectedId={selected.id} onChange={(next, key) => history.set(next, key)} onSelect={setSelectedId} />
                <s-divider />
              </>
            )}
            {inList ? (
              <s-text color="subdued">Its place is set by the list: drag it on the canvas or use the list above to change the order.</s-text>
            ) : (
              <FieldRow>
                <NumberField label="X" value={selected.frame.x} onChange={(x) => setSelectedFrame({ x: x ?? 0 })} />
                <NumberField label="Y" value={selected.frame.y} onChange={(y) => setSelectedFrame({ y: y ?? 0 })} />
              </FieldRow>
            )}
            <FieldRow>
              <NumberField label="Width" value={selected.frame.w} min={8} onChange={(w) => setSelectedFrame({ w: Math.max(8, w ?? 8) })} />
              <NumberField label="Height" value={selected.frame.h} min={8} onChange={(h) => setSelectedFrame({ h: Math.max(8, h ?? 8) })} />
            </FieldRow>
            {!inList && <AlignBar count={1} onAlign={align} onDistribute={distribute} />}
            <s-stack direction="inline" gap="small-200">
              {!inList && <s-button onClick={toggleFullWidth}>{isFullWidth ? "Exit full width" : "Full width"}</s-button>}
              {isFrameLayer(selected) && childrenOf(selected).length ? <s-button onClick={ungroup}>Ungroup</s-button> : null}
              {selected.type === "shape" && childrenOf(selected).length ? (
                <s-button onClick={() => history.set(toggleList(block, selected.id, !selected.list))}>{selected.list ? "Plain frame" : "Make smart list"}</s-button>
              ) : null}
            </s-stack>
            <s-stack direction="inline" gap="small-200">
              <s-button icon="arrow-up" onClick={() => arrange("forward")}>
                Bring forward
              </s-button>
              <s-button icon="arrow-down" onClick={() => arrange("backward")}>
                Send backward
              </s-button>
            </s-stack>
            <s-divider />
            <s-heading>Content</s-heading>
            <ContentFields key={`c-${selected.id}`} element={selected} onPatch={(change, key) => patch(selected.id, change, key)} />
            <s-divider />
            <s-heading>Design</s-heading>
            <DesignFields key={`d-${selected.id}`} element={selected} onPatch={(change, key) => patch(selected.id, change, key)} />
            <s-divider />
            <s-heading>Box</s-heading>
            <LayerBoxFields key={`b-${selected.id}`} value={selected.box} onChange={(box) => patch(selected.id, { box }, `${selected.id}:box`)} />
            <s-divider />
            <s-heading>Layer</s-heading>
            <LayerEffectsFields key={`e-${selected.id}`} value={selected.effects} onChange={(effects) => patch(selected.id, { effects }, `${selected.id}:effects`)} />
          </s-stack>
        ) : (
          <s-stack gap="base">
            <s-heading>Canvas</s-heading>
            <s-text color="subdued">
              Select a layer to edit it. The canvas is designed {CANVAS_WIDTH}px wide and scales with the drawer; the rest of the drawer flows around it.
            </s-text>
            <TextField label="Name" value={block.name ?? ""} placeholder="Canvas" onChange={(name) => history.set((current) => ({ ...current, name: name || undefined }), "canvas-name")} />
            <FieldRow>
              <NumberField
                label="Height (px)"
                value={block.height}
                min={24}
                max={4000}
                details={`${Math.round(block.height * (drawerWidth / CANVAS_WIDTH))}px in a ${drawerWidth}px drawer`}
                onChange={(height) => setHeight(height ?? 160, "canvas-height")}
              />
              <ColorField label="Background" value={block.background} onChange={(background) => history.set((current) => ({ ...current, background: background || undefined }), "canvas-bg")} />
            </FieldRow>
            <s-button
              onClick={() => {
                const bottom = block.children.reduce((max, child) => Math.max(max, child.frame.y + child.frame.h), 0);
                if (bottom) setHeight(bottom + 8, "canvas-height");
              }}
            >
              Fit height to layers
            </s-button>
          </s-stack>
        )}
      </aside>
    </div>
  );
}

function ElementTile({
  element,
  preview,
  context,
  tokenVars,
  onAdd,
  onHover,
  onLeave,
}: {
  element: PaletteElement;
  preview: CanvasBlock;
  context: CanvasRenderContext;
  tokenVars: string;
  onAdd: () => void;
  onHover: (key: string, target: HTMLElement) => void;
  onLeave: () => void;
}) {
  const scale = Math.min(0.6, 120 / element.size.w, 64 / Math.max(element.size.h, 1));
  return (
    <button
      type="button"
      className="cvx__tile"
      draggable
      aria-label={`Add ${element.label}`}
      onDragStart={(event) => {
        onLeave();
        event.dataTransfer.setData(ELEMENT_MIME, element.key);
        event.dataTransfer.effectAllowed = "copy";
      }}
      onMouseEnter={(event) => onHover(element.key, event.currentTarget)}
      onMouseLeave={onLeave}
      onFocus={(event) => onHover(element.key, event.currentTarget)}
      onBlur={onLeave}
      onClick={onAdd}
    >
      <span className="cvx__tile-preview">
        <CanvasPreview
          block={preview}
          context={context}
          tokenVars={tokenVars}
          width={Math.round(element.size.w * scale)}
          crop={{ x: 0, y: 0, w: element.size.w, h: element.size.h }}
        />
      </span>
      <span className="cvx__tile-label">{element.label}</span>
    </button>
  );
}
