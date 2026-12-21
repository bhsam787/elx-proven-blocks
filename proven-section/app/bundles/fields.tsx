/**
 * Small shared pieces of the bundle editor: catalog context, product lists,
 * deal field, proof notes, sortable list.
 */
import { createContext, useContext, useId, useState, type ReactNode } from "react";
import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { Deal } from "../../packages/bundle-core/src/types";
import { PolarisField, PolarisSelect } from "../widgets/SettingsForm";
import { pickCollections, pickProducts, trimNumber, type CatalogProduct } from "./lib";

/* ---------- Catalog: every product the editor knows (names, photos, prices) ---------- */

export interface Catalog {
  byId: Record<string, CatalogProduct>;
  add: (products: CatalogProduct[]) => void;
  format: (minor: number) => string;
  /** Points at a part in the preview (tier id, item id, "heading"…). */
  focus: (part: string | null) => void;
}

export const CatalogContext = createContext<Catalog>({ byId: {}, add: () => {}, format: (minor) => String(minor / 100), focus: () => {} });
export const useCatalog = () => useContext(CatalogContext);

/* ---------- Proof note ---------- */

export function ProofNote({ children, tone = "proof" }: { children: ReactNode; tone?: "proof" | "caution" }) {
  return (
    <p className={`pvb-proofnote is-${tone}`}>
      <span aria-hidden="true">{tone === "proof" ? "🏆" : "⚠️"}</span>
      <span>{children}</span>
    </p>
  );
}

/* ---------- Products ---------- */

/** A picked list of products (ids), with names and photos from the catalog. */
export function ProductList({
  label,
  ids,
  onChange,
  max,
  details,
  empty = "No products yet.",
  fromCollections = false,
}: {
  label: string;
  ids: string[];
  onChange: (ids: string[]) => void;
  max?: number;
  /** Also offer "From a collection": adds a collection's products (a one-time copy). */
  fromCollections?: boolean;
  details?: string;
  empty?: string;
}) {
  const catalog = useCatalog();
  const pick = async () => {
    try {
      const picked = await pickProducts(ids, max === 1 ? false : max ?? true);
      if (!picked) return;
      catalog.add(picked);
      onChange(picked.map((product) => product.id).slice(0, max ?? 250));
    } catch {
      shopify.toast.show("The product picker couldn't open. Try again.", { isError: true });
    }
  };
  const [loading, setLoading] = useState(false);
  const pickCollection = async () => {
    try {
      const picked = await pickCollections([]);
      if (!picked?.length) return;
      setLoading(true);
      const response = await fetch("/app/api/collection-products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ collectionIds: picked.map((collection) => collection.id) }),
      });
      const result = (await response.json()) as { products: CatalogProduct[]; error?: string };
      if (result.error) return shopify.toast.show(result.error, { isError: true });
      const fresh = result.products.filter((product) => !ids.includes(product.id));
      if (!fresh.length) return shopify.toast.show("No new products in that collection.");
      catalog.add(fresh);
      onChange([...ids, ...fresh.map((product) => product.id)].slice(0, max ?? 250));
      shopify.toast.show(`${fresh.length} ${fresh.length === 1 ? "product" : "products"} added`);
    } catch {
      shopify.toast.show("The collection couldn't be read. Try again.", { isError: true });
    } finally {
      setLoading(false);
    }
  };
  return (
    <s-stack gap="small-200">
      <s-stack direction="inline" gap="small-200" alignItems="center" justifyContent="space-between">
        <s-text type="strong">{label}</s-text>
        <s-stack direction="inline" gap="small-200">
          {fromCollections && (
            <s-button icon="collection" loading={loading || undefined} onClick={() => void pickCollection()}>
              From a collection
            </s-button>
          )}
          <s-button icon="product" onClick={() => void pick()}>
            {ids.length ? "Change" : max === 1 ? "Pick a product" : "Pick products"}
          </s-button>
        </s-stack>
      </s-stack>
      {ids.length ? (
        <ul className="pvc-picks">
          {ids.map((id) => {
            const product = catalog.byId[id];
            return (
              <li key={id}>
                {product?.image ? <img src={product.image} alt="" width={36} height={36} /> : <span className="pvc-picks__ph" />}
                <s-text>{product?.title ?? `Product ${id}`}</s-text>
                <s-button
                  variant="tertiary"
                  icon="x"
                  accessibilityLabel={`Remove ${product?.title ?? "product"}`}
                  onClick={() => onChange(ids.filter((other) => other !== id))}
                />
              </li>
            );
          })}
        </ul>
      ) : (
        <s-text color="subdued">{empty}</s-text>
      )}
      {details && <s-text color="subdued">{details}</s-text>}
    </s-stack>
  );
}

/* ---------- Deal ---------- */

const DEAL_TYPES = [
  { value: "percent", label: "% off" },
  { value: "amount", label: "Amount off" },
  { value: "price", label: "Fixed price" },
  { value: "none", label: "No discount" },
];

/** Deal type + value. Amounts are typed in the shop currency, stored in minor units. */
export function DealField({ label, deal, onChange, percentMax = 100, details }: {
  label: string;
  deal: Deal;
  onChange: (deal: Deal) => void;
  percentMax?: number;
  details?: string;
}) {
  const shown = deal.type === "percent" ? trimNumber(deal.value) : deal.type === "none" ? "" : trimNumber(deal.value / 100);
  // The hint sits under the whole row, so the select and the number field line up.
  return (
    <div className="pvb-dealwrap">
      <div className="pvb-deal">
        <PolarisSelect
          label={label}
          value={deal.type}
          options={DEAL_TYPES}
          onValue={(type) => onChange({ type: type as Deal["type"], value: type === "none" ? 0 : type === deal.type ? deal.value : type === "percent" ? 10 : 500 })}
        />
        {deal.type !== "none" && (
          <PolarisField
            kind="number"
            label={deal.type === "percent" ? "Percent" : deal.type === "amount" ? "Amount off" : "Bundle price"}
            value={shown}
            min={0}
            max={deal.type === "percent" ? percentMax : undefined}
            step={deal.type === "percent" ? 0.5 : 0.01}
            onValue={(raw) => {
              const number = Math.max(0, Number(raw) || 0);
              onChange({ type: deal.type, value: deal.type === "percent" ? Math.min(percentMax, number) : Math.round(number * 100) });
            }}
          />
        )}
      </div>
      {details && <s-text color="subdued">{details}</s-text>}
    </div>
  );
}

/* ---------- Sortable list (drag handle + keyboard) ---------- */

function SortableItem({ id, children, label }: { id: string; children: (handle: ReactNode) => ReactNode; label: string }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id });
  const handle = (
    <button type="button" className="pvb-handle" ref={setActivatorNodeRef} aria-label={`Drag to reorder ${label}`} {...attributes} {...listeners}>
      <s-icon type="drag-handle" color="subdued" />
    </button>
  );
  return (
    <div
      ref={setNodeRef}
      className={`pvb-sortable${isDragging ? " is-dragging" : ""}`}
      style={{ transform: CSS.Transform.toString(transform), transition }}
    >
      {children(handle)}
    </div>
  );
}

export function SortableList<T extends { id: string }>({
  items,
  onReorder,
  label,
  render,
}: {
  items: T[];
  onReorder: (items: T[]) => void;
  label: (item: T) => string;
  render: (item: T, index: number, handle: ReactNode) => ReactNode;
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const id = useId();
  const onEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const from = items.findIndex((item) => item.id === active.id);
    const to = items.findIndex((item) => item.id === over.id);
    if (from >= 0 && to >= 0) onReorder(arrayMove(items, from, to));
  };
  return (
    <DndContext id={id} sensors={sensors} collisionDetection={closestCenter} onDragEnd={onEnd}>
      <SortableContext items={items.map((item) => item.id)} strategy={verticalListSortingStrategy}>
        <div className="pvb-list">
          {items.map((item, index) => (
            <SortableItem key={item.id} id={item.id} label={label(item)}>
              {(handle) => render(item, index, handle)}
            </SortableItem>
          ))}
        </div>
      </SortableContext>
    </DndContext>
  );
}
