/**
 * ELX in the cart editor: works out what a design change was ("Checkout
 * button · Label", "from → to") so the guide can fly to that block and say it.
 */
import type { Block, CartDesign } from "../../packages/cart-core/src/types";
import type { GuideLine, GuideValue } from "../components/ElxGuide";
import { blockName } from "./design";

const COLOR = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

/** "buttonColor" → "Button color", "showCompareAt" → "Show compare at". */
function humanize(key: string) {
  const words = key.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ").toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function show(value: unknown): GuideValue | undefined {
  if (value === undefined || value === null || value === "") return { text: "empty" };
  if (typeof value === "boolean") return { text: value ? "On" : "Off" };
  if (typeof value === "number") return { text: String(value) };
  if (typeof value === "string") {
    if (COLOR.test(value)) return { text: value.toUpperCase(), color: value };
    const plain = value.replace(/\s+/g, " ").trim();
    return { text: plain.length > 26 ? `“${plain.slice(0, 24)}…”` : `“${plain}”` };
  }
  return undefined;
}

function caption(key: string, value: unknown) {
  if (typeof value === "string" && COLOR.test(value)) return "Changing color";
  if (typeof value === "boolean") return "Switching";
  if (typeof value === "number") return "Changing size";
  if (/style|box|font|radius|color|background/i.test(key)) return "Changing style";
  if (Array.isArray(value)) return "Changing items";
  return "Changing text";
}

/** The first changed field, descending one level into objects (box, styles). */
function changedField(before: Record<string, unknown>, after: Record<string, unknown>): { path: string[]; from: unknown; to: unknown } | null {
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
  for (const key of keys) {
    const a = before[key];
    const b = after[key];
    if (JSON.stringify(a) === JSON.stringify(b)) continue;
    const plain = (v: unknown) => v && typeof v === "object" && !Array.isArray(v);
    if (plain(a) || plain(b)) {
      const inner = changedField((a ?? {}) as Record<string, unknown>, (b ?? {}) as Record<string, unknown>);
      if (inner) return { path: [key, ...inner.path], from: inner.from, to: inner.to };
    }
    return { path: [key], from: a, to: b };
  }
  return null;
}

/** Where the change is in the preview: a block id, "header", "footer" or "drawer". */
export interface GuideChange {
  target: string;
  line: Omit<GuideLine, "id">;
}

function lineFor(where: string, field: { path: string[]; from: unknown; to: unknown }): Omit<GuideLine, "id"> {
  const key = field.path[field.path.length - 1];
  const name = field.path.length > 1 && !/^\d+$/.test(key) ? `${humanize(field.path[0])} · ${humanize(key)}` : humanize(field.path[0]);
  const to = show(field.to);
  const from = show(field.from);
  return {
    caption: caption(key, field.to),
    text: `${where} · ${name}`,
    from: to && from ? from : undefined,
    to,
    pose: typeof field.to === "boolean" ? "wink" : "point",
  };
}

const ZONES = ["body", "footer", "empty"] as const;

export function describeChange(before: CartDesign, after: CartDesign): GuideChange | null {
  if (before === after) return null;
  // Blocks: added, removed, moved or edited.
  const all = (design: CartDesign) => ZONES.flatMap((zone) => design[zone].map((block) => ({ zone, block })));
  const old = new Map(all(before).map((entry) => [entry.block.id, entry]));
  const next = all(after);
  for (const entry of next) {
    const prev = old.get(entry.block.id);
    if (!prev) return { target: entry.block.id, line: { caption: "New block", text: `${blockName(entry.block)} added`, pose: "cheer" } };
    if (prev.block !== entry.block && JSON.stringify(prev.block) !== JSON.stringify(entry.block)) {
      const field = changedField(prev.block as unknown as Record<string, unknown>, entry.block as unknown as Record<string, unknown>);
      if (field?.path[0] === "hidden")
        return { target: entry.block.id, line: { caption: "Switching", text: `${blockName(entry.block)} ${entry.block.hidden ? "hidden" : "shown"}`, pose: "wink" } };
      if (field) return { target: entry.block.id, line: lineFor(blockName(entry.block as Block), field) };
    }
  }
  if (next.length < old.size) return { target: "drawer", line: { caption: "Removed", text: "Block removed", pose: "wave" } };
  for (const zone of ZONES) {
    const a = before[zone].map((block) => block.id).join();
    const b = after[zone].map((block) => block.id).join();
    if (a !== b) {
      const moved = after[zone].find((block, index) => before[zone][index]?.id !== block.id);
      return { target: moved?.id ?? "drawer", line: { caption: "New order", text: `${moved ? blockName(moved) : "Block"} moved`, pose: "point" } };
    }
  }
  const sections: [keyof CartDesign, string, string][] = [
    ["header", "Header", "header"],
    ["footerBox", "Footer panel", "footer"],
    ["tokens", "Drawer design", "drawer"],
    ["behavior", "Drawer settings", "drawer"],
  ];
  for (const [key, label, target] of sections) {
    const field = changedField({ [key]: before[key] } as Record<string, unknown>, { [key]: after[key] } as Record<string, unknown>);
    if (field) return { target, line: lineFor(label, { ...field, path: field.path.length > 1 ? field.path.slice(1) : field.path }) };
  }
  if (before.customCss !== after.customCss) return { target: "drawer", line: { caption: "Custom CSS", text: "Your CSS is applied", pose: "wink" } };
  return null;
}
