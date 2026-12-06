import { useEffect, useMemo, useState } from "react";
import { Icon, hasIcon } from "../components/Icon";
import type { SettingDef, Settings } from "./registry";

interface Group {
  title: string;
  settings: SettingDef[];
  /** "Photo 1", "Photo 2"…: one repeatable list (the items share their fields). */
  list?: { noun: string; items: Group[] };
}

/** Splits the definition at its "header" entries into groups. */
function groupSettings(defs: SettingDef[]): Group[] {
  const groups: Group[] = [];
  for (const setting of defs) {
    if (setting.type === "header") groups.push({ title: setting.content ?? "", settings: [] });
    else {
      if (!groups.length) groups.push({ title: "Content", settings: [] });
      groups[groups.length - 1].settings.push(setting);
    }
  }
  return listGroups(groups.filter((group) => group.settings.length));
}

const NUMBERED = /^(.*\S)\s+(\d+)$/;
const stem = (group: Group) =>
  group.settings
    .map((setting) => `${setting.type}:${(setting.id ?? "").replace(/_?\d+$/, "")}`)
    .join("|");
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
    else out.push({ title: groups.some((g) => g.title === plural(match[1])) ? `${match[1]} list` : plural(match[1]), settings: items.flatMap((item) => item.settings), list: { noun: match[1], items } });
  }
  return out;
}
const plural = (noun: string) =>
  /[^aeiou]y$/i.test(noun) ? `${noun.slice(0, -1)}ies` : /(s|x|ch|sh)$/i.test(noun) ? `${noun}es` : `${noun}s`;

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
    return value !== undefined && value !== null && String(value).replace(/<[^>]+>/g, "").trim() !== "";
  });
/** A short name for an item: its first filled text. */
const summary = (item: Group, values: Settings) => {
  for (const setting of item.settings) {
    if (!setting.id || !["text", "textarea", "richtext", "inline_richtext"].includes(setting.type)) continue;
    const text = String(values[setting.id] ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    if (text) return text.length > 42 ? `${text.slice(0, 40)}…` : text;
  }
  return "";
};

const GROUP_ICON = (title: string) => {
  const t = title.toLowerCase();
  if (t.includes("style") || t.includes("color") || t.includes("design")) return "sparkle";
  if (t.includes("ship") || t.includes("deliver")) return "truck";
  if (t.includes("review")) return "star";
  if (t.includes("layout")) return "layers";
  if (t.includes("photo") || t.includes("image") || t.includes("slide")) return "image";
  return "wand";
};

/** Small controls that sit two to a row when the settings column is wide. */
const HALF = new Set(["color", "range", "number", "select", "checkbox"]);

/** Fields in a grid (two to a row where they're small). */
export function FieldGrid({
  defs,
  values,
  onChange,
}: {
  defs: SettingDef[];
  values: Settings;
  onChange: (id: string, value: unknown) => void;
}) {
  return (
    <div className="pv-group__body pv-fieldgrid">
      {defs.map((setting, index) => (
        <div key={setting.id ?? `p-${index}`} className={`pv-cell${HALF.has(setting.type) ? " is-half" : ""}`}>
          <Field
            setting={setting}
            value={setting.id ? values[setting.id] : undefined}
            onChange={(value) => setting.id && onChange(setting.id, value)}
          />
        </div>
      ))}
    </div>
  );
}

/** "Photo 1…8" as a list: only the used items, add, move, remove. */
function ListGroup({
  group,
  values,
  onChange,
  onChangeMany,
}: {
  group: Group & { list: NonNullable<Group["list"]> };
  values: Settings;
  onChange: (id: string, value: unknown) => void;
  onChangeMany: (patch: Settings, label: string) => void;
}) {
  const { noun, items } = group.list;
  const used = items.reduce((last, item, index) => (hasContent(item, values) ? index + 1 : last), 0);
  const [extra, setExtra] = useState(0);
  // An added item that gets filled in counts as used: no extra empty one appears.
  useEffect(() => setExtra(0), [used]);
  const shown = Math.min(items.length, Math.max(1, used + extra));
  const [open, setOpen] = useState<number | null>(used ? null : 0);

  /** Drag and drop: item `from` lands at `to`, the ones between shift over. */
  const move = (from: number, to: number) => {
    if (from === to) return;
    const order = items.map((_, index) => index);
    const [moved] = order.splice(from, 1);
    order.splice(to, 0, moved);
    const patch: Settings = {};
    order.forEach((source, target) => {
      if (source === target) return;
      items[target].settings.forEach((setting, index) => {
        const other = items[source].settings[index];
        if (setting.id && other?.id) patch[setting.id] = values[other.id];
      });
    });
    onChangeMany(patch, `${noun} moved`);
    setOpen((current) => (current === null ? null : order.indexOf(current)));
  };
  const [drag, setDrag] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);
  /** Removes an item: the ones after it move up, the last slot is emptied. */
  const remove = (at: number) => {
    const patch: Settings = {};
    for (let i = at; i < items.length; i++) {
      items[i].settings.forEach((setting, index) => {
        if (!setting.id) return;
        const next = items[i + 1]?.settings[index];
        patch[setting.id] = next?.id ? values[next.id] : emptyValue(setting);
      });
    }
    onChangeMany(patch, `${noun} removed`);
    setExtra((current) => Math.max(0, current - (at >= used ? 1 : 0)));
    setOpen(null);
  };

  return (
    <div className="pv-list">
      {items.slice(0, shown).map((item, index) => {
        const isOpen = open === index;
        const name = summary(item, values);
        return (
          <div
            key={item.title}
            className={`pv-list__item${isOpen ? " is-open" : ""}${drag === index ? " is-dragging" : ""}${over === index && drag !== null && drag !== index ? (drag < index ? " is-drop-after" : " is-drop-before") : ""}`}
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
              className="pv-list__head"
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
                <span className="pv-list__grip" title="Drag to reorder" aria-hidden="true">
                  <svg viewBox="0 0 12 16" width="10" height="14">
                    {[3, 8, 13].map((y) => (
                      <g key={y}>
                        <circle cx="3" cy={y} r="1.4" fill="currentColor" />
                        <circle cx="9" cy={y} r="1.4" fill="currentColor" />
                      </g>
                    ))}
                  </svg>
                </span>
              )}
              <button type="button" className="pv-list__toggle" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : index)}>
                <span className="pv-list__num">{index + 1}</span>
                <span className="pv-list__name">
                  <b>{name || `${noun} ${index + 1}`}</b>
                  {!hasContent(item, values) && <small>Empty: not shown yet</small>}
                </span>
              </button>
              <span className="pv-list__actions">
                <button type="button" className="pv-icon-btn pv-list__remove" onClick={() => remove(index)} title="Remove" aria-label={`Remove ${noun} ${index + 1}`}>
                  <Icon name="x" size={14} />
                </button>
              </span>
            </div>
            {isOpen && <FieldGrid defs={item.settings} values={values} onChange={onChange} />}
          </div>
        );
      })}
      {shown < items.length ? (
        <button
          type="button"
          className="pv-list__add"
          onClick={() => {
            setExtra(shown + 1 - used);
            setOpen(shown);
          }}
        >
          <Icon name="plus" size={15} /> Add {noun.toLowerCase()}
          <span>
            {shown} of {items.length}
          </span>
        </button>
      ) : (
        <p className="pv-list__max">
          That&apos;s the most this section holds ({items.length}).
        </p>
      )}
    </div>
  );
}

/** The editor's settings column: one accordion per group. */
export function SettingsForm({
  defs,
  values,
  onChange,
  onChangeMany,
  hideStyle = false,
}: {
  defs: SettingDef[];
  values: Settings;
  onChange: (id: string, value: unknown) => void;
  /** Several fields at once (moving or removing a list item). */
  onChangeMany?: (patch: Settings, label: string) => void;
  /** The "Style" group lives in the Design tab. */
  hideStyle?: boolean;
}) {
  const groups = useMemo(
    () => groupSettings(defs).filter((group) => !(hideStyle && isStyleGroup(group.title))),
    [defs, hideStyle],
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
  const many = onChangeMany ?? ((patch: Settings) => Object.entries(patch).forEach(([id, value]) => onChange(id, value)));
  return (
    <div className="pv-groups">
      {groups.length > 1 && (
        <div className="pv-groups__tools">
          <button
            type="button"
            className="pv-link"
            onClick={() => setOpen(allOpen ? new Set() : new Set(groups.map((group) => group.title)))}
          >
            {allOpen ? "Collapse all" : "Expand all"}
          </button>
        </div>
      )}
      {groups.map((group) => {
        const isOpen = open.has(group.title);
        const list = group.list;
        const count = list
          ? `${Math.max(1, list.items.reduce((last, item, index) => (hasContent(item, values) ? index + 1 : last), 0))} / ${list.items.length}`
          : group.settings.filter((s) => s.id).length;
        return (
          <section key={group.title} className={`pv-group${isOpen ? " is-open" : ""}`}>
            <button
              type="button"
              className="pv-group__head"
              aria-expanded={isOpen}
              onClick={() => toggle(group.title)}
            >
              <span className="pv-group__icon">
                <Icon name={GROUP_ICON(group.title)} size={16} />
              </span>
              <span className="pv-group__title">{group.title}</span>
              <span className="pv-group__count">{count}</span>
              <svg className="pv-group__chev" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
                <path d="m4 6 4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
            </button>
            {isOpen &&
              (list ? (
                <div className="pv-group__body pv-group__body--list">
                  <ListGroup group={{ ...group, list }} values={values} onChange={onChange} onChangeMany={many} />
                </div>
              ) : (
                <FieldGrid defs={group.settings} values={values} onChange={onChange} />
              ))}
          </section>
        );
      })}
    </div>
  );
}

const plain = (html: unknown) =>
  String(html ?? "")
    .replace(/<\/p>\s*<p>/g, "\n\n")
    .replace(/<br\s*\/?>/g, "\n")
    .replace(/<[^>]+>/g, "")
    .trim();
const toHtml = (text: string) =>
  text
    .split(/\n{2,}/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => `<p>${part.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/\n/g, "<br>")}</p>`)
    .join("");

function Field({
  setting,
  value,
  onChange,
}: {
  setting: SettingDef;
  value: unknown;
  onChange: (value: unknown) => void;
}) {
  const id = `f-${setting.id ?? Math.random().toString(36).slice(2)}`;
  const label = setting.label ? (
    <label className="pv-field__label" htmlFor={id}>
      {setting.label}
    </label>
  ) : null;
  const info = setting.info ? <p className="pv-field__info">{setting.info}</p> : null;

  switch (setting.type) {
    case "paragraph":
      return <p className="pv-field__note">{setting.content}</p>;
    case "checkbox":
      return (
        <div className="pv-field pv-field--inline">
          <label className="pv-switch" htmlFor={id}>
            <input id={id} type="checkbox" checked={Boolean(value)} onChange={(event) => onChange(event.target.checked)} />
            <span className="pv-switch__track" aria-hidden="true" />
            <span className="pv-switch__label">{setting.label}</span>
          </label>
          {info}
        </div>
      );
    case "range": {
      const number = Number(value ?? setting.min ?? 0);
      return (
        <div className="pv-field">
          <div className="pv-field__row">
            {label}
            <span className="pv-field__value">
              {number}
              {setting.unit ?? ""}
            </span>
          </div>
          <input
            id={id}
            className="pv-range"
            type="range"
            min={setting.min}
            max={setting.max}
            step={setting.step ?? 1}
            value={number}
            style={{ ["--fill" as string]: `${((number - (setting.min ?? 0)) / ((setting.max ?? 100) - (setting.min ?? 0))) * 100}%` }}
            onChange={(event) => onChange(Number(event.target.value))}
          />
          {info}
        </div>
      );
    }
    case "select": {
      const options = setting.options ?? [];
      const icons = options.length > 4 && options.every((option) => hasIcon(option.value));
      if (icons) {
        return (
          <div className="pv-field">
            {label}
            <div className="pv-icons" role="radiogroup" aria-label={setting.label}>
              {options.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={value === option.value}
                  title={option.label}
                  className={`pv-icons__item${value === option.value ? " is-on" : ""}`}
                  onClick={() => onChange(option.value)}
                >
                  <Icon name={option.value} size={18} />
                </button>
              ))}
            </div>
            {info}
          </div>
        );
      }
      if (options.length <= 4) {
        return (
          <div className="pv-field">
            {label}
            <div className="pv-seg pv-seg--full" role="radiogroup" aria-label={setting.label}>
              {options.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={value === option.value}
                  className={value === option.value ? "is-on" : ""}
                  onClick={() => onChange(option.value)}
                >
                  {option.label}
                </button>
              ))}
            </div>
            {info}
          </div>
        );
      }
      return (
        <div className="pv-field">
          {label}
          <select id={id} className="pv-select pv-input" value={String(value ?? "")} onChange={(event) => onChange(event.target.value)}>
            {options.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          {info}
        </div>
      );
    }
    case "color": {
      const color = String(value ?? "");
      return (
        <div className="pv-field">
          {label}
          <div className="pv-color">
            <label className="pv-color__swatch" style={{ background: color || "transparent" }}>
              <input
                type="color"
                value={/^#[0-9a-f]{6}$/i.test(color) ? color : "#ffffff"}
                onChange={(event) => onChange(event.target.value)}
                aria-label={`${setting.label}: pick a color`}
              />
              {!color && <span className="pv-color__none" />}
            </label>
            <input
              id={id}
              className="pv-input"
              value={color}
              placeholder={setting.default ? "" : "Theme default"}
              onChange={(event) => onChange(event.target.value.trim())}
              spellCheck={false}
            />
            {color && !setting.default && (
              <button type="button" className="pv-color__clear" onClick={() => onChange("")} title="Use the theme's color">
                <Icon name="plus" size={14} style={{ transform: "rotate(45deg)" }} />
              </button>
            )}
          </div>
          {info}
        </div>
      );
    }
    case "textarea":
      return (
        <div className="pv-field">
          {label}
          <textarea id={id} className="pv-input" rows={3} value={String(value ?? "")} onChange={(event) => onChange(event.target.value)} />
          {info}
        </div>
      );
    case "richtext":
    case "inline_richtext":
      return (
        <div className="pv-field">
          {label}
          <textarea id={id} className="pv-input" rows={4} value={plain(value)} onChange={(event) => onChange(toHtml(event.target.value))} />
          <p className="pv-field__info">{setting.info ?? "An empty line starts a new paragraph."}</p>
        </div>
      );
    case "number":
      return (
        <div className="pv-field">
          {label}
          <input id={id} className="pv-input" type="number" value={String(value ?? "")} onChange={(event) => onChange(event.target.value === "" ? "" : Number(event.target.value))} />
          {info}
        </div>
      );
    case "image_picker":
    case "video":
      return (
        <div className="pv-field">
          {label}
          <div className="pv-media">
            <span className="pv-media__thumb">
              {value && setting.type === "image_picker" ? <img src={String(value)} alt="" /> : <Icon name={setting.type === "video" ? "play" : "eye"} size={18} />}
            </span>
            <input
              id={id}
              className="pv-input"
              value={String(value ?? "")}
              placeholder="https://cdn.shopify.com/…"
              onChange={(event) => onChange(event.target.value.trim())}
            />
          </div>
          <p className="pv-field__info">
            {setting.info ?? "Paste a link to the file. In Shopify: Content → Files → copy link."}
          </p>
        </div>
      );
    case "collection":
      return <ResourceField setting={setting} value={value} onChange={onChange} kind="collection" />;
    case "product":
    case "product_list":
      return <ResourceField setting={setting} value={value} onChange={onChange} kind="product" />;
    default:
      return (
        <div className="pv-field">
          {label}
          <input
            id={id}
            className="pv-input"
            value={String(value ?? "")}
            placeholder={setting.type === "url" ? "/collections/all or https://…" : setting.placeholder}
            onChange={(event) => onChange(event.target.value)}
          />
          {info}
        </div>
      );
  }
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
    <div className="pv-field">
      <span className="pv-field__label">{setting.label}</span>
      {handles.length > 0 && (
        <div className="pv-chips">
          {handles.map((handle) => (
            <span key={handle} className="pv-chip">
              {handle}
              <button
                type="button"
                className="pv-chip__x"
                aria-label={`Remove ${handle}`}
                onClick={() => onChange(multiple ? handles.filter((h) => h !== handle) : "")}
              >
                ×
              </button>
            </span>
          ))}
        </div>
      )}
      <s-button icon={handles.length ? "edit" : "plus"} onClick={pick}>
        {handles.length ? "Change" : `Choose ${kind}${multiple ? "s" : ""}`}
      </s-button>
      {setting.info && <p className="pv-field__info">{setting.info}</p>}
    </div>
  );
}
