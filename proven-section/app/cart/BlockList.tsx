/**
 * The Blocks tab: the header row, then the zones Body / Footer / Empty cart,
 * each a sortable list. Blocks drag within a zone and across zones where
 * BLOCK_META allows it (Chopi's SectionList, ported to the cart).
 */
import { Fragment, useEffect, useId, useRef, useState, type ReactNode } from "react";
import {
  closestCenter,
  pointerWithin,
  rectIntersection,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useDroppable,
  useSensor,
  useSensors,
  type Active,
  type DragEndEvent,
  type DragMoveEvent,
  type DragStartEvent,
  type Over,
  type CollisionDetection,
} from "@dnd-kit/core";
import { SortableContext, sortableKeyboardCoordinates, useSortable, type SortingStrategy } from "@dnd-kit/sortable";
import type { Block, CartDesign, Zone } from "../../packages/cart-core/src/types";
import { BlockPicker, type PickerStore } from "./BlockPicker";
import { NO_DESIGN } from "./BlockForm";
import {
  BLOCK_META,
  blockName,
  blockSummary,
  canMoveTo,
  duplicateInPlace,
  emptyReason,
  insertBlock,
  locateBlock,
  moveBlock,
  newBlock,
  removeBlock,
  updateBlock,
  ZONE_HELP,
  ZONE_LABEL,
  ZONES,
} from "./design";

export interface BlockListProps {
  design: CartDesign;
  /** `key` merges rapid changes into one undo step. */
  change: (next: CartDesign, key?: string) => void;
  onCustomize: (id: string) => void;
  onDesign: (id: string) => void;
  onCanvas: (id: string) => void;
  /** The block whose settings are open / selected in the preview. */
  selected: string | null;
  /** A block was added from the picker: select it. */
  onAdded?: (id: string) => void;
  /** Sample data for the picker's previews. */
  store: PickerStore;
  onHover: (id: string | null) => void;
}

const zoneDropId = (zone: Zone) => `zone:${zone}`;

/**
 * Multi-list collisions: the zone under the pointer decides the list, then
 * the closest block in it (a zone itself only when it's empty).
 */
const collision: CollisionDetection = (args) => {
  const hits = pointerWithin(args);
  const found = hits.length ? hits : rectIntersection(args);
  const zoneHit = found.find((hit) => String(hit.id).startsWith("zone:"));
  const blocks = found.filter((hit) => !String(hit.id).startsWith("zone:"));
  if (blocks.length) return closestCenter({ ...args, droppableContainers: args.droppableContainers.filter((c) => blocks.some((hit) => hit.id === c.id)) });
  if (zoneHit) {
    const zone = String(zoneHit.id);
    const inZone = args.droppableContainers.filter((c) => !String(c.id).startsWith("zone:") && c.data.current?.sortable?.containerId === zone.slice(5));
    return inZone.length ? closestCenter({ ...args, droppableContainers: inZone }) : [zoneHit];
  }
  return closestCenter(args);
};
const zoneOf = (design: CartDesign, id: string): Zone | null =>
  id.startsWith("zone:") ? (id.slice(5) as Zone) : (locateBlock(design, id)?.zone ?? null);

/** Where a dragged block will land: before `index` of `zone` (the list as it is now). */
interface DropTarget {
  zone: Zone;
  index: number;
}
/** Rows stay put while dragging; the insertion line shows the landing spot (Chopi's SectionList). */
const stayPut: SortingStrategy = () => null;

function dropTarget(design: CartDesign, active: Active, over: Over | null, pointerY: number | null): DropTarget | null {
  if (!over) return null;
  const id = String(active.id);
  const zone = zoneOf(design, String(over.id));
  if (!zone || !canMoveTo(design, id, zone)) return null;
  if (String(over.id).startsWith("zone:")) return { zone, index: design[zone].length };
  const index = design[zone].findIndex((block) => block.id === String(over.id));
  if (index < 0) return { zone, index: design[zone].length };
  // Below the middle of the row under the pointer → after it. Live rects and the
  // real pointer, so scrolling during the drag can't shift the spot.
  const row = typeof document !== "undefined" ? document.querySelector(`[data-pvc-id="${CSS.escape(String(over.id))}"]`)?.getBoundingClientRect() : undefined;
  const rect = row ?? over.rect;
  const box = active.rect.current.translated;
  const y = pointerY ?? (box ? box.top + box.height / 2 : rect.top);
  return { zone, index: y > rect.top + rect.height / 2 ? index + 1 : index };
}

/** The landing index for moveBlock (which counts without the moved block). */
function landing(design: CartDesign, id: string, target: DropTarget): number | null {
  const from = locateBlock(design, id);
  if (!from) return null;
  if (from.zone !== target.zone) return target.index;
  // Dropping right above or below itself changes nothing.
  if (target.index === from.index || target.index === from.index + 1) return null;
  return target.index > from.index ? target.index - 1 : target.index;
}

function Handle({ label, bind }: { label: string; bind: Record<string, unknown> }) {
  return (
    <button type="button" className="pvc-drag" aria-label={`Drag to reorder ${label}`} {...bind}>
      <s-icon type="drag-handle" color="subdued" />
    </button>
  );
}

function Row({
  block,
  handle,
  list,
  dragging,
}: {
  block: Block;
  handle: ReactNode;
  list: BlockListProps;
  dragging?: boolean;
}) {
  const { design, change } = list;
  const name = blockName(block);
  const meta = BLOCK_META[block.type];
  const empty = block.hidden ? null : emptyReason(block);
  // Bold marks (**) are for the drawer, not for this one-line summary.
  const summary = (empty ? `${empty} to show it on your store` : blockSummary(block))?.replace(/\*\*/g, "");
  return (
    // Hover only outlines the block in the preview; every action is a real button.
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions
    <div
      className={`pvc-row${block.hidden ? " is-hidden" : ""}${list.selected === block.id ? " is-selected" : ""}${dragging ? " is-overlay" : ""}`}
      onMouseEnter={() => list.onHover(block.id)}
      onMouseLeave={() => list.onHover(null)}
    >
      {handle}
      <span className="pvc-row__icon" aria-hidden="true">
        <s-icon type={meta?.icon as never} color="subdued" />
      </span>
      <span className="pvc-row__text">
        <span className="pvc-row__name">
          <s-text type="strong" color={block.hidden ? "subdued" : "base"}>
            {name}
          </s-text>
          {block.hidden && (
            <s-badge tone="warning" icon="hide">
              Hidden
            </s-badge>
          )}
          {empty && <s-badge tone="warning">Not live</s-badge>}
          {block.visibility?.device && block.visibility.device !== "all" && <s-badge>{block.visibility.device === "mobile" ? "Phones" : "Desktop"}</s-badge>}
        </span>
        {summary && <span className="pvc-row__sum">{summary}</span>}
      </span>
      {!dragging && (
      <span className="pvc-row__tools">
        <s-button
          variant="tertiary"
          icon={block.hidden ? "hide" : "view"}
          accessibilityLabel={block.hidden ? `Show ${name}` : `Hide ${name}`}
          onClick={() => change(updateBlock(design, block.id, (b) => ({ ...b, hidden: !b.hidden || undefined }) as Block))}
        />
        {block.type === "canvas" ? (
          <s-button icon="paint-brush-flat" onClick={() => list.onCanvas(block.id)}>
            Edit canvas
          </s-button>
        ) : (
          <>
            <s-button icon="edit" onClick={() => list.onCustomize(block.id)} accessibilityLabel={`Customize ${name}`}>
              Customize
            </s-button>
            {!NO_DESIGN.has(block.type) && (
              <s-button icon="paint-brush-flat" onClick={() => list.onDesign(block.id)} accessibilityLabel={`Design ${name}`}>
                Design
              </s-button>
            )}
          </>
        )}
        <s-button variant="tertiary" icon="menu-horizontal" commandFor={`pvc-more-${block.id}`} accessibilityLabel={`More actions for ${name}`} />
        <s-menu id={`pvc-more-${block.id}`} accessibilityLabel={`Actions for ${name}`}>
          {block.type === "canvas" && (
            <>
              <s-button icon="edit" onClick={() => list.onCustomize(block.id)}>
                Size and visibility
              </s-button>
              <s-button icon="paint-brush-flat" onClick={() => list.onDesign(block.id)}>
                Box design
              </s-button>
            </>
          )}
          {!meta?.single && (
            <s-button icon="duplicate" onClick={() => change(duplicateInPlace(design, block.id))}>
              Duplicate
            </s-button>
          )}
          {ZONES.filter((zone) => zone !== locateBlock(design, block.id)?.zone && canMoveTo(design, block.id, zone)).map((zone) => (
            <s-button key={zone} icon="arrow-right" onClick={() => change(moveBlock(design, block.id, zone, design[zone].length))}>
              Move to {ZONE_LABEL[zone]}
            </s-button>
          ))}
          <s-button icon="delete" tone="critical" onClick={() => change(removeBlock(design, block.id))}>
            Delete
          </s-button>
        </s-menu>
      </span>
      )}
    </div>
  );
}

function SortableRow({ block, list }: { block: Block; list: BlockListProps }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, isDragging } = useSortable({ id: block.id });
  return (
    <div ref={setNodeRef} data-pvc-id={block.id} className={`pvc-sortable${isDragging ? " is-dragging" : ""}`}>
      <Row
        block={block}
        list={list}
        handle={<Handle label={blockName(block)} bind={{ ref: setActivatorNodeRef, ...attributes, ...listeners }} />}
      />
    </div>
  );
}

const Insert = () => <div className="pvc-insert" aria-hidden="true" />;

function ZoneList({ zone, list, onAdd, target }: { zone: Zone; list: BlockListProps; onAdd: (zone: Zone) => void; target: DropTarget | null }) {
  const here = target?.zone === zone ? target.index : -1;
  const blocks = list.design[zone];
  const { setNodeRef, isOver } = useDroppable({ id: zoneDropId(zone) });
  return (
    <s-section heading={ZONE_LABEL[zone]}>
      <s-button slot="secondary-actions" icon="plus" onClick={() => onAdd(zone)}>
        Add block
      </s-button>
      <s-stack gap="small-200">
        <s-text color="subdued">{ZONE_HELP[zone]}</s-text>
        <SortableContext id={zone} items={blocks.map((block) => block.id)} strategy={stayPut}>
          <div ref={setNodeRef} className={`pvc-zone${isOver || here >= 0 ? " is-over" : ""}${blocks.length ? "" : " is-empty"}`}>
            {blocks.length === 0 ? (
              here >= 0 ? <Insert /> : <s-text color="subdued">No blocks. Drag one here or add one.</s-text>
            ) : (
              <>
                {blocks.map((block, index) => (
                  <Fragment key={block.id}>
                    {here === index && <Insert />}
                    <SortableRow block={block} list={list} />
                  </Fragment>
                ))}
                {here === blocks.length && <Insert />}
              </>
            )}
          </div>
        </SortableContext>
      </s-stack>
    </s-section>
  );
}

export function BlockList(props: BlockListProps & { header: ReactNode }) {
  const { design, change } = props;
  const [adding, setAdding] = useState<Zone | null>(null);
  const [active, setActive] = useState<string | null>(null);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const dndId = useId();
  const latest = useRef(design);
  latest.current = design;

  const [target, setTarget] = useState<DropTarget | null>(null);
  const targetRef = useRef<DropTarget | null>(null);
  const aim = (next: DropTarget | null) => {
    const last = targetRef.current;
    if (last?.zone === next?.zone && last?.index === next?.index) return;
    targetRef.current = next;
    setTarget(next);
  };
  /** The pointer's live y (null for keyboard drags). */
  const pointerY = useRef<number | null>(null);
  const follow = useRef<(event: PointerEvent) => void>(() => {});
  const onStart = ({ active: item, activatorEvent }: DragStartEvent) => {
    setActive(String(item.id));
    aim(null);
    pointerY.current = "clientY" in activatorEvent ? (activatorEvent as PointerEvent).clientY : null;
    if (pointerY.current !== null) {
      follow.current = (event) => (pointerY.current = event.clientY);
      window.addEventListener("pointermove", follow.current, { passive: true });
    }
  };
  // Track the landing spot while the pointer moves; nothing moves until the drop.
  const onMove = ({ active: item, over }: DragMoveEvent) => {
    const next = dropTarget(latest.current, item, over, pointerY.current);
    // Hide the line where the drop wouldn't change anything.
    aim(next && landing(latest.current, String(item.id), next) !== null ? next : null);
  };
  const stop = () => {
    window.removeEventListener("pointermove", follow.current);
    pointerY.current = null;
    setActive(null);
    aim(null);
  };
  const onEnd = ({ active: item, over }: DragEndEvent) => {
    const current = latest.current;
    const id = String(item.id);
    const spot = targetRef.current ?? dropTarget(current, item, over, pointerY.current);
    stop();
    if (!spot) return;
    const index = landing(current, id, spot);
    if (index === null) return;
    change(moveBlock(current, id, spot.zone, index));
  };

  // The add modal: opens once its zone is set, clears it when closed.
  const addModal = useRef<HTMLElementTagNameMap["s-modal"]>(null);
  useEffect(() => {
    if (adding) addModal.current?.showOverlay();
  }, [adding]);
  useEffect(() => {
    const modal = addModal.current;
    if (!modal) return;
    const closed = () => setAdding(null);
    modal.addEventListener("hide", closed);
    return () => modal.removeEventListener("hide", closed);
  }, []);

  const activeBlock = active ? locateBlock(design, active)?.block : undefined;

  return (
    <s-stack gap="base">
      {props.header}
      <s-modal ref={addModal as never} id="pvc-add-modal" size="large-100" heading={adding ? `Add a block to ${ZONE_LABEL[adding]}` : "Add a block"}>
        {adding && (
          <BlockPicker
            zone={adding}
            design={design}
            store={props.store}
            onPick={(type) => {
              const block = newBlock(type);
              change(insertBlock(design, adding, block));
              addModal.current?.hideOverlay();
              props.onAdded?.(block.id);
              if (type === "canvas") props.onCanvas(block.id);
            }}
          />
        )}
      </s-modal>
      <DndContext id={dndId} sensors={sensors} collisionDetection={collision} onDragStart={onStart} onDragMove={onMove} onDragOver={onMove} onDragEnd={onEnd} onDragCancel={stop}>
        {ZONES.map((zone) => (
          <ZoneList key={zone} zone={zone} list={props} onAdd={setAdding} target={target} />
        ))}
        <DragOverlay>{activeBlock ? <Row block={activeBlock} list={props} dragging handle={<span className="pvc-drag" aria-hidden="true"><s-icon type="drag-handle" color="subdued" /></span>} /> : null}</DragOverlay>
      </DndContext>
    </s-stack>
  );
}
