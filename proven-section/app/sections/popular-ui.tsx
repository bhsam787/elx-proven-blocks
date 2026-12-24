import { ALL, useFieldValue } from "../components/useFieldValue";

export function SearchField({
  value,
  onValue,
}: {
  value: string;
  onValue: (value: string) => void;
}) {
  const ref = useFieldValue<HTMLElementTagNameMap["s-search-field"]>("input", value, onValue);
  return (
    <s-search-field
      ref={ref}
      label="Search sections"
      labelAccessibilityVisibility="exclusive"
      placeholder="Search sections, e.g. FAQ, video, slideshow"
      value={value}
    />
  );
}

/** The option with the value "" is "all": Polaris needs the ALL sentinel for it (see useFieldValue). */
export function SelectField({
  label,
  value,
  options,
  onValue,
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onValue: (value: string) => void;
}) {
  const ref = useFieldValue<HTMLElementTagNameMap["s-select"]>("change", value, onValue);
  return (
    <s-select ref={ref} label={label} value={value || ALL}>
      {options.map((option) => (
        <s-option key={option.value} value={option.value || ALL}>
          {option.label}
        </s-option>
      ))}
    </s-select>
  );
}
