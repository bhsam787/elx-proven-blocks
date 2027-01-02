import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { CustomIconTiles, FilePicker, type FileKind } from "./CustomIcon";
import { isRef, refPath, type Ref } from "./refs.js";
import { Icon, hasIcon } from "../components/Icon";
import type { SettingDef, Settings } from "./settingDefs";
import { PolarisField, PolarisSelect, PolarisSwitch, RangeField, RemovableChip, Segmented } from "./polaris";
import { fieldApplies } from "./showIf";

/* ---------- Groups ---------- */

interface Group {
  title: string;
  settings: SettingDef[];
  /** The header's own note (the first item's, for a list). */
  info?: string;
  /** "Photo 1", "Photo 2"…: one repeatable list (the items share their fields). */
  list?: { noun: string; items: Group[] };
}

/** Splits the definition at its "header" entries into groups. */
function groupSettings(defs: SettingDef[], hidden: string[] = []): Group[] {
  const groups: Group[] = [];
  for (const setting of defs) {
    // "Design style" (look) is picked in the Design card above the form, not here.
    if (setting.id === "look" || (setting.id && hidden.includes(setting.id))) continue;
    if (setting.type === "header") groups.push({ title: setting.content ?? "", settings: [], info: setting.info });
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
        info: items[0].info,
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
  setting.type === "checkbox" ? (setting.default ?? false) : ["range", "number", "select", "radio"].includes(setting.type) ? (setting.default ?? null) : "";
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
/** A short name for an item: its picked product, else its first filled text, else its collection. */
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
  const collection = item.settings.find((setting) => setting.type === "collection" && setting.id && values[setting.id]);
  return collection ? short(humanHandle(String(values[collection.id!]))) : "";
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

/**
 * A select drawn as an icon grid: every option has an icon, or an icon setting ("icon", "icon_3", "badge_icon"…)
 * where a few options ("none", "info") have none and show as text tiles. Icon grids take the full row (user,
 * 2026-12-24: a half-width cell left a big empty space beside them).
 */
function isIconGrid(setting: SettingDef) {
  if (setting.type !== "select") return false;
  const options = setting.options ?? [];
  const withIcon = options.filter((option) => hasIcon(option.value)).length;
  return (options.length > 4 && withIcon === options.length) || (/(^|_)icon(_\d+)?$/.test(setting.id ?? "") && withIcon >= 2);
}
const isHalf = (setting: SettingDef) => HALF.has(setting.type) && !isIconGrid(setting);

/** Fields in a grid (two to a row where they're small). */
export function FieldGrid({ defs, values, onChange }: { defs: SettingDef[]; values: Settings; onChange: (id: string, value: unknown) => void }) {
  const shown = defs.filter((setting) => fieldApplies(setting, values));
  // Pair small fields two to a row; one left without a partner takes the whole row (user, 2027-01-02: a lone
  // switch in a half cell wrapped its text with an empty half beside it).
  const half = new Set<number>();
  for (let start = 0; start < shown.length; ) {
    if (!isHalf(shown[start])) { start++; continue; }
    let end = start;
    while (end < shown.length && isHalf(shown[end])) end++;
    for (let index = start; index < end - ((end - start) % 2); index++) half.add(index);
    start = end;
  }
  return (
    <div className="pve-fields">
      {shown.map((setting, index) => (
        <div key={setting.id ?? `p-${index}`} className={`pve-cell${half.has(index) ? " is-half" : ""}`}>
          <Field setting={setting} value={setting.id ? values[setting.id] : undefined} onChange={(value) => setting.id && onChange(setting.id, value)} />
        </div>
      ))}
    </div>
  );
}

/** "Place on photo": the editor sets a hotspot's x/y by a click on the preview photo. */
export type PlaceRequest = { x: string; y: string; label: string };
const PlaceContext = createContext<((request: PlaceRequest) => void) | null>(null);

/** "Photo 1…8" as a list: only the used items, add, move, remove. */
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
  // Every item starts closed (user, 2026-12-26).
  const [open, setOpen] = useState<number | null>(null);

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
          <s-text color="subdued">
            {shown} of {items.length}
          </s-text>
        </s-stack>
      ) : (
        <s-stack direction="inline" gap="small-200" alignItems="center">
          <s-text color="subdued">That&apos;s the most this section holds ({items.length}).</s-text>
        </s-stack>
      )}
    </div>
  );
}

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

/** The editor's settings: one Polaris card with a collapsible row per group. */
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
  // Several groups can be open at once; all start closed (user, 2026-12-26).
  const [open, setOpen] = useState<Set<string>>(() => new Set());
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
                    {group.info && <s-paragraph color="subdued">{group.info}</s-paragraph>}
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
    .replace(/&gt;/g, ">")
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
      if (isIconGrid(setting)) {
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
      return <LinkField label={label} value={value} onChange={onChange} />;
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
          placeholder={setting.placeholder}
          details={info}
          onValue={(next) => onChange(next)}
        />
      );
  }
}

/** The file's name in a link. A link with a stray "%" (typed by hand) is shown as it is. */
function fileName(url: string) {
  const name = url.split("?")[0].split("/").pop() ?? "";
  try {
    return decodeURIComponent(name);
  } catch {
    return name;
  }
}

/**
 * Image and video settings, like the theme editor's: a preview box with
 * "Select image" (Shopify Files picker with upload), Change / Remove, and
 * Videos also have "Use a link" for a file hosted elsewhere (not images: user, 2026-12-29). The value is the file's url.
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
  const name = fileName(url);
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
            {kind === "video" && (
              <s-button variant="tertiary" onClick={() => setLinking((open) => !open)}>
                Use a link
              </s-button>
            )}
          </div>
        )}
      </div>
      {linking && !url && (
        // Typed into a draft first: saving on every keystroke stored the first letter as the url.
        <div className="pve-mpick__link">
          <PolarisField
            label="Video link"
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
 * picker, or one of the store's standard pages. A typed link is saved as text; a
 * picked product or collection as an object with its id (app/widgets/refs.js), so the
 * link follows it when the merchant changes its handle.
 */
const QUICK_LINKS = [
  { label: "Home", url: "/" },
  { label: "All products", url: "/collections/all" },
  { label: "Cart", url: "/cart" },
  { label: "Search", url: "/search" },
];
type Picked = { id: string; handle?: string; title?: string; totalVariants?: number; variants?: { id?: string; title?: string }[] };
const toRef = (kind: "product" | "collection", item: Picked, link?: boolean): Ref => ({
  ref: kind,
  id: item.id,
  handle: item.handle ?? "",
  ...(item.title ? { title: item.title } : {}),
  ...(link ? { link: true as const } : {}),
});
function LinkField({ label, value, onChange }: { label: string; value: unknown; onChange: (value: unknown) => void }) {
  const ref = isRef(value) ? value : null;
  const shown = ref ? refPath(ref) : String(value ?? "");
  const pick = async (type: "product" | "collection") => {
    const selection = await shopify.resourcePicker({
      type,
      multiple: false,
      action: "select",
      ...(ref?.ref === type ? { selectionIds: [{ id: ref.id, ...(ref.variant ? { variants: [{ id: ref.variant }] } : {}) }] } : {}),
    });
    const item = (selection as unknown as Picked[] | undefined)?.[0];
    if (!item?.id || !item.handle) return;
    // Some of the product’s variants ticked (not all): the link opens the first of them.
    const variants = (item.variants ?? []).filter((variant) => variant.id);
    const one = type === "product" && variants.length > 0 && variants.length < (item.totalVariants ?? Infinity) ? variants[0] : null;
    onChange({ ...toRef(type, item, true), ...(one ? { variant: one.id, ...(one.title ? { variantTitle: one.title } : {}) } : {}) });
  };
  return (
    <div className="pve-link">
      <PolarisField
        label={label}
        value={shown}
        placeholder="Paste a link, or pick one below"
        // No help text (user): only what a picked product/collection points to.
        details={ref ? `${ref.title ?? ref.handle}${ref.variant ? ` · ${ref.variantTitle ?? "one variant"}` : ""}` : undefined}
        // Typing over a picked product/collection makes it a plain link.
        onValue={(next) => next !== shown && onChange(next)}
      />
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

/**
 * Collection / product / product list settings. Picks are saved as objects with their id
 * (app/widgets/refs.js); older sections hold plain handles, which still work.
 */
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
  const items: unknown[] = (Array.isArray(value) ? value : value ? [value] : []).filter((item) => isRef(item) || (typeof item === "string" && item.trim()));
  const pick = async () => {
    const ids = items.filter(isRef).map((item) => ({ id: item.id }));
    const selection = await shopify.resourcePicker({
      type: kind,
      multiple: multiple ? (setting.limit ?? 4) : false,
      action: "select",
      // These sections show the whole product: picking one variant would do nothing.
      ...(kind === "product" ? { filter: { variants: false } } : {}),
      ...(ids.length ? { selectionIds: ids } : {}),
    });
    if (!selection) return;
    const picked = (selection as unknown as Picked[]).filter((item) => item.id && item.handle).map((item) => toRef(kind, item));
    onChange(multiple ? picked : (picked[0] ?? ""));
  };
  const keyOf = (item: unknown) => (isRef(item) ? item.id : String(item));
  return (
    <s-stack gap="small-200">
      <s-text>{setting.label}</s-text>
      {items.length > 0 && (
        <s-stack direction="inline" gap="small-200">
          {items.map((item) => (
            <RemovableChip
              key={keyOf(item)}
              label={isRef(item) ? (item.title ?? item.handle) : String(item)}
              onRemove={() => onChange(multiple ? items.filter((other) => keyOf(other) !== keyOf(item)) : "")}
            />
          ))}
        </s-stack>
      )}
      <s-box>
        <s-button icon={items.length ? "edit" : "plus"} onClick={pick}>
          {items.length ? "Change" : `Choose ${kind}${multiple ? "s" : ""}`}
        </s-button>
      </s-box>
      {setting.info && <s-text color="subdued">{setting.info}</s-text>}
    </s-stack>
  );
}
