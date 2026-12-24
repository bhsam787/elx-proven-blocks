import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { CustomIconTiles, FilePicker, type FileKind } from "./CustomIcon";
import { Icon, hasIcon } from "../components/Icon";
import type { SettingDef, Settings } from "./registry";
import { fieldApplies } from "./showIf";

/* ---------- Polaris fields, wired for React 18 ----------
 * React 18 writes props on custom elements as attributes, and Polaris maps the
 * `value` / `checked` / `pressed` attributes to the *default* value. So the live
 * value is pushed as a property (undo, presets and list moves show up in the
 * field), and the fields' `input` / `change` / `remove` events are listened to
 * natively. A field being typed in keeps its own draft until it loses focus. */

const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

type Live = HTMLElement & Record<string, unknown>;

function usePolaris(props: Record<string, unknown>, events: Record<string, (element: Live) => void> = {}) {
  const ref = useRef<Live>(null);
  const handlers = useRef(events);
  handlers.current = events;
  const latest = useRef(props);
  latest.current = props;
  useIsoLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const apply = () => {
      for (const [key, value] of Object.entries(latest.current)) {
        if (element[key] === value) continue;
        if (key === "value" && element.matches(":focus-within")) continue;
        element[key] = value;
      }
    };
    const tag = element.localName;
    // Before Polaris defines the element, a property would shadow its setter for good: wait for it.
    if (customElements.get(tag)) apply();
    else void customElements.whenDefined(tag).then(apply);
  });
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const off = Object.keys(handlers.current).map((name) => {
      const listener = () => handlers.current[name]?.(element);
      element.addEventListener(name, listener);
      return () => element.removeEventListener(name, listener);
    });
    return () => off.forEach((stop) => stop());
  }, []);
  return ref;
}

type FieldKind = "text" | "textarea" | "number" | "color";

/** A Polaris text, text area, number or color field. `onValue` gets the field's string value. */
export function PolarisField({
  kind = "text",
  label,
  value,
  onValue,
  details,
  placeholder,
  rows,
  hideLabel = false,
  min,
  max,
  step,
  maxLength,
}: {
  kind?: FieldKind;
  label: string;
  value: string;
  onValue: (value: string) => void;
  details?: string;
  placeholder?: string;
  rows?: number;
  hideLabel?: boolean;
  min?: number;
  max?: number;
  step?: number;
  maxLength?: number;
}) {
  const current = useRef(value);
  current.current = value;
  const emit = (element: Live) => {
    const next = String(element.value ?? "");
    if (next !== current.current) onValue(next);
  };
  const ref = usePolaris({ value }, { input: emit, change: emit });
  const common = {
    ref: ref as never,
    label,
    value,
    details: details || undefined,
    placeholder: placeholder || undefined,
    labelAccessibilityVisibility: hideLabel ? ("exclusive" as const) : undefined,
  };
  if (kind === "textarea") return <s-text-area {...common} rows={rows ?? 3} />;
  if (kind === "number") return <s-number-field {...common} min={min} max={max} step={step} />;
  if (kind === "color") return <s-color-field {...common} />;
  return <s-text-field {...common} maxLength={maxLength} autocomplete="off" />;
}

/** A Polaris select. */
export function PolarisSelect({
  label,
  value,
  options,
  onValue,
  details,
  hideLabel = false,
  icon,
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onValue: (value: string) => void;
  details?: string;
  hideLabel?: boolean;
  /** Polaris icon shown inside the select (e.g. "sort"). */
  icon?: string;
}) {
  const current = useRef(value);
  current.current = value;
  const emit = (element: Live) => {
    const next = String(element.value ?? "");
    if (next !== current.current) onValue(next);
  };
  const ref = usePolaris({ value }, { input: emit, change: emit });
  return (
    <s-select ref={ref as never} label={label} value={value} details={details || undefined} labelAccessibilityVisibility={hideLabel ? "exclusive" : undefined} icon={icon as never}>
      {options.map((option) => (
        <s-option key={option.value} value={option.value}>
          {option.label}
        </s-option>
      ))}
    </s-select>
  );
}

/** A Polaris switch. */
export function PolarisSwitch({
  label,
  checked,
  onValue,
  details,
}: {
  label: string;
  checked: boolean;
  onValue: (checked: boolean) => void;
  details?: string;
}) {
  const current = useRef(checked);
  current.current = checked;
  const emit = (element: Live) => {
    const next = Boolean(element.checked);
    if (next !== current.current) onValue(next);
  };
  const ref = usePolaris({ checked }, { input: emit, change: emit });
  return <s-switch ref={ref as never} label={label} checked={checked || undefined} details={details || undefined} />;
}

/** A Polaris press button whose pressed state always follows `pressed`. */
export function Press({
  pressed,
  onPress,
  icon,
  accessibilityLabel,
  disabled,
  children,
}: {
  pressed: boolean;
  onPress: () => void;
  icon?: string;
  accessibilityLabel?: string;
  disabled?: boolean;
  children?: ReactNode;
}) {
  const ref = usePolaris({ pressed });
  const latest = useRef(pressed);
  latest.current = pressed;
  return (
    <s-press-button
      ref={ref as never}
      pressed={pressed || undefined}
      icon={icon as never}
      accessibilityLabel={accessibilityLabel}
      disabled={disabled || undefined}
      onClick={() => {
        onPress();
        // The button flips itself on click: put it back to what the state says.
        window.setTimeout(() => {
          const element = ref.current;
          if (element && element.pressed !== latest.current) element.pressed = latest.current;
        }, 0);
      }}
    >
      {children}
    </s-press-button>
  );
}

/** One-of-several choice as Polaris press buttons (a segmented control). */
export function Segmented({
  label,
  value,
  options,
  onValue,
  fill = false,
  toolbar = false,
}: {
  label: string;
  value: string | undefined;
  options: {
    value: string;
    label?: ReactNode;
    icon?: string;
    title?: string;
  }[];
  /** A second press on the chosen option gives `undefined` only when the caller allows it (it decides). */
  onValue: (value: string) => void;
  fill?: boolean;
  /** Compact track look for preview toolbars (selected option = raised white chip). */
  toolbar?: boolean;
}) {
  if (toolbar)
    return (
      <div className="pv-tseg" role="group" aria-label={label}>
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            className="pv-tseg__opt"
            aria-pressed={value === option.value}
            title={option.title}
            aria-label={option.title}
            onClick={() => onValue(option.value)}
          >
            {option.icon && <s-icon type={option.icon as never} />}
            {option.label}
          </button>
        ))}
      </div>
    );
  return (
    <div className={`pve-seg${fill ? " is-fill" : ""}`} role="group" aria-label={label}>
      {options.map((option) => (
        <Press
          key={option.value}
          pressed={value === option.value}
          icon={option.icon}
          accessibilityLabel={option.title ?? (typeof option.label === "string" ? option.label : option.value)}
          onPress={() => onValue(option.value)}
        >
          {option.label}
        </Press>
      ))}
    </div>
  );
}

/** A removable Polaris chip. */
function RemovableChip({ label, onRemove }: { label: string; onRemove: () => void }) {
  const ref = usePolaris({}, { remove: () => onRemove() });
  return (
    <s-clickable-chip ref={ref as never} removable accessibilityLabel={`Remove ${label}`}>
      {label}
    </s-clickable-chip>
  );
}

/* ---------- Groups ---------- */

interface Group {
  title: string;
  settings: SettingDef[];
  /** "Photo 1", "Photo 2"…: one repeatable list (the items share their fields). */
  list?: { noun: string; items: Group[] };
}

/** Splits the definition at its "header" entries into groups. */
function groupSettings(defs: SettingDef[], hidden: string[] = []): Group[] {
  const groups: Group[] = [];
  for (const setting of defs) {
    // "Design style" (look) is picked in the Design card above the form, not here.
    if (setting.id === "look" || (setting.id && hidden.includes(setting.id))) continue;
    if (setting.type === "header") groups.push({ title: setting.content ?? "", settings: [] });
    else {
      if (!groups.length) groups.push({ title: "Content", settings: [] });
      groups[groups.length - 1].settings.push(setting);
    }
  }
  return listGroups(groups.filter((group) => group.settings.length));
}

const NUMBERED = /^(.*\S)\s+(\d+)$/;
const stem = (group: Group) => group.settings.map((setting) => `${setting.type}:${(setting.id ?? "").replace(/_?\d+$/, "")}`).join("|");
/** Runs of "Noun 1", "Noun 2"… with the same fields become one list group. */
function listGroups(groups: Group[]): Group[] {
  const out: Group[] = [];
  for (let i = 0; i < groups.length; i++) {
    const match = groups[i].title.match(NUMBERED);
    if (!match) {
      out.push(groups[i]);
      continue;
    }
    const items = [groups[i]];
    while (i + 1 < groups.length) {
      const next = groups[i + 1].title.match(NUMBERED);
      if (!next || next[1] !== match[1] || stem(groups[i + 1]) !== stem(groups[i])) break;
      items.push(groups[++i]);
    }
    if (items.length < 2) out.push(items[0]);
    // Titles key the groups: "Add-ons" may already be a plain group's title.
    else
      out.push({
        title: groups.some((g) => g.title === plural(match[1])) ? `${match[1]} list` : plural(match[1]),
        settings: items.flatMap((item) => item.settings),
        list: { noun: match[1], items },
      });
  }
  return out;
}
const plural = (noun: string) => (/[^aeiou]y$/i.test(noun) ? `${noun.slice(0, -1)}ies` : /(s|x|ch|sh)$/i.test(noun) ? `${noun}es` : `${noun}s`);

/** The section's own "Style" group: shown in the Design tab, not with the content. */
const isStyleGroup = (title: string) => /^(style|design|look)$/i.test(title.trim());
export function styleDefs(defs: SettingDef[]): SettingDef[] {
  return groupSettings(defs)
    .filter((group) => isStyleGroup(group.title))
    .flatMap((group) => group.settings);
}

/** What an emptied list item gets (ranges and choices keep their defaults). */
const emptyValue = (setting: SettingDef) =>
  setting.type === "checkbox" ? false : ["range", "number", "select", "radio"].includes(setting.type) ? (setting.default ?? null) : "";
/** An item counts as used once a merchant-facing field has something in it. */
const hasContent = (item: Group, values: Settings) =>
  item.settings.some((setting) => {
    if (!setting.id || ["range", "number", "select", "radio", "checkbox", "color"].includes(setting.type)) return false;
    const value = values[setting.id];
    return (
      value !== undefined &&
      value !== null &&
      String(value)
        .replace(/<[^>]+>/g, "")
        .trim() !== ""
    );
  });
/** "adidas-classic-backpack" → "Adidas classic backpack" (product settings store the handle only). */
const humanHandle = (handle: string) => {
  const words = handle.replace(/^\/?(products|collections)\//, "").replace(/[-_]+/g, " ").trim();
  return words ? words[0].toUpperCase() + words.slice(1) : "";
};
const short = (text: string) => (text.length > 42 ? `${text.slice(0, 40)}…` : text);
/** A short name for an item: its picked product, else its first filled text. */
const summary = (item: Group, values: Settings) => {
  for (const setting of item.settings) {
    if (!setting.id || setting.type !== "product") continue;
    const name = humanHandle(String(values[setting.id] ?? ""));
    if (name) return short(name);
  }
  for (const setting of item.settings) {
    if (!setting.id || !["text", "textarea", "richtext", "inline_richtext"].includes(setting.type)) continue;
    const text = String(values[setting.id] ?? "")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (text) return short(text);
  }
  return "";
};

/** Polaris icons for the setting groups. */
const GROUP_ICON = (title: string) => {
  const t = title.toLowerCase();
  if (t.includes("style") || t.includes("color") || t.includes("design")) return "paint-brush-flat";
  if (t.includes("ship") || t.includes("deliver")) return "delivery";
  if (t.includes("review")) return "star";
  if (t.includes("layout")) return "layout-section";
  if (t.includes("photo") || t.includes("image") || t.includes("slide")) return "image";
  if (t.includes("button") || t.includes("link")) return "button";
  return "text-block";
};

/** Small controls that sit two to a row when the settings column is wide. */
const HALF = new Set(["color", "range", "number", "select", "checkbox"]);

/** Fields in a grid (two to a row where they're small). */
export function FieldGrid({ defs, values, onChange }: { defs: SettingDef[]; values: Settings; onChange: (id: string, value: unknown) => void }) {
  return (
    <div className="pve-fields">
      {defs.filter((setting) => fieldApplies(setting, values)).map((setting, index) => (
        <div key={setting.id ?? `p-${index}`} className={`pve-cell${HALF.has(setting.type) ? " is-half" : ""}`}>
          <Field setting={setting} value={setting.id ? values[setting.id] : undefined} onChange={(value) => setting.id && onChange(setting.id, value)} />
        </div>
      ))}
    </div>
  );
}

/** "Photo 1…8" as a list: only the used items, add, move, remove. */
/** "Place on photo": the editor sets a hotspot's x/y by a click on the preview photo. */
export type PlaceRequest = { x: string; y: string; label: string };
const PlaceContext = createContext<((request: PlaceRequest) => void) | null>(null);

function ListGroup({
  group,
  values,
  onChange,
  onChangeMany,
  onShown,
}: {
  group: Group & { list: NonNullable<Group["list"]> };
  values: Settings;
  onChange: (id: string, value: unknown) => void;
  onChangeMany: (patch: Settings, label: string, moves: Record<string, string | null>) => void;
  /** How many items the list shows (added empty ones included), for the group's count badge. */
  onShown?: (shown: number | null) => void;
}) {
  const { noun, items } = group.list;
  const used = items.reduce((last, item, index) => (hasContent(item, values) ? index + 1 : last), 0);
  const [extra, setExtra] = useState(0);
  // An added item that gets filled in counts as used: no extra empty one appears.
  useEffect(() => setExtra(0), [used]);
  const shown = Math.min(items.length, Math.max(1, used + extra));
  useEffect(() => {
    onShown?.(shown);
  }, [shown, onShown]);
  // Closed group = no added empty items any more: the badge falls back to the filled count.
  useEffect(() => () => onShown?.(null), [onShown]);
  const [open, setOpen] = useState<number | null>(used ? null : 0);
  const [pasting, setPasting] = useState(false);

  /** Drag and drop: item `from` lands at `to`, the ones between shift over. */
  const move = (from: number, to: number) => {
    if (from === to) return;
    const order = items.map((_, index) => index);
    const [moved] = order.splice(from, 1);
    order.splice(to, 0, moved);
    const patch: Settings = {};
    const moves: Record<string, string | null> = {};
    order.forEach((source, target) => {
      if (source === target) return;
      items[target].settings.forEach((setting, index) => {
        const other = items[source].settings[index];
        if (!setting.id || !other?.id) return;
        patch[setting.id] = values[other.id];
        moves[setting.id] = other.id;
      });
    });
    onChangeMany(patch, `${noun} moved`, moves);
    setOpen((current) => (current === null ? null : order.indexOf(current)));
  };
  const [drag, setDrag] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);
  /** Removes an item: the ones after it move up, the last slot is emptied. */
  const remove = (at: number) => {
    const patch: Settings = {};
    const moves: Record<string, string | null> = {};
    for (let i = at; i < items.length; i++) {
      items[i].settings.forEach((setting, index) => {
        if (!setting.id) return;
        const next = items[i + 1]?.settings[index];
        patch[setting.id] = next?.id ? values[next.id] : emptyValue(setting);
        moves[setting.id] = next?.id ?? null;
      });
    }
    onChangeMany(patch, `${noun} removed`, moves);
    setExtra((current) => Math.max(0, current - (at >= used ? 1 : 0)));
    setOpen(null);
  };

  return (
    <div className="pve-list">
      {items.slice(0, shown).map((item, index) => {
        const isOpen = open === index;
        const name = summary(item, values);
        return (
          <div
            key={item.title}
            className={`pve-list__item${isOpen ? " is-open" : ""}${drag === index ? " is-dragging" : ""}${over === index && drag !== null && drag !== index ? (drag < index ? " is-drop-after" : " is-drop-before") : ""}`}
            onDragOver={(event) => {
              if (drag === null) return;
              event.preventDefault();
              event.dataTransfer.dropEffect = "move";
              if (over !== index) setOver(index);
            }}
            onDrop={(event) => {
              event.preventDefault();
              if (drag !== null) move(drag, index);
              setDrag(null);
              setOver(null);
            }}
          >
            <div
              className="pve-list__head"
              draggable={shown > 1}
              onDragStart={(event) => {
                event.dataTransfer.effectAllowed = "move";
                event.dataTransfer.setData("text/plain", String(index));
                setDrag(index);
              }}
              onDragEnd={() => {
                setDrag(null);
                setOver(null);
              }}
            >
              {shown > 1 && (
                <span className="pve-list__grip" title="Drag to reorder" aria-hidden="true">
                  <s-icon type="drag-handle" color="subdued" />
                </span>
              )}
              <button type="button" className="pve-list__toggle" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : index)}>
                <span className="pve-list__num">{index + 1}</span>
                <span className="pve-list__name">
                  <s-text type="strong">{name || `${noun} ${index + 1}`}</s-text>
                  {!hasContent(item, values) && <s-text color="subdued">Empty: not shown yet</s-text>}
                </span>
                <s-icon type={isOpen ? "chevron-up" : "chevron-down"} color="subdued" />
              </button>
              <s-button variant="tertiary" icon="x" onClick={() => remove(index)} accessibilityLabel={`Remove ${noun} ${index + 1}`} />
            </div>
            {isOpen && (
              <div className="pve-list__body">
                <PlaceButton item={item} label={`${noun} ${index + 1}`} />
                <FieldGrid defs={item.settings} values={values} onChange={onChange} />
              </div>
            )}
          </div>
        );
      })}
      {shown < items.length ? (
        <s-stack direction="inline" gap="small-200" alignItems="center">
          <s-button
            icon="plus"
            onClick={() => {
              setExtra(shown + 1 - used);
              setOpen(shown);
            }}
          >
            Add {noun.toLowerCase()}
          </s-button>
          <s-button variant="tertiary" icon="clipboard" onClick={() => setPasting((current) => !current)}>
            Paste a list
          </s-button>
          <s-text color="subdued">
            {shown} of {items.length}
          </s-text>
        </s-stack>
      ) : (
        <s-stack direction="inline" gap="small-200" alignItems="center">
          <s-text color="subdued">That&apos;s the most this section holds ({items.length}).</s-text>
          <s-button variant="tertiary" icon="clipboard" onClick={() => setPasting((current) => !current)}>
            Paste a list
          </s-button>
        </s-stack>
      )}
      {pasting && (
        <PasteList
          noun={noun}
          items={items}
          used={used}
          onApply={(patch, count, label) => {
            // New text: translations of the text it replaces no longer fit.
            const changed = Object.keys(patch).filter((id) => patch[id] !== values[id]);
            onChangeMany(patch, label, Object.fromEntries(changed.map((id) => [id, null])));
            setExtra(0);
            setOpen(null);
            setPasting(false);
            shopify.toast.show(`${count} ${count === 1 ? noun.toLowerCase() : plural(noun).toLowerCase()} added from your list. Undo with ⌘Z.`);
          }}
          onCancel={() => setPasting(false)}
        />
      )}
    </div>
  );
}

/** Fields a pasted line fills, in order: the item's text-like fields. */
const PASTE_TYPES = new Set(["text", "textarea", "richtext", "inline_richtext", "url"]);
const escapeHtml = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/**
 * "Paste a list" (re-QA 21 Dec): one item per line, fields separated by "|" or a
 * tab (a copied spreadsheet row). Replaces the list or adds after the last item.
 */
function PasteList({
  noun,
  items,
  used,
  onApply,
  onCancel,
}: {
  noun: string;
  items: Group[];
  used: number;
  onApply: (patch: Settings, count: number, label: string) => void;
  onCancel: () => void;
}) {
  const [text, setText] = useState("");
  const fields = items[0].settings.filter((setting) => setting.id && PASTE_TYPES.has(setting.type));
  const rows = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => line.split(line.includes("\t") ? "\t" : "|").map((part) => part.trim()));
  const build = (start: number) => {
    const patch: Settings = {};
    const fits = rows.slice(0, Math.max(0, items.length - start));
    fits.forEach((row, offset) => {
      const item = items[start + offset];
      const targets = item.settings.filter((setting) => setting.id && PASTE_TYPES.has(setting.type));
      targets.forEach((setting, index) => {
        const value = row[index] ?? "";
        patch[setting.id!] = setting.type === "richtext" && value ? `<p>${escapeHtml(value)}</p>` : value;
      });
    });
    return { patch, count: fits.length };
  };
  const replace = () => {
    const { patch, count } = build(0);
    // Items after the pasted ones are emptied.
    for (let i = count; i < items.length; i++) {
      items[i].settings.forEach((setting) => {
        if (setting.id) patch[setting.id] = emptyValue(setting);
      });
    }
    onApply(patch, count, `${plural(noun)} pasted`);
  };
  const append = () => {
    const { patch, count } = build(used);
    onApply(patch, count, `${plural(noun)} pasted`);
  };
  const room = items.length - used;
  const tooMany = rows.length > items.length;
  return (
    <div className="pve-paste">
      <label className="pve-paste__label" htmlFor={`pve-paste-${noun}`}>
        Paste a list of {plural(noun).toLowerCase()}
      </label>
      <s-text color="subdued">
        One {noun.toLowerCase()} per line. Separate the parts with | (or paste rows from a spreadsheet):{" "}
        {fields.map((field) => field.label).join(" | ")}
      </s-text>
      <textarea
        id={`pve-paste-${noun}`}
        className="pve-paste__box"
        rows={6}
        value={text}
        placeholder={fields.map((field) => field.label).join(" | ")}
        onChange={(event) => setText(event.target.value)}
      />
      {rows.length > 0 && (
        <s-text color={tooMany ? "subdued" : undefined}>
          {rows.length} {rows.length === 1 ? "line" : "lines"}
          {tooMany ? `: this section holds ${items.length}, the rest are left out.` : "."}
        </s-text>
      )}
      <s-stack direction="inline" gap="small-200">
        <s-button variant="primary" disabled={!rows.length || undefined} onClick={replace}>
          Replace the list
        </s-button>
        {used > 0 && room > 0 && (
          <s-button disabled={!rows.length || undefined} onClick={append}>
            Add after the last {noun.toLowerCase()}
          </s-button>
        )}
        <s-button variant="tertiary" onClick={onCancel}>
          Cancel
        </s-button>
      </s-stack>
    </div>
  );
}

/** The editor's settings: one Polaris card with a collapsible row per group. */
/** For list items with a position (x_N / y_N): pick it by clicking the photo in the preview. */
function PlaceButton({ item, label }: { item: { settings: SettingDef[] }; label: string }) {
  const place = useContext(PlaceContext);
  const x = item.settings.find((setting) => /^x_\d+$/.test(setting.id ?? ""))?.id;
  const y = item.settings.find((setting) => /^y_\d+$/.test(setting.id ?? ""))?.id;
  if (!place || !x || !y) return null;
  return (
    <div className="pve-place">
      <s-button icon="location" onClick={() => place({ x, y, label })}>
        Place on photo
      </s-button>
      <s-text color="subdued">Click the photo in the preview where this dot goes.</s-text>
    </div>
  );
}

export function SettingsForm({
  defs,
  values,
  onChange,
  onChangeMany,
  hideStyle = false,
  hideIds,
  onPlace,
}: {
  defs: SettingDef[];
  values: Settings;
  onChange: (id: string, value: unknown) => void;
  /** Several fields at once (moving or removing a list item). `moves`: field id -> the field its value came from (null = emptied), so translations can follow. */
  onChangeMany?: (patch: Settings, label: string, moves: Record<string, string | null>) => void;
  /** The "Style" group lives in the Design tab. */
  hideStyle?: boolean;
  /** Settings not shown right now (e.g. Layout when the chosen design sets its own). */
  hideIds?: string[];
  /** Lets list items with x/y positions be placed by clicking the preview photo. */
  onPlace?: (request: PlaceRequest) => void;
}) {
  const hiddenKey = (hideIds ?? []).join("|");
  const groups = useMemo(
    () => groupSettings(defs, hiddenKey ? hiddenKey.split("|") : []).filter((group) => !(hideStyle && isStyleGroup(group.title))),
    [defs, hideStyle, hiddenKey],
  );
  // Several groups can be open at once (the first one is open to start).
  const [open, setOpen] = useState<Set<string>>(() => new Set(groups[0] ? [groups[0].title] : []));
  const toggle = (title: string) =>
    setOpen((current) => {
      const next = new Set(current);
      if (next.has(title)) next.delete(title);
      else next.add(title);
      return next;
    });
  const allOpen = groups.length > 1 && groups.every((group) => open.has(group.title));
  // Items each open list shows (incl. added empty ones), keyed by group title.
  const [shownBy, setShownBy] = useState<Record<string, number>>({});
  const shownSetters = useMemo(() => {
    const setters: Record<string, (shown: number | null) => void> = {};
    for (const group of groups)
      setters[group.title] = (shown) =>
        setShownBy((current) => {
          if ((current[group.title] ?? null) === shown) return current;
          const next = { ...current };
          if (shown === null) delete next[group.title];
          else next[group.title] = shown;
          return next;
        });
    return setters;
  }, [groups]);
  const many = onChangeMany ?? ((patch: Settings) => Object.entries(patch).forEach(([id, value]) => onChange(id, value)));
  return (
    <PlaceContext.Provider value={onPlace ?? null}>
      <s-section heading="Settings">
        {groups.length > 1 && (
          <s-button slot="secondary-actions" variant="tertiary" onClick={() => setOpen(allOpen ? new Set() : new Set(groups.map((group) => group.title)))}>
            {allOpen ? "Collapse all" : "Expand all"}
          </s-button>
        )}
        <div className="pve-rows">
          {groups.map((group, index) => {
            const isOpen = open.has(group.title);
            const list = group.list;
            let count = String(group.settings.filter((s) => s.id).length);
            if (list) {
              const lastUsed = list.items.reduce((last, item, at) => (hasContent(item, values) ? at + 1 : last), 0);
              const total = Math.min(list.items.length, Math.max(1, lastUsed, shownBy[group.title] ?? 0));
              const filled = list.items.slice(0, total).filter((item) => hasContent(item, values)).length;
              const empty = total - filled;
              // "4 / 12 (1 empty)": added items with nothing in them yet (QA L5).
              count = `${total} / ${list.items.length}${filled && empty ? ` (${empty} empty)` : ""}`;
            }
            return (
              <div key={group.title} className={`pve-row${isOpen ? " is-open" : ""}`}>
                {index > 0 && <s-divider />}
                <button type="button" className="pve-row__head" aria-expanded={isOpen} onClick={() => toggle(group.title)}>
                  <s-icon type={GROUP_ICON(group.title) as never} color="subdued" />
                  <span className="pve-row__title">
                    <s-text type="strong">{group.title}</s-text>
                  </span>
                  <s-badge>{count}</s-badge>
                  <s-icon type={isOpen ? "chevron-up" : "chevron-down"} color="subdued" />
                </button>
                {isOpen && (
                  <div className="pve-row__body">
                    {list ? (
                      <ListGroup group={{ ...group, list }} values={values} onChange={onChange} onChangeMany={many} onShown={shownSetters[group.title]} />
                    ) : (
                      <FieldGrid defs={group.settings} values={values} onChange={onChange} />
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </s-section>
    </PlaceContext.Provider>
  );
}

const plain = (html: unknown) =>
  String(html ?? "")
    .replace(/<\/p>\s*<p>/g, "\n\n")
    .replace(/<br\s*\/?>/g, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&lt;/g, "<")
    .replace(/&amp;/g, "&")
    .trim();
const toHtml = (text: string) =>
  text
    .split(/\n{2,}/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => `<p>${part.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/\n/g, "<br>")}</p>`)
    .join("");

/** One text to translate, with the main-language text under it. Blank = the main-language text. */
export function TranslationField({
  setting,
  label,
  original,
  value,
  onValue,
}: {
  setting: SettingDef;
  label: string;
  original: unknown;
  value: unknown;
  onValue: (value: string) => void;
}) {
  const rich = setting.type === "richtext" || setting.type === "inline_richtext";
  return (
    <PolarisField
      kind="textarea"
      label={label}
      rows={setting.type === "text" ? 1 : 3}
      value={rich ? plain(value) : String(value ?? "")}
      details={`Original: ${plain(original).replace(/\s+/g, " ")}`}
      onValue={(next) => onValue(rich ? toHtml(next) : next)}
    />
  );
}

/** A native range slider with a Polaris-style label row (Polaris has no slider). */
export function RangeField({
  label,
  value,
  min,
  max,
  step = 1,
  unit = "",
  display,
  muted = false,
  details,
  onValue,
  labelExtra,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  /** What the value reads as (default: the number and unit). */
  display?: string;
  /** The value isn't set yet (the knob shows where it would start). */
  muted?: boolean;
  details?: string;
  onValue: (value: number) => void;
  labelExtra?: ReactNode;
}) {
  const fill = muted ? 0 : ((value - min) / (max - min || 1)) * 100;
  return (
    <div className="pve-range">
      <div className="pve-range__top">
        <span className="pve-range__label">
          <s-text>{label}</s-text>
          {labelExtra}
        </span>
        <s-text color={muted ? "subdued" : "base"}>{display ?? `${value}${unit}`}</s-text>
      </div>
      <input
        className="pve-range__input"
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-label={label}
        style={{ ["--fill" as string]: `${fill}%` }}
        onChange={(event) => onValue(Number(event.target.value))}
      />
      {details && <s-text color="subdued">{details}</s-text>}
    </div>
  );
}

function Field({ setting, value, onChange }: { setting: SettingDef; value: unknown; onChange: (value: unknown) => void }) {
  const label = setting.label ?? "";
  const info = setting.info ?? undefined;

  switch (setting.type) {
    case "paragraph":
      return <s-paragraph color="subdued">{setting.content}</s-paragraph>;
    case "checkbox":
      return <PolarisSwitch label={label} checked={Boolean(value)} details={info} onValue={(checked) => onChange(checked)} />;
    case "range":
      return (
        <RangeField
          label={label}
          value={Number(value ?? setting.min ?? 0)}
          min={setting.min ?? 0}
          max={setting.max ?? 100}
          step={setting.step ?? 1}
          unit={setting.unit ?? ""}
          details={info}
          onValue={(next) => onChange(next)}
        />
      );
    case "select": {
      const options = setting.options ?? [];
      // Icon grids: every option has an icon, or an icon setting ("icon", "icon_3", "badge_icon"…)
      // where a few options ("none", "info") have none and show as text tiles. All get Upload / Your files.
      const withIcon = options.filter((option) => hasIcon(option.value)).length;
      const icons = (options.length > 4 && withIcon === options.length) || (/(^|_)icon(_\d+)?$/.test(setting.id ?? "") && withIcon >= 2);
      if (icons) {
        return (
          <div className="pve-field">
            <s-text>{label}</s-text>
            <div className="pve-icons" role="radiogroup" aria-label={label}>
              {options.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={value === option.value}
                  title={option.label}
                  className={`pve-icons__item${value === option.value ? " is-on" : ""}`}
                  onClick={() => onChange(option.value)}
                >
                  {hasIcon(option.value) ? <Icon name={option.value} size={18} /> : <span className="pve-icons__text">{option.label}</span>}
                </button>
              ))}
              <CustomIconTiles value={value} onChange={onChange} />
            </div>
            {info && <s-text color="subdued">{info}</s-text>}
          </div>
        );
      }
      if (options.length <= 4) {
        return (
          <div className="pve-field">
            <s-text>{label}</s-text>
            <Segmented
              label={label}
              value={String(value ?? "")}
              options={options.map((option) => ({
                value: option.value,
                label: option.label,
              }))}
              onValue={(next) => next !== value && onChange(next)}
              fill
            />
            {info && <s-text color="subdued">{info}</s-text>}
          </div>
        );
      }
      return <PolarisSelect label={label} value={String(value ?? "")} options={options} details={info} onValue={(next) => onChange(next)} />;
    }
    case "color": {
      const color = String(value ?? "");
      return (
        <div className="pve-color">
          <PolarisField
            kind="color"
            label={label}
            value={color}
            placeholder={setting.default ? undefined : "Theme default"}
            details={info}
            onValue={(next) => onChange(next.trim())}
          />
          {color && !setting.default && (
            <span className="pve-color__clear">
              <s-button variant="tertiary" icon="x" onClick={() => onChange("")} accessibilityLabel={`${label}: use the theme's color`} />
            </span>
          )}
        </div>
      );
    }
    case "textarea":
      return <PolarisField kind="textarea" label={label} value={String(value ?? "")} details={info} rows={3} onValue={(next) => onChange(next)} />;
    case "richtext":
    case "inline_richtext":
      return (
        <PolarisField
          kind="textarea"
          label={label}
          value={plain(value)}
          rows={4}
          details={setting.info ?? "An empty line starts a new paragraph."}
          onValue={(next) => onChange(toHtml(next))}
        />
      );
    case "number":
      return (
        <PolarisField kind="number" label={label} value={String(value ?? "")} details={info} onValue={(next) => onChange(next === "" ? "" : Number(next))} />
      );
    case "image_picker":
    case "video":
      return <MediaField label={label} info={setting.info} kind={setting.type === "video" ? "video" : "image"} value={value} onChange={onChange} />;
    case "url":
      return <LinkField label={label} info={info} value={value} onChange={onChange} />;
    case "collection":
      return <ResourceField setting={setting} value={value} onChange={onChange} kind="collection" />;
    case "product":
    case "product_list":
      return <ResourceField setting={setting} value={value} onChange={onChange} kind="product" />;
    default:
      return (
        <PolarisField
          label={label}
          value={String(value ?? "")}
          placeholder={setting.type === "url" ? "/collections/all or https://…" : setting.placeholder}
          details={info}
          onValue={(next) => onChange(next)}
        />
      );
  }
}

/**
 * Image and video settings, like the theme editor's: a preview box with
 * "Select image" (Shopify Files picker with upload), Change / Remove, and
 * "Use a link" for a file hosted elsewhere. The value is the file's url.
 */
export function MediaField({
  label,
  info,
  kind,
  value,
  onChange,
}: {
  label: string;
  info?: string;
  kind: FileKind;
  value: unknown;
  onChange: (value: unknown) => void;
}) {
  const url = typeof value === "string" ? value : "";
  const [picking, setPicking] = useState(false);
  const [draft, setDraft] = useState("");
  const [linking, setLinking] = useState(false);
  const closePicker = useCallback(() => setPicking(false), []);
  const name = url ? decodeURIComponent(url.split("?")[0].split("/").pop() ?? "") : "";
  const noun = kind === "video" ? "video" : "image";
  return (
    <div className="pve-field">
      <s-text>{label}</s-text>
      <div className={`pve-mpick${url ? " has-file" : ""}`}>
        {url ? (
          <>
            <button type="button" className="pve-mpick__preview" title={`Change ${noun}`} onClick={() => setPicking(true)}>
              {kind === "video" ? (
                <video src={url} muted playsInline preload="metadata" />
              ) : (
                <img src={/cdn\.shopify\.com/.test(url) && !/\.svg(\?|$)/i.test(url) ? `${url}${url.includes("?") ? "&" : "?"}width=320` : url} alt="" />
              )}
            </button>
            <div className="pve-mpick__meta">
              <span className="pve-mpick__name" title={name}>
                {name}
              </span>
              <s-stack direction="inline" gap="small-200">
                <s-button onClick={() => setPicking(true)}>Change</s-button>
                <s-button variant="tertiary" tone="critical" onClick={() => onChange("")}>
                  Remove
                </s-button>
              </s-stack>
            </div>
          </>
        ) : (
          <div className="pve-mpick__empty">
            <s-button onClick={() => setPicking(true)}>{`Select ${noun}`}</s-button>
            <s-button variant="tertiary" onClick={() => setLinking((open) => !open)}>
              Use a link
            </s-button>
          </div>
        )}
      </div>
      {linking && !url && (
        // Typed into a draft first: saving on every keystroke stored the first letter as the url.
        <div className="pve-mpick__link">
          <PolarisField
            label={`${noun === "video" ? "Video" : "Image"} link`}
            value={draft}
            placeholder="https://…"
            details="A file hosted elsewhere. Shopify Files is faster and safer."
            onValue={setDraft}
          />
          <s-button
            disabled={!/^(https?:)?\/\/\S+\.\S+/.test(draft.trim()) || undefined}
            onClick={() => {
              onChange(draft.trim());
              setDraft("");
              setLinking(false);
            }}
          >
            Use link
          </s-button>
        </div>
      )}
      {info && <s-text color="subdued">{info}</s-text>}
      {picking && <FilePicker kind={kind} current={url || null} onClose={closePicker} onPick={(next) => onChange(next)} />}
    </div>
  );
}

/**
 * Link settings: type a link, or pick a product or collection with Shopify's own
 * picker, or one of the store's standard pages. Stored as a store-relative path.
 */
const QUICK_LINKS = [
  { label: "Home", url: "/" },
  { label: "All products", url: "/collections/all" },
  { label: "Cart", url: "/cart" },
  { label: "Search", url: "/search" },
];
function LinkField({ label, info, value, onChange }: { label: string; info?: string; value: unknown; onChange: (value: unknown) => void }) {
  const pick = async (type: "product" | "collection") => {
    const selection = await shopify.resourcePicker({
      type,
      multiple: false,
      action: "select",
    });
    const handle = (selection as unknown as { handle?: string }[] | undefined)?.[0]?.handle;
    if (handle) onChange(`/${type === "product" ? "products" : "collections"}/${handle}`);
  };
  return (
    <div className="pve-link">
      <PolarisField label={label} value={String(value ?? "")} placeholder="/collections/all or https://…" details={info} onValue={(next) => onChange(next)} />
      <div className="pve-link__pick">
        <s-button variant="tertiary" icon="product" onClick={() => void pick("product")}>
          Product
        </s-button>
        <s-button variant="tertiary" icon="collection" onClick={() => void pick("collection")}>
          Collection
        </s-button>
        {QUICK_LINKS.map((link) => (
          <s-button key={link.url} variant="tertiary" onClick={() => onChange(link.url)}>
            {link.label}
          </s-button>
        ))}
      </div>
    </div>
  );
}

/** Collections and products are stored by handle (Liquid looks them up). */
function ResourceField({
  setting,
  value,
  onChange,
  kind,
}: {
  setting: SettingDef;
  value: unknown;
  onChange: (value: unknown) => void;
  kind: "collection" | "product";
}) {
  const multiple = setting.type === "product_list";
  const handles: string[] = Array.isArray(value) ? (value as string[]) : value ? [String(value)] : [];
  const pick = async () => {
    const selection = await shopify.resourcePicker({
      type: kind,
      multiple: multiple ? (setting.limit ?? 4) : false,
      action: "select",
    });
    if (!selection) return;
    const picked = (selection as unknown as { handle: string }[]).map((item) => item.handle).filter(Boolean);
    onChange(multiple ? picked : (picked[0] ?? ""));
  };
  return (
    <s-stack gap="small-200">
      <s-text>{setting.label}</s-text>
      {handles.length > 0 && (
        <s-stack direction="inline" gap="small-200">
          {handles.map((handle) => (
            <RemovableChip key={handle} label={handle} onRemove={() => onChange(multiple ? handles.filter((h) => h !== handle) : "")} />
          ))}
        </s-stack>
      )}
      <s-box>
        <s-button icon={handles.length ? "edit" : "plus"} onClick={pick}>
          {handles.length ? "Change" : `Choose ${kind}${multiple ? "s" : ""}`}
        </s-button>
      </s-box>
      {setting.info && <s-text color="subdued">{setting.info}</s-text>}
    </s-stack>
  );
}
