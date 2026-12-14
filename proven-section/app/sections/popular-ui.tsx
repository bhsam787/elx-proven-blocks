import { Fragment, useEffect, useRef } from "react";
import { LevelChip } from "./ui";
import { LEVEL_NOTE, type Research } from "./research";

/**
 * Polaris fields fire native `input` / `change` events, which React 18 doesn't map
 * for custom elements, so listen on the element and keep its `value` property in sync.
 */
function useFieldValue<T extends HTMLElement & { value: string }>(
  event: "input" | "change",
  value: string,
  onValue: (value: string) => void,
) {
  const ref = useRef<T>(null);
  const latest = useRef(onValue);
  latest.current = onValue;
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const handle = () => latest.current(node.value ?? "");
    node.addEventListener(event, handle);
    return () => node.removeEventListener(event, handle);
  }, [event]);
  useEffect(() => {
    if (ref.current && ref.current.value !== value) ref.current.value = value;
  }, [value]);
  return ref;
}

export function SearchField({
  value,
  onValue,
}: {
  value: string;
  onValue: (value: string) => void;
}) {
  const ref = useFieldValue<HTMLElementTagNameMap["s-search-field"]>(
    "input",
    value,
    onValue,
  );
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
  const ref = useFieldValue<HTMLElementTagNameMap["s-select"]>(
    "change",
    value,
    onValue,
  );
  return (
    <s-select ref={ref} label={label} value={value}>
      {options.map((option) => (
        <s-option key={option.value} value={option.value}>
          {option.label}
        </s-option>
      ))}
    </s-select>
  );
}

/** Side card on the section page: the evidence, each finding with its source. */
export function ResearchPanel({ research }: { research: Research }) {
  return (
    <s-section heading="What the research says">
      <s-stack gap="base">
        <s-stack gap="small-200">
          <s-stack direction="inline">
            <LevelChip level={research.level} />
          </s-stack>
          <s-text color="subdued">{LEVEL_NOTE[research.level]}</s-text>
        </s-stack>
        {research.ownTests && (
          <s-box padding="small" background="subdued" borderRadius="base">
            <s-stack direction="inline" gap="small-200" alignItems="center">
              <s-icon type="reward" color="subdued" size="small" />
              <s-text>{research.ownTests}</s-text>
            </s-stack>
          </s-box>
        )}
        {research.findings.length > 0 && (
          <s-stack gap="small">
            {research.findings.map((finding, index) => (
              <Fragment key={finding.url + finding.text}>
                {index > 0 && <s-divider />}
                <s-stack gap="small-300">
                  {finding.stat && <s-heading>{finding.stat}</s-heading>}
                  <s-text>{finding.text}</s-text>
                  <s-link href={finding.url} target="_blank">
                    {finding.source}, {finding.year} · {finding.kind}
                  </s-link>
                </s-stack>
              </Fragment>
            ))}
          </s-stack>
        )}
        {research.caution && (
          <s-banner tone="warning" heading="Keep in mind">
            {research.caution}
          </s-banner>
        )}
        <s-text color="subdued">
          Public research, kept separate from our own A/B test results.
        </s-text>
      </s-stack>
    </s-section>
  );
}
