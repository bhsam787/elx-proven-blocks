import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Icon } from "../components/Icon";
import {
  ANIMATIONS,
  FONTS,
  SHADOWS,
  MOBILE_KEYS,
  groupsFor,
  phoneCount,
  styleCount,
  type Design,
  type PartKind,
  type PartStyle,
  type StyleKey,
  type StyleValue,
} from "./design";

/** A part found in the preview (in page order). */
export interface DesignPart {
  selector: string;
  label: string;
  kind: PartKind;
  /** How many elements it styles (e.g. 3 product rows). */
  count: number;
}

export const ROOT = ":root";

const KIND_ICON: Record<PartKind, string> = {
  section: "layers",
  text: "type",
  button: "cursor",
  media: "image",
  box: "square",
  layout: "grid",
};
const KIND_NAME: Record<PartKind, string> = {
  section: "Whole section",
  text: "Text",
  button: "Button",
  media: "Image / icon",
  box: "Card",
  layout: "Layout",
};

/* ---------- Small controls (blank = keep the section's own look) ---------- */

/** Which screen the controls edit; on phones, `base` is the desktop style they fall back to. */
const View = createContext<{ phone: boolean; base: PartStyle }>({ phone: false, base: {} });
/** A control's key is a phone override right now (else it's shared with desktop). */
function usePhone(k?: StyleKey) {
  const { phone, base } = useContext(View);
  const on = phone && !!k && MOBILE_KEYS.has(k);
  return { on, inherited: on && k ? base[k] : undefined };
}

function Row({
  label,
  onReset,
  set,
  phone,
  children,
}: {
  label: string;
  onReset?: () => void;
  set?: boolean;
  /** This control edits the phone value. */
  phone?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={`pv-dz-row${set ? " is-set" : ""}${phone ? " is-phone" : ""}`}>
      <span className="pv-dz-row__label">
        {label}
        {phone && set && (
          <span className="pv-dz-row__phone" title="Phones only">
            <Icon name="phone" size={11} />
          </span>
        )}
        {set && onReset && (
          <button
            type="button"
            className="pv-dz-row__reset"
            onClick={onReset}
            title={phone ? "Back to the desktop value" : "Back to the section's own look"}
            aria-label={`Reset ${label}`}
          >
            ↺
          </button>
        )}
      </span>
      {children}
    </div>
  );
}

function ColorControl({ label, value, onChange }: { label: string; value?: StyleValue; onChange: (value: string | undefined) => void }) {
  const color = typeof value === "string" ? value : "";
  return (
    <Row label={label} set={!!color} onReset={() => onChange(undefined)}>
      <div className="pv-color pv-dz-color">
        <label className="pv-color__swatch" style={{ background: color || "transparent" }}>
          <input
            type="color"
            value={/^#[0-9a-f]{6}$/i.test(color) ? color : "#ffffff"}
            onChange={(event) => onChange(event.target.value)}
            aria-label={`${label}: pick a color`}
          />
          {!color && <span className="pv-color__none" />}
        </label>
        <input
          className="pv-input"
          value={color}
          placeholder="Auto"
          onChange={(event) => onChange(event.target.value.trim() || undefined)}
          spellCheck={false}
          aria-label={label}
        />
      </div>
    </Row>
  );
}

function SliderControl({
  label,
  value,
  min,
  max,
  step = 1,
  unit = "px",
  start,
  k,
  onChange,
}: {
  label: string;
  k?: StyleKey;
  value?: StyleValue;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  /** Where the knob sits while the value is still "Auto". */
  start?: number;
  onChange: (value: number | undefined) => void;
}) {
  const { on: phone, inherited } = usePhone(k);
  const set = value !== undefined && value !== "";
  const fromDesktop = !set && inherited !== undefined && inherited !== "";
  const current = set ? Number(value) : fromDesktop ? Number(inherited) : (start ?? min);
  const fill = ((current - min) / (max - min)) * 100;
  return (
    <Row label={label} set={set} phone={phone} onReset={() => onChange(undefined)}>
      <div className="pv-dz-slider">
        <input
          type="range"
          className="pv-range"
          min={min}
          max={max}
          step={step}
          value={current}
          style={{ ["--fill" as string]: set ? `${fill}%` : "0%" }}
          onChange={(event) => onChange(Number(event.target.value))}
          aria-label={label}
        />
        <span className={`pv-dz-slider__val${set ? "" : " is-auto"}`} title={phone && !set ? "Same as desktop" : undefined}>
          {set || fromDesktop ? `${current}${unit}` : "Auto"}
        </span>
      </div>
    </Row>
  );
}

function ChoiceControl({
  label,
  k,
  value,
  options,
  onChange,
}: {
  label: string;
  k?: StyleKey;
  value?: StyleValue;
  options: { value: string; label: ReactNode; title?: string }[];
  onChange: (value: string | undefined) => void;
}) {
  const { on: phone, inherited } = usePhone(k);
  const set = value !== undefined && value !== "";
  return (
    <Row label={label} set={set} phone={phone} onReset={() => onChange(undefined)}>
      <div className="pv-seg pv-dz-seg" role="radiogroup" aria-label={label}>
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={value === option.value}
            className={value === option.value ? "is-on" : !set && inherited === option.value ? "is-inherit" : ""}
            title={option.title}
            // A second click on the chosen option goes back to "Auto".
            onClick={() => onChange(value === option.value ? undefined : option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </Row>
  );
}

function SelectControl({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value?: StyleValue;
  options: { value: string; label: string }[];
  onChange: (value: string | undefined) => void;
}) {
  const set = value !== undefined && value !== "";
  return (
    <Row label={label} set={set} onReset={() => onChange(undefined)}>
      <select className="pv-select pv-input" value={String(value ?? "")} onChange={(event) => onChange(event.target.value || undefined)} aria-label={label}>
        <option value="">Auto</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </Row>
  );
}

function SwitchControl({ label, value, onChange }: { label: string; value?: StyleValue; onChange: (value: boolean | undefined) => void }) {
  return (
    <label className="pv-switch pv-dz-switch">
      <input type="checkbox" checked={!!value} onChange={(event) => onChange(event.target.checked || undefined)} />
      <span className="pv-switch__track" aria-hidden="true" />
      <span className="pv-switch__label">{label}</span>
    </label>
  );
}

function Group({ title, icon, children }: { title: string; icon: string; children: ReactNode }) {
  return (
    <div className="pv-dz-group">
      <span className="pv-dz-group__title">
        <Icon name={icon} size={13} /> {title}
      </span>
      <div className="pv-dz-group__grid">{children}</div>
    </div>
  );
}

/* ---------- Control sets ---------- */

type Set = (key: StyleKey, value: StyleValue | undefined, label: string) => void;

const WEIGHTS = [
  { value: "300", label: "Light" },
  { value: "400", label: "Regular" },
  { value: "500", label: "Medium" },
  { value: "600", label: "Semibold" },
  { value: "700", label: "Bold" },
  { value: "800", label: "Extra bold" },
];

function TextControls({ style, set }: { style: PartStyle; set: Set }) {
  return (
    <Group title="Text" icon="type">
      <SelectControl label="Font" value={style.font} options={FONTS} onChange={(v) => set("font", v, "Font")} />
      <SelectControl label="Weight" value={style.weight} options={WEIGHTS} onChange={(v) => set("weight", v, "Weight")} />
      <SliderControl label="Size" k="size" value={style.size} min={9} max={72} start={16} onChange={(v) => set("size", v, "Text size")} />
      <ColorControl label="Color" value={style.color} onChange={(v) => set("color", v, "Text color")} />
      <ChoiceControl
        label="Case"
        k="transform" value={style.transform}
        options={[
          { value: "none", label: "Aa", title: "As typed" },
          { value: "uppercase", label: "AA", title: "UPPERCASE" },
          { value: "lowercase", label: "aa", title: "lowercase" },
          { value: "capitalize", label: "Ab", title: "Capitalize Each Word" },
        ]}
        onChange={(v) => set("transform", v, "Letter case")}
      />
      <ChoiceControl
        label="Align"
        k="align" value={style.align}
        options={[
          { value: "left", label: <Icon name="alignLeft" size={14} />, title: "Left" },
          { value: "center", label: <Icon name="alignCenter" size={14} />, title: "Center" },
          { value: "right", label: <Icon name="alignRight" size={14} />, title: "Right" },
        ]}
        onChange={(v) => set("align", v, "Text align")}
      />
      <SliderControl label="Letter spacing" k="ls" value={style.ls} min={-0.05} max={0.3} step={0.01} unit="em" start={0} onChange={(v) => set("ls", v, "Letter spacing")} />
      <SliderControl label="Line height" k="lh" value={style.lh} min={0.9} max={2.4} step={0.05} unit="" start={1.4} onChange={(v) => set("lh", v, "Line height")} />
      <div className="pv-dz-wide">
        <SwitchControl label="Italic" value={style.italic} onChange={(v) => set("italic", v, "Italic")} />
      </div>
    </Group>
  );
}

function BoxControls({ style, set, kind }: { style: PartStyle; set: Set; kind: PartKind }) {
  return (
    <Group title={kind === "layout" ? "Spacing & box" : "Box"} icon="square">
      <ColorControl label="Background" value={style.bg} onChange={(v) => set("bg", v, "Background")} />
      <SliderControl label="Corner radius" k="radius" value={style.radius} min={0} max={48} start={0} onChange={(v) => set("radius", v, "Corner radius")} />
      <SliderControl label="Padding top & bottom" k="padY" value={style.padY} min={0} max={80} start={0} onChange={(v) => set("padY", v, "Padding")} />
      <SliderControl label="Padding sides" k="padX" value={style.padX} min={0} max={80} start={0} onChange={(v) => set("padX", v, "Padding")} />
      <SliderControl label="Gap between items" k="gap" value={style.gap} min={0} max={48} start={0} onChange={(v) => set("gap", v, "Gap")} />
      <SliderControl label="Border width" k="bw" value={style.bw} min={0} max={8} start={0} onChange={(v) => set("bw", v, "Border")} />
      <ChoiceControl
        label="Border style"
        k="bs" value={style.bs}
        options={[
          { value: "solid", label: "Solid" },
          { value: "dashed", label: "Dashed" },
          { value: "dotted", label: "Dotted" },
        ]}
        onChange={(v) => set("bs", v, "Border style")}
      />
      <ColorControl label="Border color" value={style.bc} onChange={(v) => set("bc", v, "Border color")} />
      <ChoiceControl
        label="Shadow"
        k="shadow" value={style.shadow}
        options={SHADOWS.map((shadow) => ({ value: shadow.value, label: shadow.label }))}
        onChange={(v) => set("shadow", v, "Shadow")}
      />
      <SliderControl label="Opacity" k="opacity" value={style.opacity} min={0} max={100} unit="%" start={100} onChange={(v) => set("opacity", v, "Opacity")} />
    </Group>
  );
}

function SizeControls({ style, set }: { style: PartStyle; set: Set }) {
  return (
    <Group title="Size & color" icon="image">
      <SliderControl label="Width" k="w" value={style.w} min={8} max={640} start={48} onChange={(v) => set("w", v, "Width")} />
      <SliderControl label="Height" k="h" value={style.h} min={8} max={640} start={48} onChange={(v) => set("h", v, "Height")} />
      <ChoiceControl
        label="Image fit"
        k="fit" value={style.fit}
        options={[
          { value: "cover", label: "Fill" },
          { value: "contain", label: "Fit" },
        ]}
        onChange={(v) => set("fit", v, "Image fit")}
      />
      <ColorControl label="Icon color" value={style.color} onChange={(v) => set("color", v, "Icon color")} />
    </Group>
  );
}

function HoverControls({ style, set }: { style: PartStyle; set: Set }) {
  return (
    <Group title="On hover" icon="cursor">
      <ColorControl label="Background" value={style.hoverBg} onChange={(v) => set("hoverBg", v, "Hover background")} />
      <ColorControl label="Text color" value={style.hoverColor} onChange={(v) => set("hoverColor", v, "Hover text")} />
      <ColorControl label="Border color" value={style.hoverBc} onChange={(v) => set("hoverBc", v, "Hover border")} />
      <div className="pv-dz-wide">
        <SwitchControl label="Lift a little" value={style.hoverLift} onChange={(v) => set("hoverLift", v, "Hover lift")} />
      </div>
    </Group>
  );
}

function ShowControls({ style, set }: { style: PartStyle; set: Set }) {
  return (
    <Group title="Visibility" icon="eye">
      <div className="pv-dz-wide pv-dz-switches">
        <SwitchControl label="Hide it" value={style.hide} onChange={(v) => set("hide", v, "Hidden")} />
        <SwitchControl label="Hide on phones" value={style.hideMobile} onChange={(v) => set("hideMobile", v, "Hidden on phones")} />
        <SwitchControl label="Hide on desktop" value={style.hideDesktop} onChange={(v) => set("hideDesktop", v, "Hidden on desktop")} />
      </div>
    </Group>
  );
}

function SectionControls({ style, set, hide }: { style: PartStyle; set: Set; hide: globalThis.Set<StyleKey> }) {
  return (
    <>
      <Group title="Colors" icon="sparkle">
        {!hide.has("accent") && <ColorControl label="Accent (buttons, highlights)" value={style.accent} onChange={(v) => set("accent", v, "Accent color")} />}
        {!hide.has("text") && <ColorControl label="Text" value={style.text} onChange={(v) => set("text", v, "Text color")} />}
        <ColorControl label="Secondary text" value={style.muted} onChange={(v) => set("muted", v, "Secondary text")} />
        <ColorControl label="Lines & borders" value={style.line} onChange={(v) => set("line", v, "Line color")} />
        {!hide.has("bg") && <ColorControl label="Background" value={style.bg} onChange={(v) => set("bg", v, "Section background")} />}
      </Group>
      <Group title="Typography" icon="type">
        <SelectControl label="Font" value={style.font} options={FONTS} onChange={(v) => set("font", v, "Section font")} />
        <ChoiceControl
          label="Align"
          k="align" value={style.align}
          options={[
            { value: "left", label: <Icon name="alignLeft" size={14} />, title: "Left" },
            { value: "center", label: <Icon name="alignCenter" size={14} />, title: "Center" },
            { value: "right", label: <Icon name="alignRight" size={14} />, title: "Right" },
          ]}
          onChange={(v) => set("align", v, "Section align")}
        />
      </Group>
      <Group title="Spacing & size" icon="layers">
        {!hide.has("mt") && <SliderControl label="Space above" k="mt" value={style.mt} min={0} max={120} start={0} onChange={(v) => set("mt", v, "Space above")} />}
        {!hide.has("mb") && <SliderControl label="Space below" k="mb" value={style.mb} min={0} max={120} start={0} onChange={(v) => set("mb", v, "Space below")} />}
        <SliderControl label="Padding top & bottom" k="padY" value={style.padY} min={0} max={120} start={0} onChange={(v) => set("padY", v, "Section padding")} />
        <SliderControl label="Padding sides" k="padX" value={style.padX} min={0} max={120} start={0} onChange={(v) => set("padX", v, "Section padding")} />
        <SliderControl label="Max width" k="maxw" value={style.maxw} min={240} max={1600} step={10} start={1200} onChange={(v) => set("maxw", v, "Max width")} />
        <ChoiceControl
          label="Position"
          k="place" value={style.place}
          options={[
            { value: "left", label: "Left" },
            { value: "center", label: "Center" },
            { value: "right", label: "Right" },
          ]}
          onChange={(v) => set("place", v, "Position")}
        />
      </Group>
      <Group title="Border & shadow" icon="square">
        {!hide.has("radius") && <SliderControl label="Corner radius" k="radius" value={style.radius} min={0} max={48} start={0} onChange={(v) => set("radius", v, "Corner radius")} />}
        <SliderControl label="Border width" k="bw" value={style.bw} min={0} max={8} start={0} onChange={(v) => set("bw", v, "Border")} />
        <ColorControl label="Border color" value={style.bc} onChange={(v) => set("bc", v, "Border color")} />
        <ChoiceControl
          label="Shadow"
          k="shadow" value={style.shadow}
          options={SHADOWS.map((shadow) => ({ value: shadow.value, label: shadow.label }))}
          onChange={(v) => set("shadow", v, "Shadow")}
        />
      </Group>
      <Group title="Visibility & motion" icon="eye">
        <div className="pv-dz-wide pv-dz-switches">
          <SwitchControl label="Hide on phones" value={style.hideMobile} onChange={(v) => set("hideMobile", v, "Hidden on phones")} />
          <SwitchControl label="Hide on desktop" value={style.hideDesktop} onChange={(v) => set("hideDesktop", v, "Hidden on desktop")} />
        </div>
        <SelectControl label="Entrance animation" value={style.anim} options={ANIMATIONS.filter((item) => item.value)} onChange={(v) => set("anim", v, "Entrance animation")} />
      </Group>
    </>
  );
}

/* ---------- The panel ---------- */

/**
 * The Design tab: the whole section and every part of it, each with its own
 * typography, box, hover and visibility controls. Parts can also be picked by
 * clicking them in the preview.
 */
export function DesignPanel({
  design,
  parts,
  selected,
  onSelect,
  onHover,
  sectionFields,
  hideRoot = [],
  onChange,
  device,
  onDevice,
}: {
  /** The preview's device: on mobile, size and spacing changes are phone-only. */
  device: "desktop" | "mobile";
  onDevice: (device: "desktop" | "mobile") => void;
  design: Design;
  parts: DesignPart[];
  selected: string | null;
  onSelect: (selector: string | null) => void;
  /** The section's own style settings (accent, background, spacing…), shown first under "Whole section". */
  sectionFields?: ReactNode;
  /** Whole-section controls the section's own settings already cover. */
  hideRoot?: StyleKey[];
  /** Hovering a part in the list outlines it in the preview. */
  onHover: (selector: string | null) => void;
  /** A new design; `label` names the change for ELX ("Heading · Text size"). */
  onChange: (design: Design, label: string, key: string) => void;
}) {
  const [showLayout, setShowLayout] = useState(false);
  const openRef = useRef<HTMLDivElement>(null);

  // A part picked in the preview scrolls into view here.
  useEffect(() => {
    if (!selected) return;
    const id = window.setTimeout(() => openRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }), 60);
    return () => window.clearTimeout(id);
  }, [selected]);

  const styleOf = (selector: string): PartStyle => (selector === ROOT ? (design.root ?? {}) : (design.parts?.[selector] ?? {}));
  const phone = device === "mobile";
  const update = (selector: string, label: string) => (key: StyleKey, value: StyleValue | undefined, what: string) => {
    const style: PartStyle = { ...styleOf(selector) };
    const empty = value === undefined || value === "" || value === false;
    if (phone && MOBILE_KEYS.has(key)) {
      // A phone override: desktop keeps its value.
      const m = { ...(style.m ?? {}) };
      if (empty) delete m[key];
      else m[key] = value;
      if (Object.keys(m).length) style.m = m;
      else delete style.m;
      what = `${what} on phones`;
    } else if (empty) delete style[key];
    else style[key] = value;
    const next: Design =
      selector === ROOT
        ? { ...design, root: style }
        : { ...design, parts: { ...(design.parts ?? {}), [selector]: style } };
    if (selector !== ROOT && !Object.keys(style).length) delete next.parts![selector];
    onChange(next, `${label} · ${what}`, `${selector}:${key}`);
  };
  const resetPart = (selector: string, label: string) => {
    const next: Design = { ...design, parts: { ...(design.parts ?? {}) } };
    if (selector === ROOT) next.root = {};
    else delete next.parts![selector];
    onChange(next, `${label} · back to its own look`, `${selector}:reset`);
  };

  const main = parts.filter((part) => part.kind !== "layout");
  const layout = parts.filter((part) => part.kind === "layout");
  // A layout part picked in the preview opens the layout list.
  const pickedLayout = !!selected && layout.some((part) => part.selector === selected);
  useEffect(() => {
    if (pickedLayout) setShowLayout(true);
  }, [pickedLayout, selected]);
  const all = [design.root, ...Object.values(design.parts ?? {})];
  const edited = all.reduce((sum, style) => sum + styleCount(style), 0);
  const onPhone = all.reduce((sum, style) => sum + phoneCount(style), 0);

  const item = (part: DesignPart) => {
    const isOpen = selected === part.selector;
    const style = styleOf(part.selector);
    const count = styleCount(style);
    const phones = phoneCount(style);
    // On phones the controls show the phone values (size & spacing), the rest is shared.
    const shown: PartStyle = phone ? { ...style, ...Object.fromEntries([...MOBILE_KEYS].map((key) => [key, style.m?.[key]])) } : style;
    const set = update(part.selector, part.label);
    return (
      <div key={part.selector} className={`pv-dz-part${isOpen ? " is-open" : ""}`} ref={isOpen ? openRef : undefined}>
        <button
          type="button"
          className="pv-dz-part__head"
          aria-expanded={isOpen}
          onClick={() => onSelect(isOpen ? null : part.selector)}
          onMouseEnter={() => onHover(part.selector)}
          onMouseLeave={() => onHover(null)}
          onFocus={() => onHover(part.selector)}
          onBlur={() => onHover(null)}
        >
          <span className={`pv-dz-part__icon is-${part.kind}`}>
            <Icon name={KIND_ICON[part.kind]} size={14} />
          </span>
          <span className="pv-dz-part__name">
            <b>{part.label}</b>
            <small>
              {KIND_NAME[part.kind]}
              {part.count > 1 ? ` · styles all ${part.count}` : ""}
            </small>
          </span>
          {count > 0 && <span className="pv-dz-part__badge">{count} edited</span>}
          {phones > 0 && (
            <span className="pv-dz-part__badge is-phone" title={`${phones} phone-only changes`}>
              <Icon name="phone" size={11} /> {phones}
            </span>
          )}
          <svg className="pv-group__chev" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
            <path d="m4 6 4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        </button>
        {isOpen && (
          <View.Provider value={{ phone, base: style }}>
          <div className="pv-dz-part__body">
            {part.kind === "section" ? (
              <>
                {sectionFields && (
                  <div className="pv-dz-group">
                    <span className="pv-dz-group__title">
                      <Icon name="sparkle" size={13} /> Section style
                    </span>
                    {sectionFields}
                  </div>
                )}
                <SectionControls style={shown} set={set} hide={new Set(hideRoot)} />
              </>
            ) : (
              groupsFor(part.kind).map((group) =>
                group === "text" ? (
                  <TextControls key={group} style={shown} set={set} />
                ) : group === "box" ? (
                  <BoxControls key={group} style={shown} set={set} kind={part.kind} />
                ) : group === "size" ? (
                  <SizeControls key={group} style={shown} set={set} />
                ) : group === "hover" ? (
                  <HoverControls key={group} style={shown} set={set} />
                ) : (
                  <ShowControls key={group} style={shown} set={set} />
                ),
              )
            )}
            {count > 0 && (
              <button type="button" className="pv-link pv-dz-part__reset" onClick={() => resetPart(part.selector, part.label)}>
                ↺ Reset {part.label.toLowerCase()} to its own look
              </button>
            )}
          </div>
          </View.Provider>
        )}
      </div>
    );
  };

  return (
    <div className="pv-dz">
      <div className={`pv-dz__screen${phone ? " is-phone" : ""}`}>
        <div className="pv-seg pv-dz-seg" role="radiogroup" aria-label="Which screen">
          <button type="button" role="radio" aria-checked={!phone} className={!phone ? "is-on" : ""} onClick={() => onDevice("desktop")}>
            <Icon name="desktop" size={14} /> Desktop & all
          </button>
          <button type="button" role="radio" aria-checked={phone} className={phone ? "is-on" : ""} onClick={() => onDevice("mobile")}>
            <Icon name="phone" size={14} /> Phones
            {onPhone > 0 && <span className="pv-dz__count">{onPhone}</span>}
          </button>
        </div>
        <p>
          {phone
            ? "Sizes, spacing and alignment you change now are for phones only. Colors, fonts and hover stay the same on every screen."
            : "Changes here apply on every screen. Switch to Phones to fine-tune sizes and spacing for small screens."}
        </p>
      </div>
      <p className="pv-dz__tip">
        <Icon name="cursor" size={14} />
        <span>
          Switch the preview to <b>Select</b> and click any part to style it. Blank means the section&apos;s own look; ↺ puts a control back.
          {edited > 0 && <b className="pv-dz__edited"> {edited} changes</b>}
        </span>
      </p>
      {item({ selector: ROOT, label: "Whole section", kind: "section", count: 1 })}
      <span className="pv-dz__label">Parts</span>
      {main.length ? main.map(item) : <p className="pv-dz__empty">The parts show up once the preview has loaded.</p>}
      {layout.length > 0 && (
        <>
          <button type="button" className="pv-link pv-dz__more" onClick={() => setShowLayout((on) => !on)} aria-expanded={showLayout}>
            {showLayout ? "Hide" : "Show"} layout parts ({layout.length}): rows, grids, wrappers
          </button>
          {showLayout && layout.map(item)}
        </>
      )}
    </div>
  );
}
