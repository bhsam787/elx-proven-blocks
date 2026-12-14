import { useEffect, useState } from "react";
import { childrenOf, elementLabel, type CanvasElement } from "../../../packages/cart-core/src/canvas";
import { SortableItem, SortableList } from "./Sortable";

interface LayerTreeProps {
  elements: CanvasElement[];
  depth: number;
  selectedIds: string[];
  /** Ancestors of the selection, kept unfolded so it's visible. */
  selectedPath: string[];
  /** `additive`: Shift/⌘-click adds to (or removes from) the selection. */
  onSelect: (id: string, additive: boolean) => void;
  onReorder: (activeId: string, overId: string) => void;
  onPatch: (id: string, patch: Partial<CanvasElement>) => void;
}

/**
 * The Layers panel, like Figma's: a tree with the top layer first. Frames
 * fold; layers can be renamed (double-click), hidden, locked and dragged to
 * a new place among their siblings.
 */
export function LayerTree(props: LayerTreeProps) {
  const { elements, depth, selectedIds, selectedPath, onSelect, onReorder, onPatch } = props;
  /** Folds chosen with the arrows; without a choice, layers holding the selection unfold. */
  const [choice, setChoice] = useState<Map<string, boolean>>(() => new Map());
  const pathKey = selectedPath.join();
  useEffect(() => {
    setChoice((current) => {
      if (!selectedPath.some((id) => current.has(id))) return current;
      const next = new Map(current);
      selectedPath.forEach((id) => next.delete(id));
      return next;
    });
    // Only when the selection's ancestors change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathKey]);
  const [renaming, setRenaming] = useState<string | null>(null);
  const ordered = [...elements].reverse();
  return (
    <SortableList ids={ordered.map((element) => element.id)} onReorder={onReorder}>
      <div className="cvx__layers" role="tree" aria-label={depth === 0 ? "Layers" : undefined}>
        {ordered.map((element) => {
          const children = childrenOf(element);
          const open = children.length > 0 && (choice.get(element.id) ?? selectedPath.includes(element.id));
          const label = elementLabel(element);
          return (
            <SortableItem key={element.id} id={element.id} label={label}>
              {(handle) => (
                <>
                  <div
                    className={`cvx__layer${selectedIds.includes(element.id) ? " is-selected" : ""}${element.hidden ? " is-hidden" : ""}`}
                    style={{ paddingLeft: 4 + depth * 16 }}
                    role="treeitem"
                    aria-selected={selectedIds.includes(element.id)}
                    aria-expanded={children.length ? open : undefined}
                  >
                    {handle}
                    {children.length > 0 ? (
                      <s-button
                        variant="tertiary"
                        icon={open ? "chevron-down" : "chevron-right"}
                        accessibilityLabel={open ? `Fold ${label}` : `Unfold ${label}`}
                        onClick={() => setChoice((current) => new Map(current).set(element.id, !open))}
                      />
                    ) : (
                      <span className="cvx__layer-fold" />
                    )}
                    {renaming === element.id ? (
                      <input
                        className="cvx__layer-input"
                        aria-label="Layer name"
                        defaultValue={label}
                        // eslint-disable-next-line jsx-a11y/no-autofocus
                        autoFocus
                        onFocus={(event) => event.currentTarget.select()}
                        onBlur={(event) => {
                          const name = event.currentTarget.value.trim();
                          onPatch(element.id, { name: name || undefined });
                          setRenaming(null);
                        }}
                        onKeyDown={(event) => {
                          if (event.key === "Enter") event.currentTarget.blur();
                          if (event.key === "Escape") setRenaming(null);
                        }}
                      />
                    ) : (
                      <button
                        type="button"
                        className="cvx__layer-name"
                        title="Double-click to rename"
                        onClick={(event) => onSelect(element.id, event.shiftKey || event.metaKey || event.ctrlKey)}
                        onDoubleClick={() => setRenaming(element.id)}
                      >
                        {label}
                      </button>
                    )}
                    <span className={`cvx__layer-toggle${element.locked ? " is-on" : ""}`}>
                      <s-button
                        variant="tertiary"
                        icon={element.locked ? "lock" : "unlock"}
                        accessibilityLabel={element.locked ? `Unlock ${label}` : `Lock ${label}`}
                        onClick={() => onPatch(element.id, { locked: !element.locked || undefined })}
                      />
                    </span>
                    <span className={`cvx__layer-toggle${element.hidden ? " is-on" : ""}`}>
                      <s-button
                        variant="tertiary"
                        icon={element.hidden ? "hide" : "view"}
                        accessibilityLabel={element.hidden ? `Show ${label}` : `Hide ${label}`}
                        onClick={() => onPatch(element.id, { hidden: !element.hidden || undefined })}
                      />
                    </span>
                  </div>
                  {open && <LayerTree {...props} elements={children} depth={depth + 1} />}
                </>
              )}
            </SortableItem>
          );
        })}
      </div>
    </SortableList>
  );
}
