import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { PolarisField, PolarisSelect, PolarisSwitch, RangeField, Segmented } from "./polaris";
import {
  ANIMATIONS,
  FONTS,
  SHADOWS,
  MOBILE_KEYS,
  desktopCount,
  groupsFor,
  partFields,
  phoneCount,
  styleCount,
  type Design,
  type PartKind,
  type PartStyle,
  type StyleKey,
  type StyleValue,
} from "./design";
import { scrollToEl } from "../utils/scroll";

/** A part found in the preview (in page order). */
export interface DesignPart {
  selector: string;
  label: string;
  kind: PartKind;
  /** How many elements it styles (e.g. 3 product rows). */
  count: number;
  /** Whole settings shown in this part. `extra`: shown beside the part's own field (e.g. picked-state colour), not instead of it. */
  moved?: { name: string; key: StyleKey; extra?: boolean }[];
  /** The part's text as the preview shows it now (before any Design value): where Size / Line height start. */
  now?: { size?: number; lh?: number; ls?: number; lhOff?: boolean };
  /** Icons / photos inside the part, with their size in the preview now (px): adds Icon size / Photo height. */
  media?: { icon?: number; photo?: number; cover?: number; fit?: boolean; video?: boolean };
  /** Measured: "Space between items" can't change anything (not a row/grid, or fewer than two items). */
  gapOff?: boolean;
}

const ROOT = ":root";

const KIND_ICON: Record<PartKind, string> = {
  section: "layout-section",
  text: "text",
  button: "button",
  media: "image",
  box: "layout-block",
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

/**
 * Which screens the controls edit (user 2026-12-24): "all" = every device (the base style); "desktop"
 * (≥750px) or "mobile" (≤749px) = only that device, for sizes, spacing and alignment (`d` / `m`).
 * On a device, `base` is the "All devices" style the control falls back to.
 */
export type DesignScope = "all" | "desktop" | "mobile";
const SCOPE_NAME: Record<Exclude<DesignScope, "all">, string> = { desktop: "Desktop", mobile: "Mobile" };
/** Title + one line for each scope, shown at the top of the Design tab. */
const SCOPE_TEXT: Record<DesignScope, { title: string; line: string }> = {
  all: {
    title: "All devices",
    line: "Changes show on every screen. Use Desktop or Mobile to fine-tune one screen.",
  },
  desktop: {
    title: "Desktop only",
    line: "750px and wider, tablets too. Size and spacing changes apply only here.",
  },
  mobile: {
    title: "Mobile only",
    line: "Phones up to 749px. Size and spacing changes apply only here.",
  },
};
const View = createContext<{ scope: DesignScope; base: PartStyle }>({ scope: "all", base: {} });
/** A control's key is a device-only value right now (else it's shared by every device). */
function useDeviceValue(k?: StyleKey) {
  const { scope, base } = useContext(View);
  const on = scope !== "all" && !!k && MOBILE_KEYS.has(k);
  return { device: on ? (scope as Exclude<DesignScope, "all">) : undefined, inherited: on && k ? base[k] : undefined };
}

/** The label line of a control: its name, a device mark, and ↺ to go back (to All devices, or the section's own look). */
function RowLabel({
  label,
  set,
  device,
  onReset,
}: {
  label: string;
  set?: boolean;
  device?: Exclude<DesignScope, "all">;
  onReset?: () => void;
}) {
  return (
    <span className="pvz-row__label">
      {label && <s-text type={set ? "strong" : undefined}>{label}</s-text>}
      {device && set && (
        <span className="pv-badgewrap" title={`${SCOPE_NAME[device]} only`}>
          <s-icon type={device} size="small" color="subdued" />
        </span>
      )}
      {set && onReset && (
        <s-button
          variant="tertiary"
          icon="reset"
          onClick={onReset}
          accessibilityLabel={`Reset ${label}: ${device ? "back to the All devices value" : "back to the section's own look"}`}
        />
      )}
    </span>
  );
}

function Row({
  label,
  onReset,
  set,
  device,
  wide = false,
  children,
}: {
  label: string;
  onReset?: () => void;
  set?: boolean;
  /** This control edits a desktop-only or mobile-only value. */
  device?: Exclude<DesignScope, "all">;
  /** Takes the whole row of the two-column grid (user, 2026-12-24: half-width rows left empty space on the right). */
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={`pvz-row${set ? " is-set" : ""}${wide ? " pvz-wide" : ""}`}>
      <RowLabel label={label} set={set} device={device} onReset={onReset} />
      {children}
    </div>
  );
}

function ColorControl({ label, value, onChange }: { label: string; value?: StyleValue; onChange: (value: string | undefined) => void }) {
  const color = typeof value === "string" ? value : "";
  return (
    <Row label={label} set={!!color} onReset={() => onChange(undefined)}>
      <PolarisField kind="color" label={label} hideLabel value={color} placeholder="Auto" onValue={(next) => onChange(next.trim() || undefined)} />
    </Row>
  );
}

/** Sliders whose "Auto" start is measured from the preview, so it is worth showing. */
const SHOW_START = new Set<StyleKey>(["size", "lh", "ls", "isz", "imgh"]);

function SliderControl({
  label,
  value,
  min,
  max,
  step = 1,
  unit = "px",
  start,
  showStart,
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
  /** Show "Auto · start" also for a key not in SHOW_START (the start was measured here). */
  showStart?: boolean;
  onChange: (value: number | undefined) => void;
}) {
  const { device, inherited } = useDeviceValue(k);
  const set = value !== undefined && value !== "";
  const fromAll = !set && inherited !== undefined && inherited !== "";
  const current = set ? Number(value) : fromAll ? Number(inherited) : (start ?? min);
  return (
    <div className={`pvz-row${set ? " is-set" : ""}`}>
      <RangeField
        label={label}
        value={current}
        min={min}
        max={max}
        step={step}
        muted={!set}
        unit={unit}
        display={set || fromAll ? `${current}${unit}` : start !== undefined && k && (showStart || SHOW_START.has(k)) ? `Auto · ${start}${unit}` : "Auto"}
        labelExtra={<RowLabel label="" set={set} device={device} onReset={() => onChange(undefined)} />}
        onValue={(next) => onChange(next)}
      />
    </div>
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
  options: { value: string; label?: string; icon?: string; title?: string }[];
  onChange: (value: string | undefined) => void;
}) {
  const { device, inherited } = useDeviceValue(k);
  const set = value !== undefined && value !== "";
  // Not set for this device: the All devices choice shows as pressed (it's what this device gets).
  const shown = set ? String(value) : typeof inherited === "string" ? inherited : undefined;
  return (
    <Row label={label} set={set} device={device} wide={options.length > 4} onReset={() => onChange(undefined)}>
      {/* The picked option can't be pressed again (lockSelected.ts); ↺ goes back to Auto. */}
      <Segmented label={label} value={shown} options={options} onValue={(next) => onChange(next)} />
    </Row>
  );
}

function SelectControl({
  label,
  value,
  options,
  wide,
  onChange,
}: {
  label: string;
  value?: StyleValue;
  options: { value: string; label: string }[];
  wide?: boolean;
  onChange: (value: string | undefined) => void;
}) {
  const set = value !== undefined && value !== "";
  return (
    <Row label={label} set={set} wide={wide} onReset={() => onChange(undefined)}>
      <PolarisSelect
        label={label}
        hideLabel
        value={String(value ?? "")}
        options={[{ value: "", label: "Auto" }, ...options]}
        onValue={(next) => onChange(next || undefined)}
      />
    </Row>
  );
}

function SwitchControl({ label, value, onChange }: { label: string; value?: StyleValue; onChange: (value: boolean | undefined) => void }) {
  return <PolarisSwitch label={label} checked={!!value} onValue={(checked) => onChange(checked || undefined)} />;
}

function Group({ title, icon, children }: { title: string; icon: string; children: ReactNode }) {
  return (
    <div className="pvz-group">
      <s-stack direction="inline" gap="small-200" alignItems="center">
        <s-icon type={icon as never} size="small" color="subdued" />
        <s-text type="strong">{title}</s-text>
      </s-stack>
      <div className="pvz-group__grid">{children}</div>
    </div>
  );
}

/* ---------- Control sets ---------- */

type Set = (key: StyleKey, value: StyleValue | undefined, label: string) => void;
const isSet = (value: unknown) => value !== undefined && value !== "" && value !== false;
/** Section colour variables the Design tab's own Whole-section colours set (when no section setting does). */
const ROOT_OF_VAR: Record<string, StyleKey> = { "--ps-accent": "accent", "--ps-text": "text", "--ps-muted": "muted", "--ps-line": "line" };
/** Names for a moved Whole-section colour inside a part. */
const MOVED_LABEL: Partial<Record<StyleKey, string>> = { bg: "Background", bc: "Border color", color: "Text color", radius: "Corner radius" };
/** The `moved` name of a section's border switch (see the editor's BORDER_VAR). */
const BORDER_VAR = "$border";
const BORDER_FIELDS: StyleKey[] = ["bw", "bs", "bc"];

const WEIGHTS = [
  { value: "300", label: "Light" },
  { value: "400", label: "Regular" },
  { value: "500", label: "Medium" },
  { value: "600", label: "Semibold" },
  { value: "700", label: "Bold" },
  { value: "800", label: "Extra bold" },
];

type Has = (key: StyleKey) => boolean;
const ALIGN = [
  { value: "left", icon: "text-align-left", title: "Left" },
  { value: "center", icon: "text-align-center", title: "Center" },
  { value: "right", icon: "text-align-right", title: "Right" },
];

/** A group shows only when one of its fields is relevant to the part. */
function TextControls({ style, set, has, title = "Text", extra, now }: { style: PartStyle; set: Set; has: Has; title?: string; extra?: ReactNode; now?: DesignPart["now"] }) {
  if (!extra && !(["font", "weight", "size", "color", "transform", "align", "ls", "lh", "italic"] as StyleKey[]).some(has)) return null;
  return (
    <Group title={title} icon="text">
      {extra}
      {has("font") && <SelectControl label="Font" value={style.font} options={FONTS} onChange={(v) => set("font", v, "Font")} />}
      {has("weight") && <SelectControl label="Weight" value={style.weight} options={WEIGHTS} onChange={(v) => set("weight", v, "Weight")} />}
      {has("size") && <SliderControl label="Size" k="size" value={style.size} min={9} max={72} start={now?.size ?? 16} onChange={(v) => set("size", v, "Text size")} />}
      {has("color") && <ColorControl label="Color" value={style.color} onChange={(v) => set("color", v, "Text color")} />}
      {has("transform") && (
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
      )}
      {has("align") && <ChoiceControl label="Align" k="align" value={style.align} options={ALIGN} onChange={(v) => set("align", v, "Text align")} />}
      {has("ls") && <SliderControl label="Letter spacing" k="ls" value={style.ls} min={-0.05} max={0.3} step={0.01} unit="em" start={now?.ls ?? 0} onChange={(v) => set("ls", v, "Letter spacing")} />}
      {has("lh") && (!now?.lhOff || (style.lh !== undefined && style.lh !== "")) && <SliderControl label="Line height" k="lh" value={style.lh} min={0.8} max={2.4} step={0.05} unit="" start={now?.lh ?? 1.4} onChange={(v) => set("lh", v, "Line height")} />}
      {has("italic") && (
        <div className="pvz-wide">
          <SwitchControl label="Italic" value={style.italic} onChange={(v) => set("italic", v, "Italic")} />
        </div>
      )}
    </Group>
  );
}

/** Words per part kind: a list spaces its items, a card the things inside it. */
/* Plain spacing names (user, 2026-12-26: "padding names are very confusing"). */
const BOX_WORDS: Partial<Record<PartKind, { title: string; gap: string; padY: string; padX: string }>> = {
  layout: { title: "Spacing & box", gap: "Space between items", padY: "Space inside, top & bottom", padX: "Space inside, left & right" },
  button: { title: "Button", gap: "Space between icon and label", padY: "Button height (space above & below the label)", padX: "Button width (space beside the label)" },
  media: { title: "Frame", gap: "Space between items", padY: "Space inside, top & bottom", padX: "Space inside, left & right" },
};
function BoxControls({ style, set, kind, has, extra, borderExtra, bwMin = 0 }: { style: PartStyle; set: Set; kind: PartKind; has: Has; extra?: ReactNode; borderExtra?: ReactNode; bwMin?: number }) {
  if (!extra && !borderExtra && !(["bg", "radius", "padY", "padX", "gap", "bw", "bs", "bc", "shadow", "opacity"] as StyleKey[]).some(has)) return null;
  const words = BOX_WORDS[kind] ?? { title: "Box", gap: "Space between items inside", padY: "Space inside, top & bottom", padX: "Space inside, left & right" };
  const border = (
    <>
      {borderExtra}
      {has("bw") && <SliderControl label="Border width" k="bw" value={style.bw} min={bwMin} max={8} start={bwMin} onChange={(v) => set("bw", v, "Border")} />}
      {has("bs") && (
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
      )}
      {has("bc") && <ColorControl label="Border color" value={style.bc} onChange={(v) => set("bc", v, "Border color")} />}
    </>
  );
  // With the section's border switch here (bwMin 1), the border fields follow it right away.
  const switchFirst = bwMin > 0;
  return (
    <Group title={words.title} icon="layout-block">
      {extra}
      {switchFirst && border}
      {has("gap") && <SliderControl label={words.gap} k="gap" value={style.gap} min={0} max={120} start={0} onChange={(v) => set("gap", v, words.gap)} />}
      {has("bg") && <ColorControl label="Background" value={style.bg} onChange={(v) => set("bg", v, "Background")} />}
      {has("radius") && <SliderControl label="Corner radius" k="radius" value={style.radius} min={0} max={48} start={0} onChange={(v) => set("radius", v, "Corner radius")} />}
      {has("padY") && <SliderControl label={words.padY} k="padY" value={style.padY} min={0} max={80} start={0} onChange={(v) => set("padY", v, "Padding")} />}
      {has("padX") && <SliderControl label={words.padX} k="padX" value={style.padX} min={0} max={80} start={0} onChange={(v) => set("padX", v, "Padding")} />}
      {!switchFirst && border}
      {has("shadow") && (
        <ChoiceControl
          label="Shadow"
          k="shadow" value={style.shadow}
          options={SHADOWS.map((shadow) => ({ value: shadow.value, label: shadow.label }))}
          onChange={(v) => set("shadow", v, "Shadow")}
        />
      )}
      {has("opacity") && <SliderControl label="Opacity" k="opacity" value={style.opacity} min={0} max={100} unit="%" start={100} onChange={(v) => set("opacity", v, "Opacity")} />}
    </Group>
  );
}

function SizeControls({ style, set, has: partHas, media, kind }: { style: PartStyle; set: Set; has: Has; media?: DesignPart["media"]; kind: PartKind }) {
  // Width, fit and icon colour belong to icon / photo parts; on other parts the group only sizes what is inside.
  const has: Has = (key) => (kind === "media" || key === "isz" || key === "imgh" || key === "h") && partHas(key);
  if (!(["w", "h", "fit", "color", "isz", "imgh"] as StyleKey[]).some(has)) return null;
  // On a card whose photo fills it, Height is the card's height (labelled with the photo).
  const own = kind === "media" && (["w", "h", "fit", "color"] as StyleKey[]).some(has);
  const photos = has("imgh") || (kind !== "media" && has("h"));
  const title = own ? "Size & color" : has("isz") && photos ? "Icons & photos" : has("isz") ? "Icon" : "Photo";
  return (
    <Group title={title} icon="image">
      {has("isz") && (
        <SliderControl label={kind === "media" ? "Icon size" : "Icon size (inside)"} k="isz" value={style.isz} min={8} max={120} start={media?.icon ?? 20} onChange={(v) => set("isz", v, "Icon size")} />
      )}
      {has("imgh") && (
        <SliderControl label="Photo height" k="imgh" value={style.imgh} min={24} max={720} start={media?.photo ?? 200} onChange={(v) => set("imgh", v, "Photo height")} />
      )}
      {has("w") && <SliderControl label="Width" k="w" value={style.w} min={8} max={640} start={48} onChange={(v) => set("w", v, "Width")} />}
      {has("h") && (
        <SliderControl label={kind === "media" ? "Height" : "Card height"} k="h" value={style.h} min={kind === "media" ? 8 : 60} max={kind === "media" ? 640 : 900} start={media?.cover ?? 48} showStart={media?.cover !== undefined} onChange={(v) => set("h", v, "Height")} />
      )}
      {has("fit") && (
        <ChoiceControl
          label="Image fit"
          k="fit" value={style.fit}
          options={[
            { value: "cover", label: "Fill" },
            { value: "contain", label: "Fit" },
          ]}
          onChange={(v) => set("fit", v, "Image fit")}
        />
      )}
      {has("color") && <ColorControl label="Icon color" value={style.color} onChange={(v) => set("color", v, "Icon color")} />}
    </Group>
  );
}

function HoverControls({ style, set, has }: { style: PartStyle; set: Set; has: Has }) {
  if (!(["hoverBg", "hoverColor", "hoverBc", "hoverLift"] as StyleKey[]).some(has)) return null;
  return (
    <Group title="On hover" icon="cursor">
      {has("hoverBg") && <ColorControl label="Background" value={style.hoverBg} onChange={(v) => set("hoverBg", v, "Hover background")} />}
      {has("hoverColor") && <ColorControl label="Text color" value={style.hoverColor} onChange={(v) => set("hoverColor", v, "Hover text")} />}
      {has("hoverBc") && <ColorControl label="Border color" value={style.hoverBc} onChange={(v) => set("hoverBc", v, "Hover border")} />}
      {has("hoverLift") && (
        <div className="pvz-wide">
          <SwitchControl label="Lift a little" value={style.hoverLift} onChange={(v) => set("hoverLift", v, "Hover lift")} />
        </div>
      )}
    </Group>
  );
}

function ShowControls({ style, set, has }: { style: PartStyle; set: Set; has: Has }) {
  if (!(["hide", "hideMobile", "hideDesktop"] as StyleKey[]).some(has)) return null;
  return (
    <Group title="Visibility" icon="view">
      <div className="pvz-wide pvz-switches">
        {has("hide") && <SwitchControl label="Hide it" value={style.hide} onChange={(v) => set("hide", v, "Hidden")} />}
        {has("hideMobile") && <SwitchControl label="Hide on phones" value={style.hideMobile} onChange={(v) => set("hideMobile", v, "Hidden on phones")} />}
        {has("hideDesktop") && <SwitchControl label="Hide on desktop" value={style.hideDesktop} onChange={(v) => set("hideDesktop", v, "Hidden on desktop")} />}
      </div>
    </Group>
  );
}

function SectionControls({ style, set, hide }: { style: PartStyle; set: Set; hide: globalThis.Set<StyleKey> }) {
  return (
    <>
      {(["accent", "text", "muted", "line", "bg"] as StyleKey[]).some((key) => !hide.has(key)) && (
        <Group title="Colors" icon="color">
          {!hide.has("accent") && <ColorControl label="Accent (buttons, highlights)" value={style.accent} onChange={(v) => set("accent", v, "Accent color")} />}
          {!hide.has("text") && <ColorControl label="Text" value={style.text} onChange={(v) => set("text", v, "Text color")} />}
          {!hide.has("muted") && <ColorControl label="Secondary text" value={style.muted} onChange={(v) => set("muted", v, "Secondary text")} />}
          {!hide.has("line") && <ColorControl label="Lines & borders" value={style.line} onChange={(v) => set("line", v, "Line color")} />}
          {!hide.has("bg") && <ColorControl label="Background" value={style.bg} onChange={(v) => set("bg", v, "Section background")} />}
        </Group>
      )}
      <Group title="Typography" icon="text-font">
        <SelectControl label="Font" value={style.font} options={FONTS} onChange={(v) => set("font", v, "Section font")} />
        {!hide.has("align") && (
          <ChoiceControl
            label="Align"
            k="align" value={style.align}
            options={[
              { value: "left", icon: "text-align-left", title: "Left" },
              { value: "center", icon: "text-align-center", title: "Center" },
              { value: "right", icon: "text-align-right", title: "Right" },
            ]}
            onChange={(v) => set("align", v, "Section align")}
          />
        )}
      </Group>
      <Group title="Spacing & size" icon="measurement-size">
        {!hide.has("mt") && <SliderControl label="Space above" k="mt" value={style.mt} min={0} max={120} start={0} onChange={(v) => set("mt", v, "Space above")} />}
        {!hide.has("mb") && <SliderControl label="Space below" k="mb" value={style.mb} min={0} max={120} start={0} onChange={(v) => set("mb", v, "Space below")} />}
        <SliderControl label="Space inside, top & bottom" k="padY" value={style.padY} min={0} max={120} start={0} onChange={(v) => set("padY", v, "Section padding")} />
        <SliderControl label="Space inside, left & right" k="padX" value={style.padX} min={0} max={120} start={0} onChange={(v) => set("padX", v, "Section padding")} />
        {/* "Space between items" is set on the section's list part (user, 2026-12-26: this one didn't work); kept only to reset an old value. */}
        {style.itemGap !== undefined && <SliderControl label="Space between items (old, use the list part)" k="itemGap" value={style.itemGap} min={0} max={120} start={16} onChange={(v) => set("itemGap", v, "Space between items")} />}
        {!hide.has("maxw") && <SliderControl label="Max width" k="maxw" value={style.maxw} min={240} max={1600} step={10} start={1200} onChange={(v) => set("maxw", v, "Max width")} />}
        {!hide.has("place") && <ChoiceControl
          label="Position"
          k="place" value={style.place}
          options={[
            { value: "left", label: "Left" },
            { value: "center", label: "Center" },
            { value: "right", label: "Right" },
          ]}
          onChange={(v) => set("place", v, "Position")}
        />}
      </Group>
      <Group title="Border & shadow" icon="layout-block">
        {!hide.has("radius") && <SliderControl label="Corner radius" k="radius" value={style.radius} min={0} max={48} start={0} onChange={(v) => set("radius", v, "Corner radius")} />}
        {!hide.has("bw") && <SliderControl label="Border width" k="bw" value={style.bw} min={0} max={8} start={0} onChange={(v) => set("bw", v, "Border")} />}
        {!hide.has("bc") && <ColorControl label="Border color" value={style.bc} onChange={(v) => set("bc", v, "Border color")} />}
        <ChoiceControl
          label="Shadow"
          k="shadow" value={style.shadow}
          options={SHADOWS.map((shadow) => ({ value: shadow.value, label: shadow.label }))}
          onChange={(v) => set("shadow", v, "Shadow")}
        />
      </Group>
      <Group title="Visibility & motion" icon="view">
        <div className="pvz-wide pvz-switches">
          {!hide.has("hideMobile") && <SwitchControl label="Hide on phones" value={style.hideMobile} onChange={(v) => set("hideMobile", v, "Hidden on phones")} />}
          {!hide.has("hideDesktop") && <SwitchControl label="Hide on desktop" value={style.hideDesktop} onChange={(v) => set("hideDesktop", v, "Hidden on desktop")} />}
        </div>
        <SelectControl label="Entrance animation" wide value={style.anim} options={ANIMATIONS.filter((item) => item.value)} onChange={(v) => set("anim", v, "Entrance animation")} />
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
  onScope,
  noun = "section",
  ownStyleTitle = "Section style",
  varControls = {},
  borderOn,
  hideElsewhere = [],
}: {
  /** Parts the editor already shows or hides with its own switch ("Photos", "Total line"): no second "Hide it". */
  hideElsewhere?: string[];
  /** The section's border switch ("Show border"), when one sits in a part: off hides that part's border width,
   * style and colour (the switch turns the border off; a width of 0 would be a second way to do it). */
  borderOn?: boolean;
  /**
   * The Whole-section control for each variable a section setting sets ("--ps-bg" → Background).
   * When a variable styles one part only, this control shows in that part instead (the editor
   * leaves it out of `sectionFields`); Design's own colours (accent, text, muted, line) move too.
   */
  /** Whole settings that can move into a part; called with the name it has there ("Border color" for an accent that paints a border). */
  varControls?: Record<string, (label: string) => ReactNode>;
  /** What the panel styles, in plain words ("section", "bundle"). */
  noun?: string;
  /** Title of the `sectionFields` group under "Whole …". */
  ownStyleTitle?: string;
  /** The preview's device. Picking Desktop or Mobile in the panel switches it; while a device is
   * picked, switching the preview's device switches the panel too. "All devices" leaves it alone. */
  device: "desktop" | "mobile";
  onDevice: (device: "desktop" | "mobile") => void;
  /** Which screens are being styled; the editor shows only that device in its preview switch. */
  onScope?: (scope: DesignScope) => void;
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
  // A part picked in the preview scrolls into view here: its name under the sticky header (an open part is taller than the window).
  useEffect(() => {
    if (!selected) return;
    const id = window.setTimeout(() => {
      const element = openRef.current;
      if (!element) return;
      const top = element.getBoundingClientRect().top;
      const header = parseFloat(getComputedStyle(element).scrollMarginTop) || 0;
      if (top < header - 1 || top > window.innerHeight * 0.6) scrollToEl(element);
    }, 60);
    return () => window.clearTimeout(id);
  }, [selected]);

  const styleOf = (selector: string): PartStyle => (selector === ROOT ? (design.root ?? {}) : (design.parts?.[selector] ?? {}));
  const [scope, setScope] = useState<DesignScope>("all");
  // While Desktop or Mobile is picked, the panel follows the preview's device switch.
  useEffect(() => {
    setScope((current) => (current === "all" ? current : device === "mobile" ? "mobile" : "desktop"));
  }, [device]);
  // Tell the editor (its preview switch shows only the styled device); "all" again when the panel closes.
  const onScopeRef = useRef(onScope);
  onScopeRef.current = onScope;
  useEffect(() => {
    onScopeRef.current?.(scope);
  }, [scope]);
  useEffect(() => () => onScopeRef.current?.("all"), []);
  const pickScope = (next: DesignScope) => {
    setScope(next);
    if (next !== "all" && next !== device) onDevice(next);
  };
  const update = (selector: string, label: string) => (key: StyleKey, value: StyleValue | undefined, what: string) => {
    const style: PartStyle = { ...styleOf(selector) };
    const empty = value === undefined || value === "" || value === false;
    if (scope !== "all" && MOBILE_KEYS.has(key)) {
      // A device-only value: every other screen keeps the All devices value.
      const slot = scope === "mobile" ? "m" : "d";
      const over = { ...(style[slot] ?? {}) };
      if (empty) delete over[key];
      else over[key] = value;
      if (Object.keys(over).length) style[slot] = over;
      else delete style[slot];
      what = `${what} on ${scope}`;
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
  const onDesktop = all.reduce((sum, style) => sum + desktopCount(style), 0);

  /** Root colours (Design's own) that moved into a part: no longer under Whole section. */
  const movedRoot = parts.flatMap((part) => (part.moved ?? []).map((item) => (varControls[item.name] ? undefined : ROOT_OF_VAR[item.name])).filter((key): key is StyleKey => Boolean(key)));
  /** The Whole-section controls that style this part only, for one of its groups. */
  const movedControls = (part: DesignPart, keys: StyleKey[], borderOff = false) => {
    // With the border switched off its colour has nothing to paint: only the switch shows.
    const list = (part.moved ?? []).filter((item) => keys.includes(item.key) && !(borderOff && item.key === "bc" && item.name !== BORDER_VAR));
    if (!list.length) return undefined;
    return (
      <>
        {list.map((item) => {
          if (varControls[item.name]) return <div key={item.name} className="pvz-wide pvz-moved">{varControls[item.name](MOVED_LABEL[item.key] ?? "Color")}</div>;
          const rootKey = ROOT_OF_VAR[item.name];
          if (!rootKey || hideRoot.includes(rootKey)) return null;
          const label = MOVED_LABEL[item.key] ?? "Color";
          // Saved on the whole section, but named after this part (ELX says "Benefit card · Border color").
          return <ColorControl key={item.name} label={label} value={design.root?.[rootKey]} onChange={(v) => update(ROOT, part.label)(rootKey, v, label)} />;
        })}
      </>
    );
  };
  const item = (part: DesignPart) => {
    const isOpen = selected === part.selector;
    const style = styleOf(part.selector);
    const count = styleCount(style);
    const phones = phoneCount(style);
    const desktops = desktopCount(style);
    // On a device the controls show that device's values (size & spacing); the rest is shared.
    const slot = scope === "mobile" ? style.m : scope === "desktop" ? style.d : undefined;
    const shown: PartStyle = scope === "all" ? style : { ...style, ...Object.fromEntries([...MOBILE_KEYS].map((key) => [key, slot?.[key]])) };
    const set = update(part.selector, part.label);
    return (
      <div key={part.selector} className={`pvz-part${isOpen ? " is-open" : ""}`} ref={isOpen ? openRef : undefined}>
        <button
          type="button"
          className="pvz-part__head"
          aria-expanded={isOpen}
          onClick={() => onSelect(isOpen ? null : part.selector)}
          onMouseEnter={() => onHover(part.selector)}
          onMouseLeave={() => onHover(null)}
          onFocus={() => onHover(part.selector)}
          onBlur={() => onHover(null)}
        >
          <s-icon type={KIND_ICON[part.kind] as never} color="subdued" />
          <span className="pvz-part__name">
            <s-text type="strong">{part.label}</s-text>
            <s-text color="subdued">
              {[part.kind === "section" || part.label.toLowerCase() === KIND_NAME[part.kind].toLowerCase() ? "" : KIND_NAME[part.kind], part.count > 1 ? `styles all ${part.count}` : ""]
                .filter(Boolean)
                .join(" · ")}
            </s-text>
          </span>
          {count > 0 && <s-badge tone="info">{count} edited</s-badge>}
          {desktops > 0 && (
            <span className="pv-badgewrap" title={`${desktops} desktop-only changes`}>
              <s-badge icon="desktop">{desktops}</s-badge>
            </span>
          )}
          {phones > 0 && (
            <span className="pv-badgewrap" title={`${phones} mobile-only changes`}>
              <s-badge icon="mobile">{phones}</s-badge>
            </span>
          )}
          <s-icon type={isOpen ? "chevron-up" : "chevron-down"} color="subdued" />
        </button>
        {isOpen && (
          <View.Provider value={{ scope, base: style }}>
            <div className="pvz-part__body">
              {part.kind === "section" ? (
                <>
                  {sectionFields && (
                    <div className="pvz-group">
                      <s-stack direction="inline" gap="small-200" alignItems="center">
                        <s-icon type="paint-brush-flat" size="small" color="subdued" />
                        <s-text type="strong">{ownStyleTitle}</s-text>
                      </s-stack>
                      {sectionFields}
                    </div>
                  )}
                  <SectionControls style={shown} set={set} hide={new Set([...hideRoot, ...movedRoot])} />
                </>
              ) : (
                <>
                {groupsFor(part.kind).map((group) => {
                  const fields = partFields(part.selector, part.kind);
                  // The section's border switch sits in this part: it alone turns the border on and off.
                  const hasSwitch = (part.moved ?? []).some((item) => item.name === BORDER_VAR);
                  const borderOff = hasSwitch && borderOn === false;
                  // A moved "$" setting (Show border) sits beside the part's own field; only moved colours/radius replace it.
                  const movedKeys = new Set((part.moved ?? []).filter((item) => !item.extra && !item.name.startsWith("$")).map((item) => item.key));
                  // A saved value always shows, also when the field isn't one this part normally needs.
                  // Icons and photos inside any part can be sized there (measured in the preview: part.media).
                  const has: Has = (key) =>
                    (key === "isz" && part.media?.icon !== undefined) ||
                    (key === "imgh" && part.media?.photo !== undefined && part.kind !== "media") ||
                    (key === "h" && part.media?.cover !== undefined) ||
                    // Fill / Fit only where the part is or holds a photo or video (not on drawn icons).
                    (fields.has(key) && !(key === "fit" && !part.media?.fit) && !(key === "gap" && part.gapOff) && !movedKeys.has(key) && !(borderOff && BORDER_FIELDS.includes(key)) && !(key === "hide" && hideElsewhere.includes(part.selector))) || isSet(style[key]) || isSet(style.m?.[key]) || isSet(style.d?.[key]);
                  return group === "text" ? (
                    <TextControls key={group} style={shown} set={set} has={has} title={part.kind === "text" ? "Text" : "Label"} extra={movedControls(part, ["color"])} now={part.now} />
                  ) : group === "box" ? (
                    <BoxControls
                        key={group}
                        style={shown}
                        set={set}
                        kind={part.kind}
                        has={has}
                        bwMin={hasSwitch ? 1 : 0}
                        // The border switch and its colour sit with the other border fields; background and radius first.
                        extra={movedControls(part, ["bg", "radius"])}
                        borderExtra={movedControls(part, ["bc"], borderOff)}
                      />
                  ) : group === "size" ? (
                    <SizeControls key={group} style={shown} set={set} has={has} media={part.media} kind={part.kind} />
                  ) : group === "hover" ? (
                    <HoverControls key={group} style={shown} set={set} has={has} />
                  ) : (
                    <ShowControls key={group} style={shown} set={set} has={has} />
                  );
                })}
                </>
              )}
              {count > 0 && (
                <s-box>
                  <s-button variant="tertiary" icon="reset" onClick={() => resetPart(part.selector, part.label)}>
                    Reset {part.label.toLowerCase()} to its own look
                  </s-button>
                </s-box>
              )}
            </div>
          </View.Provider>
        )}
      </div>
    );
  };

  return (
    <>
      <s-section heading="Design">
        {/* Which screens (user 2026-12-24): on the left the picked scope as a title with one line under
            it, on the right a compact All | Desktop | Mobile switch; the Select tip at the bottom. */}
        <div className={`pvz-scope is-${scope}`}>
          <div className="pvz-scope__head">
            <span className="pvz-scope__icon" aria-hidden="true">
              <s-icon type={scope === "all" ? "globe" : scope} />
            </span>
            <div className="pvz-scope__text">
              <span className="pvz-scope__title">{SCOPE_TEXT[scope].title}</span>
              <span className="pvz-scope__line">{SCOPE_TEXT[scope].line}</span>
            </div>
            <div className="pvz-scope__switch">
              <Segmented
                toolbar
                label="Which screens you are styling"
                value={scope}
                onValue={(next) => pickScope(next as DesignScope)}
                options={[
                  { value: "all", icon: "globe", label: "All", title: "All devices" },
                  { value: "desktop", icon: "desktop", label: onDesktop ? `Desktop · ${onDesktop}` : "Desktop", title: "Desktop only" },
                  { value: "mobile", icon: "mobile", label: onPhone ? `Mobile · ${onPhone}` : "Mobile", title: "Mobile only" },
                ]}
              />
            </div>
          </div>
          <div className="pvz-scope__tip">
            <s-icon type="cursor" size="small" color="subdued" />
            <s-text color="subdued">
              Tip: switch the preview to <s-text type="strong">Select</s-text> and click a part to style it.
            </s-text>
            {edited > 0 && <s-badge tone="info">{edited} changes</s-badge>}
          </div>
        </div>
      </s-section>
      <s-section heading="Parts">
        <div className="pvz-parts">
          {item({ selector: ROOT, label: `Whole ${noun}`, kind: "section", count: 1 })}
          {main.length ? main.map(item) : <s-paragraph color="subdued">The parts show up once the preview has loaded.</s-paragraph>}
          {layout.length > 0 && (
            <>
              <s-box>
                <s-button variant="tertiary" icon={showLayout ? "chevron-up" : "chevron-down"} onClick={() => setShowLayout((on) => !on)}>
                  {showLayout ? "Hide" : "Show"} layout parts ({layout.length}): rows, grids, wrappers
                </s-button>
              </s-box>
              {showLayout && layout.map(item)}
            </>
          )}
        </div>
      </s-section>
    </>
  );
}
