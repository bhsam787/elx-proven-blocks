import { startTransition, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";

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

/** Polaris reads a blank option value as the option's text ("Auto"): blank options travel under this name. */
const BLANK = "__blank";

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
    const picked = String(element.value ?? "");
    const next = picked === BLANK ? "" : picked;
    if (next !== current.current) onValue(next);
  };
  const shown = !value && options.some((option) => !option.value) ? BLANK : value;
  const ref = usePolaris({ value: shown }, { input: emit, change: emit });
  return (
    <s-select ref={ref as never} label={label} value={shown} details={details || undefined} labelAccessibilityVisibility={hideLabel ? "exclusive" : undefined} icon={icon as never}>
      {options.map((option) => (
        <s-option key={option.value} value={option.value || BLANK}>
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
export function RemovableChip({ label, onRemove }: { label: string; onRemove: () => void }) {
  const ref = usePolaris({}, { remove: () => onRemove() });
  return (
    <s-clickable-chip ref={ref as never} removable accessibilityLabel={`Remove ${label}`}>
      {label}
    </s-clickable-chip>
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
  /*
   * Smooth dragging (user, 2026-12-26: "not smoothly draggable"): every step used to
   * re-render the whole editor and its preview first (~60 ms), so the knob lagged.
   * Now the knob follows the pointer at once (local value) and the editor's update
   * runs as a transition, which React interrupts for the next pointer move. The local
   * value is dropped together with the last update, so the knob never jumps back.
   */
  const [local, setLocal] = useState<number | null>(null);
  const shown = local ?? value;
  const release = () => startTransition(() => setLocal(null));
  const change = (next: number) => {
    setLocal(next);
    startTransition(() => onValue(next));
  };
  const fill = muted && local === null ? 0 : ((shown - min) / (max - min || 1)) * 100;
  const text = local === null ? (display ?? `${value}${unit}`) : display && /-?\d/.test(display) ? display.replace(/-?\d+(\.\d+)?/, String(local)) : `${local}${unit}`;
  return (
    <div className="pve-range">
      <div className="pve-range__top">
        <span className="pve-range__label">
          <s-text>{label}</s-text>
          {labelExtra}
        </span>
        <s-text color={muted && local === null ? "subdued" : "base"}>{text}</s-text>
      </div>
      <input
        className="pve-range__input"
        type="range"
        min={min}
        max={max}
        step={step}
        value={shown}
        aria-label={label}
        style={{ ["--fill" as string]: `${fill}%` }}
        onChange={(event) => change(Number(event.target.value))}
        onPointerUp={release}
        onKeyUp={release}
        onBlur={release}
      />
      {details && <s-text color="subdued">{details}</s-text>}
    </div>
  );
}
