/**
 * Chopi-style field API over ELX's React-18-safe Polaris wrappers
 * (`app/widgets/SettingsForm.tsx`): every control is a native Polaris web
 * component.
 */
import { useEffect, useRef, type ReactNode } from "react";
import { PolarisField, PolarisSelect, PolarisSwitch } from "../../widgets/SettingsForm";

export function TextField({
  label,
  value,
  onChange,
  multiline,
  rows,
  details,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  multiline?: boolean;
  rows?: number;
  details?: string;
  placeholder?: string;
}) {
  return (
    <PolarisField
      kind={multiline ? "textarea" : "text"}
      label={label}
      value={value}
      rows={rows}
      details={details}
      placeholder={placeholder}
      onValue={onChange}
    />
  );
}

export function NumberField({
  label,
  value,
  onChange,
  min,
  max,
  step,
  details,
}: {
  label: string;
  value: number | undefined;
  onChange: (value: number | undefined) => void;
  min?: number;
  max?: number;
  step?: number;
  /** Unit shown in the label, e.g. "px". */
  suffix?: string;
  details?: string;
}) {
  return (
    <PolarisField
      kind="number"
      label={label}
      value={value === undefined ? "" : String(value)}
      min={min}
      max={max}
      step={step}
      details={details}
      onValue={(raw) => {
        const parsed = raw === "" ? undefined : Number(raw);
        if (parsed === undefined || Number.isFinite(parsed))
          onChange(parsed === undefined ? undefined : Math.min(max ?? Infinity, Math.max(min ?? -Infinity, parsed)));
      }}
    />
  );
}

export function ColorField({ label, value, onChange }: { label: string; value: string | undefined; onChange: (value: string) => void }) {
  return <PolarisField kind="color" label={label} value={value ?? ""} placeholder="Default" onValue={onChange} />;
}

export function SelectField<T extends string>({
  label,
  value,
  options,
  onChange,
  details,
  hideLabel,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  details?: string;
  hideLabel?: boolean;
}) {
  return (
    <PolarisSelect
      label={label}
      value={value}
      options={options}
      details={details}
      hideLabel={hideLabel}
      onValue={(next) => onChange(next as T)}
    />
  );
}

export function SwitchField({ label, checked, onChange, details }: { label: string; checked: boolean; onChange: (checked: boolean) => void; details?: string }) {
  return <PolarisSwitch label={label} checked={checked} details={details} onValue={onChange} />;
}

/** Two fields side by side. */
export function FieldRow({ children }: { children: ReactNode }) {
  return (
    <s-grid gridTemplateColumns="1fr 1fr" gap="small-300">
      {children}
    </s-grid>
  );
}

/** A Polaris search field with key handling (Enter adds the first match). */
export function SearchField({
  label,
  value,
  onChange,
  placeholder,
  onKeyDown,
  focusOnMount,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  onKeyDown?: (event: KeyboardEvent) => void;
  focusOnMount?: boolean;
}) {
  const ref = useRef<HTMLElement & { value: string }>(null);
  const handlers = useRef({ onChange, onKeyDown });
  handlers.current = { onChange, onKeyDown };
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const onInput = () => handlers.current.onChange(element.value ?? "");
    const onKey = (event: Event) => handlers.current.onKeyDown?.(event as KeyboardEvent);
    element.addEventListener("input", onInput);
    element.addEventListener("keydown", onKey);
    if (focusOnMount) void customElements.whenDefined("s-search-field").then(() => element.focus());
    return () => {
      element.removeEventListener("input", onInput);
      element.removeEventListener("keydown", onKey);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    const element = ref.current;
    if (element && element.value !== value && !element.matches(":focus-within")) element.value = value;
  }, [value]);
  return <s-search-field ref={ref as never} label={label} labelAccessibilityVisibility="exclusive" placeholder={placeholder} />;
}
