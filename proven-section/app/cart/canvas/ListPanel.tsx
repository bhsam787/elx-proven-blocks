import type { CanvasBlock } from "../../../packages/cart-core/src/types";
import { childrenOf, elementLabel, type CanvasElement, type ListLayout } from "../../../packages/cart-core/src/canvas";
import { ColorField, FieldRow, NumberField, SelectField, TextField } from "./fields";
import { SortableItem, SortableList } from "./Sortable";
import { addItem, moveItem, relayout, removeItem, setListLayout, type ListFrame } from "./lists";
import { mapElement, reorder } from "./tree";

const DIRECTIONS: { value: ListLayout["direction"]; label: string }[] = [
  { value: "column", label: "Under each other" },
  { value: "row", label: "Side by side" },
  { value: "grid", label: "Grid" },
];

/** The first text-like layer of an item (depth-first). */
function firstText(element: CanvasElement): CanvasElement | undefined {
  if (element.type === "text" || element.type === "badge" || element.type === "button") return element;
  for (const child of childrenOf(element)) {
    const found = firstText(child);
    if (found) return found;
  }
  return undefined;
}

export function itemTitle(element: CanvasElement): string {
  const text = firstText(element);
  if (!text) return elementLabel(element);
  return text.type === "button" ? text.label : text.type === "text" || text.type === "badge" ? text.text : "";
}

function setItemTitle(element: CanvasElement, title: string): CanvasElement {
  const text = firstText(element);
  if (!text) return { ...element, name: title };
  const replace = (current: CanvasElement): CanvasElement => {
    if (current.id === text.id) return current.type === "button" ? { ...current, label: title } : ({ ...current, text: title } as CanvasElement);
    if (current.type === "shape" && current.children) return { ...current, children: current.children.map(replace) };
    return current;
  };
  return replace(element);
}

/** "Make all items look like this one": design from `source`, each item keeps its own text. */
function styleLike(source: CanvasElement, target: CanvasElement): CanvasElement {
  if (source.type !== target.type) return target;
  const copy = (from: CanvasElement, to: CanvasElement): CanvasElement => {
    if (from.type !== to.type) return to;
    const merged = { ...from, id: to.id, frame: to.frame, name: to.name } as CanvasElement;
    if (from.type === "shape" && to.type === "shape" && merged.type === "shape") {
      const a = from.children ?? [];
      const b = to.children ?? [];
      merged.children =
        a.length === b.length && a.every((child, index) => child.type === b[index].type)
          ? a.map((child, index) => ({ ...copy(child, b[index]), frame: child.frame }))
          : b;
    }
    if (to.type === "image" && merged.type === "image") merged.image = to.image;
    if (to.type === "icon" && merged.type === "icon") merged.icon = to.icon;
    return merged;
  };
  return setItemTitle(copy(source, target), itemTitle(target));
}

/**
 * The Items panel of a smart list: every item with its title, drag to
 * reorder, add / remove, and the list's layout (direction, gap, columns,
 * divider).
 */
export function ListPanel({
  block,
  list,
  selectedId,
  onChange,
  onSelect,
}: {
  block: CanvasBlock;
  list: ListFrame;
  selectedId: string | null;
  onChange: (block: CanvasBlock, key?: string) => void;
  onSelect: (id: string) => void;
}) {
  const items = list.children ?? [];
  const selectedItem = items.find((item) => item.id === selectedId);
  return (
    <s-stack gap="base">
      <s-stack gap="small-200">
        <s-heading>Items ({items.length})</s-heading>
        <s-text color="subdued">A smart list places its items for you. Drag the handles to reorder.</s-text>
      </s-stack>
      <SortableList ids={items.map((item) => item.id)} onReorder={(active, over) => onChange(relayout(reorder(block, active, over), list.id))}>
        <div className="cvx-items">
          {items.map((item, index) => (
            <SortableItem key={item.id} id={item.id} label={itemTitle(item)}>
              {(handle) => (
                <div className={`cvx-item${item.id === selectedId ? " is-selected" : ""}`}>
                  {handle}
                  <div className="cvx-item__field">
                    <TextField
                      label={`Item ${index + 1}`}
                      value={itemTitle(item)}
                      onChange={(title) => onChange(mapElement(block, item.id, (element) => setItemTitle(element, title)), `${item.id}:title`)}
                    />
                  </div>
                  <s-stack direction="inline" gap="none">
                    <s-button variant="tertiary" icon="cursor" accessibilityLabel={`Select ${itemTitle(item)}`} onClick={() => onSelect(item.id)} />
                    <s-button
                      variant="tertiary"
                      icon="arrow-up"
                      accessibilityLabel={`Move ${itemTitle(item)} up`}
                      disabled={index === 0 || undefined}
                      onClick={() => onChange(moveItem(block, item.id, -1))}
                    />
                    <s-button
                      variant="tertiary"
                      tone="critical"
                      icon="delete"
                      accessibilityLabel={`Remove ${itemTitle(item)}`}
                      disabled={items.length <= 1 || undefined}
                      onClick={() => onChange(removeItem(block, item.id))}
                    />
                  </s-stack>
                </div>
              )}
            </SortableItem>
          ))}
        </div>
      </SortableList>
      <s-stack direction="inline" gap="small-200">
        <s-button
          icon="plus"
          onClick={() => {
            const result = addItem(block, list.id, selectedItem?.id);
            onChange(result.block);
            if (result.itemId) onSelect(result.itemId);
          }}
        >
          Add item
        </s-button>
        {selectedItem && (
          <s-button
            onClick={() =>
              onChange(
                relayout(
                  mapElement(block, list.id, (current) =>
                    current.type === "shape"
                      ? { ...current, children: (current.children ?? []).map((child) => (child.id === selectedItem.id ? child : styleLike(selectedItem, child))) }
                      : current,
                  ),
                  list.id,
                ),
              )
            }
          >
            Make all look like this one
          </s-button>
        )}
      </s-stack>
      <FieldRow>
        <SelectField
          label="Layout"
          value={list.list.direction}
          options={DIRECTIONS}
          onChange={(direction) => onChange(setListLayout(block, list.id, { direction }))}
        />
        <NumberField label="Gap (px)" value={list.list.gap} min={0} max={200} onChange={(gap) => onChange(setListLayout(block, list.id, { gap: gap ?? 0 }), `${list.id}:gap`)} />
      </FieldRow>
      <FieldRow>
        {list.list.direction === "grid" ? (
          <NumberField
            label="Columns"
            value={list.list.columns ?? 2}
            min={1}
            max={6}
            onChange={(columns) => onChange(setListLayout(block, list.id, { columns: columns ?? 2 }), `${list.id}:columns`)}
          />
        ) : (
          <span />
        )}
        <ColorField
          label="Divider"
          value={list.list.divider}
          onChange={(divider) => onChange(setListLayout(block, list.id, { divider: divider || undefined }), `${list.id}:divider`)}
        />
      </FieldRow>
    </s-stack>
  );
}
