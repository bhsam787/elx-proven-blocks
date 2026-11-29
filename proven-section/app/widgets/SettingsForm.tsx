import { useMemo, useState } from "react";
import { Icon, hasIcon } from "../components/Icon";
import type { SettingDef, Settings } from "./registry";

interface Group {
  title: string;
  settings: SettingDef[];
}

/** Splits the definition at its "header" entries into groups. */
export function groupSettings(defs: SettingDef[]): Group[] {
  const groups: Group[] = [];
  for (const setting of defs) {
    if (setting.type === "header") groups.push({ title: setting.content ?? "", settings: [] });
    else {
      if (!groups.length) groups.push({ title: "Content", settings: [] });
      groups[groups.length - 1].settings.push(setting);
    }
  }
  return groups.filter((group) => group.settings.length);
}

const GROUP_ICON = (title: string) => {
  const t = title.toLowerCase();
  if (t.includes("style") || t.includes("color") || t.includes("design")) return "sparkle";
  if (t.includes("ship") || t.includes("deliver")) return "truck";
  if (t.includes("review")) return "star";
  if (t.includes("layout")) return "layers";
  return "wand";
};

/** The editor's settings column: one accordion per group. */
export function SettingsForm({
  defs,
  values,
  onChange,
}: {
  defs: SettingDef[];
  values: Settings;
  onChange: (id: string, value: unknown) => void;
}) {
  const groups = useMemo(() => groupSettings(defs), [defs]);
  const [open, setOpen] = useState<string | null>(groups[0]?.title ?? null);
  return (
    <div className="pv-groups">
      {groups.map((group) => {
        const isOpen = open === group.title;
        return (
          <section key={group.title} className={`pv-group${isOpen ? " is-open" : ""}`}>
            <button
              type="button"
              className="pv-group__head"
              aria-expanded={isOpen}
              onClick={() => setOpen(isOpen ? null : group.title)}
            >
              <span className="pv-group__icon">
                <Icon name={GROUP_ICON(group.title)} size={16} />
              </span>
              <span className="pv-group__title">{group.title}</span>
              <span className="pv-group__count">{group.settings.filter((s) => s.id).length}</span>
              <svg className="pv-group__chev" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
                <path d="m4 6 4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
            </button>
            {isOpen && (
              <div className="pv-group__body">
                {group.settings.map((setting, index) => (
                  <Field
                    key={setting.id ?? `p-${index}`}
                    setting={setting}
                    value={setting.id ? values[setting.id] : undefined}
                    onChange={(value) => setting.id && onChange(setting.id, value)}
                  />
                ))}
              </div>
            )}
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

export function Field({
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
      <button type="button" className="pv-btn pv-btn--sm" onClick={pick}>
        <Icon name="plus" size={14} />
        {handles.length ? "Change" : `Choose ${kind}${multiple ? "s" : ""}`}
      </button>
      {setting.info && <p className="pv-field__info">{setting.info}</p>}
    </div>
  );
}
