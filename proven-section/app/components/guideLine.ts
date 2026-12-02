import type { SettingDef, Settings } from "../widgets/registry";
import type { GuideLine, GuideValue } from "./ElxGuide";

const COLOR = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

/** A setting value as the guide shows it ("28 px", a color dot, "On"). */
function show(def: SettingDef | undefined, value: unknown): GuideValue | undefined {
  if (value === undefined || value === null || value === "") return { text: "empty" };
  if (typeof value === "boolean") return { text: value ? "On" : "Off" };
  if (typeof value === "number") return { text: `${value}${def?.unit ? ` ${def.unit}` : ""}` };
  const text = String(value);
  if (COLOR.test(text)) return { text: text.toUpperCase(), color: text };
  const option = def?.options?.find((o) => o.value === text);
  if (option) return { text: option.label };
  const plain = text.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  return { text: plain.length > 26 ? `“${plain.slice(0, 24)}…”` : `“${plain}”` };
}

function caption(def: SettingDef | undefined) {
  switch (def?.type) {
    case "color":
      return "Changing color";
    case "range":
    case "number":
      return "Changing size";
    case "checkbox":
      return "Switching";
    case "select":
    case "radio":
      return "Changing layout";
    case "image_picker":
    case "url":
    case "product":
    case "collection":
      return "Changing content";
    default:
      return "Changing text";
  }
}

let nextId = 1;

/**
 * What ELX says when one setting changes. Text fields keep one bubble while
 * typing (same id for the same field within 1.5 s).
 */
export function lineForSetting(
  defs: SettingDef[],
  id: string,
  from: unknown,
  to: unknown,
  last: GuideLine | null,
): GuideLine {
  const def = defs.find((d) => d.id === id);
  const label = def?.label || id;
  const typing = def && !["color", "checkbox", "select", "radio", "range"].includes(def.type);
  const keep = last && last.text === label && typing;
  const line: GuideLine = {
    id: keep ? last.id : nextId++,
    caption: caption(def),
    text: label,
    to: show(def, to),
    pose: def?.type === "color" ? "love" : def?.type === "checkbox" ? "wink" : "point",
  };
  // Typing: the bubble keeps the first "from" while it updates.
  line.from = keep ? last.from : typing ? undefined : show(def, from);
  return line;
}

export function lineFor(text: string, caption?: string, pose: GuideLine["pose"] = "celebrate"): GuideLine {
  return { id: nextId++, text, caption, pose };
}

export type { Settings };
