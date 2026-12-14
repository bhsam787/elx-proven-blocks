/**
 * "+ Add block": a large modal with a live preview of every block type,
 * rendered by the storefront renderer with this drawer's design tokens and
 * the sample cart (mountPreview `fragment`: the block alone, at a 340 px phone width).
 * Cards render lazily as they scroll into view.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import type { BlockType, CartDesign, Zone } from "../../packages/cart-core/src/types";
import { canAdd } from "../../packages/cart-core/src/blocks";
import { mountPreview } from "../../packages/cart-renderer/src/preview";
import { sampleCart as demoCart } from "../../packages/cart-renderer/src/sample";
import { useFieldValue } from "../components/useFieldValue";
import { BLOCK_META, newBlock, ZONE_LABEL } from "./design";
import { moneyFormatFor } from "./Preview";
import { BLOCK_PROOF } from "./proof";
import { sampleCards, sampleCart, type PreviewProduct } from "./sample";

export interface PickerStore {
  /** "My store" products; null = the Northwind demo. */
  products: PreviewProduct[] | null;
  currency: string;
  moneyFormat?: string;
}

const GROUPS: { id: string; label: string }[] = [
  { id: "cart", label: "Cart essentials" },
  { id: "grow", label: "Grow order value" },
  { id: "trust", label: "Trust" },
  { id: "content", label: "Content" },
];

/** "+4.1% · 7 wins" from the proof line. */
function proofChip(type: BlockType): string | null {
  const line = BLOCK_PROOF[type];
  if (!line) return null;
  const lift = line.match(/\+\d+(?:\.\d+)?%/)?.[0];
  const wins = line.match(/won (\d+)/i)?.[1];
  if (!lift) return null;
  return wins ? `${lift} · ${wins} wins` : `${lift} in a test`;
}

const CAUTION: Partial<Record<BlockType, string>> = {
  gift: "Free gift needs a discount",
  rewards: "Set rewards up in Shopify too",
  addon: "Charged at its real price",
};

const zoneList = (zones: Zone[]) => zones.map((zone) => ZONE_LABEL[zone]).join(", ");

function reasonFor(design: CartDesign, type: BlockType, zone: Zone): string | null {
  if (canAdd(design, type, zone)) return null;
  const meta = BLOCK_META[type];
  if (!meta.zones.includes(zone)) return `Not for ${ZONE_LABEL[zone]}: fits ${zoneList(meta.zones)}`;
  return "Already in this drawer";
}

/** Every card's stage is this tall; the block is scaled to fit inside it. */
const STAGE_HEIGHT = 190;
const STAGE_PAD = 18;
const RENDER_WIDTH = 340;
/** Below this scale a tall block is cropped (with a fade) instead of shrunk further. */
const MIN_SCALE = 0.42;

/** One block, alone, as it renders in this drawer. */
function BlockThumb({ design, type, zone, store }: { design: CartDesign; type: BlockType; zone: Zone; store: PickerStore }) {
  const stage = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [width, setWidth] = useState(0);
  const [height, setHeight] = useState(0);
  /** Rendered but empty: the block only shows when it applies (e.g. savings). */
  const [blank, setBlank] = useState(false);

  useEffect(() => {
    const element = stage.current;
    if (!element) return;
    const resize = new ResizeObserver(() => setWidth(element.clientWidth));
    resize.observe(element);
    setWidth(element.clientWidth);
    const seen = new IntersectionObserver((entries) => entries.some((entry) => entry.isIntersecting) && setVisible(true), { rootMargin: "300px" });
    seen.observe(element);
    return () => {
      resize.disconnect();
      seen.disconnect();
    };
  }, []);

  useEffect(() => {
    const element = host.current;
    if (!element || !visible) return;
    const block = newBlock(type);
    const only: CartDesign = { ...design, body: [], footer: [], empty: [], [zone]: [block] };
    const empty = zone === "empty";
    const currency = store.currency || "USD";
    const handle = mountPreview(element, only, {
      device: "phone",
      interactive: false,
      shell: false,
      fragment: true,
      products: store.products?.length ? sampleCards(store.products) : undefined,
      cart: store.products?.length ? sampleCart(store.products, currency, empty) : demoCart(empty ? "empty" : "full", { currency }),
      moneyFormat: moneyFormatFor(currency, store.moneyFormat),
      currency,
    });
    const measure = new ResizeObserver(() => setHeight(element.offsetHeight));
    measure.observe(element);
    // Fonts and images settle after mount.
    const timer = window.setTimeout(() => {
      setHeight(element.offsetHeight);
      setBlank(element.offsetHeight === 0);
    }, 400);
    return () => {
      clearTimeout(timer);
      measure.disconnect();
      handle.destroy();
    };
    // The design is read once per open: the picker shows the drawer as it is now.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, type, zone]);

  const room = STAGE_HEIGHT - STAGE_PAD * 2;
  const fitWidth = width ? Math.min(1, (width - STAGE_PAD * 2) / RENDER_WIDTH) : 0.55;
  const scale = height ? Math.max(MIN_SCALE, Math.min(fitWidth, room / height)) : fitWidth;
  const real = height * scale;
  const shown = height ? Math.min(room, real) : blank ? 64 : room;
  return (
    <div ref={stage} className={`pvc-bthumb${real > room + 1 ? " is-cropped" : ""}`} style={{ height: STAGE_HEIGHT, padding: STAGE_PAD }} aria-hidden="true">
      <div className="pvc-bthumb__panel" style={{ width: Math.round(RENDER_WIDTH * scale), height: Math.round(shown) }}>
        {!height && !blank && <div className="pvc-bthumb__skeleton" />}
        {blank && <span className="pvc-bthumb__blank">Shows when it applies to the cart</span>}
        <div ref={host} className="pvc-bthumb__host" style={{ width: RENDER_WIDTH, transform: `scale(${scale})` }} />
      </div>
    </div>
  );
}

export function BlockPicker({
  zone,
  design,
  store,
  onPick,
}: {
  zone: Zone;
  design: CartDesign;
  store: PickerStore;
  onPick: (type: BlockType) => void;
}) {
  const [group, setGroup] = useState("all");
  const [query, setQuery] = useState("");
  const searchRef = useFieldValue<HTMLElement & { value: string }>("input", query, setQuery);
  const grid = useRef<HTMLDivElement>(null);

  const types = useMemo(() => {
    const all = Object.keys(BLOCK_META) as BlockType[];
    // Addable first, then the rest (disabled with a reason).
    return [...all.filter((type) => canAdd(design, type, zone)), ...all.filter((type) => !canAdd(design, type, zone))];
  }, [design, zone]);
  const needle = query.trim().toLowerCase();
  const shown = types.filter(
    (type) =>
      (group === "all" || BLOCK_META[type].group === group) &&
      (!needle || `${BLOCK_META[type].label} ${BLOCK_META[type].description}`.toLowerCase().includes(needle)),
  );
  const count = (id: string) => types.filter((type) => id === "all" || BLOCK_META[type].group === id).length;

  // Arrow keys move between cards; Enter (native button) adds.
  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const cards = [...(grid.current?.querySelectorAll<HTMLButtonElement>(".pvc-bcard") ?? [])];
    const at = cards.indexOf(document.activeElement as HTMLButtonElement);
    if (at < 0) return;
    const columns = Math.max(1, cards.filter((card) => card.offsetTop === cards[0].offsetTop).length);
    const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: columns, ArrowUp: -columns }[event.key];
    if (!step) return;
    event.preventDefault();
    cards[Math.max(0, Math.min(cards.length - 1, at + step))]?.focus();
  };

  return (
    <div className="pvc-addm">
      <div className="pvc-addm__side">
        <s-search-field ref={searchRef as never} label="Search blocks" labelAccessibilityVisibility="exclusive" placeholder="Search blocks" />
        <nav className="pvc-addm__cats" aria-label="Block categories">
          {[{ id: "all", label: "All blocks" }, ...GROUPS].map((item) => (
            <button key={item.id} type="button" className="pvc-addm__cat" aria-pressed={group === item.id} onClick={() => setGroup(item.id)}>
              <span>{item.label}</span>
              <span className="pvc-addm__count">{count(item.id)}</span>
            </button>
          ))}
        </nav>
      </div>
      {/* Arrow keys between the card buttons inside. */}
      {/* eslint-disable-next-line jsx-a11y/no-static-element-interactions */}
      <div ref={grid} className="pvc-addm__grid" onKeyDown={onKeyDown}>
        {shown.length === 0 && <s-text color="subdued">No blocks match “{query}”.</s-text>}
        {shown.map((type) => {
          const meta = BLOCK_META[type];
          const reason = reasonFor(design, type, zone);
          const proof = proofChip(type);
          return (
            <button
              key={type}
              type="button"
              className={`pvc-bcard${reason ? " is-disabled" : ""}`}
              aria-disabled={reason ? true : undefined}
              aria-label={reason ? `${meta.label}: ${reason}` : `Add ${meta.label}: ${meta.description}`}
              onClick={() => !reason && onPick(type)}
            >
              <BlockThumb design={design} type={type} zone={meta.zones.includes(zone) ? zone : meta.zones[0]} store={store} />
              <span className="pvc-bcard__info">
                <span className="pvc-bcard__title">
                  <s-icon type={meta.icon as never} color="subdued" />
                  <span className="pvc-bcard__name">{meta.label}</span>
                  {!reason && (
                    <span className="pvc-bcard__add" aria-hidden="true">
                      + Add
                    </span>
                  )}
                </span>
                <span className="pvc-bcard__desc">{meta.description}</span>
                <span className="pvc-bcard__badges">
                  {proof && (
                    <s-badge tone="success" icon="reward">
                      {proof}
                    </s-badge>
                  )}
                  {meta.single && !proof && !reason && <s-badge>One per drawer</s-badge>}
                </span>
                {(reason || CAUTION[type] || (meta.single && proof)) && (
                  <span className={`pvc-bcard__note${reason ? " is-reason" : ""}`}>{reason ?? CAUTION[type] ?? "One per drawer"}</span>
                )}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
