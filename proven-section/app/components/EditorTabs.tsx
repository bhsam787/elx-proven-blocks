import { useRef, type ReactNode } from "react";

export type EditorTab = {
  value: string;
  label: string;
  /** Polaris icon name. */
  icon: string;
  /** One line under the tabs: what this tab changes (and what the preview does). */
  hint: string;
};

/**
 * The tab row of every editor (section, bundle, cart drawer): underlined tabs like the Shopify admin,
 * with one grey line under them that says what the open tab changes (user, 2026-12-24: the old chips
 * didn't read as tabs). The editor's tools (undo/redo, Custom CSS, canvas…) sit in its header, not here.
 */
export function EditorTabs({
  label,
  value,
  tabs,
  onValue,
  plain = false,
  end,
}: {
  /** Text-only tabs without the hint line (section editor, design A: the hint is the tab's tooltip). */
  plain?: boolean;
  /** Right end of the tab row: the open tab's video (`WatchTab`). */
  end?: ReactNode;
  label: string;
  value: string;
  tabs: EditorTab[];
  onValue: (value: string) => void;
}) {
  const list = useRef<HTMLDivElement>(null);
  const current = tabs.find((tab) => tab.value === value) ?? tabs[0];
  // Arrow keys move between tabs (WAI-ARIA tabs pattern), Home/End jump to the ends.
  const onKey = (event: React.KeyboardEvent) => {
    const at = tabs.findIndex((tab) => tab.value === value);
    const to =
      event.key === "ArrowRight" ? (at + 1) % tabs.length
      : event.key === "ArrowLeft" ? (at - 1 + tabs.length) % tabs.length
      : event.key === "Home" ? 0
      : event.key === "End" ? tabs.length - 1
      : -1;
    if (to < 0) return;
    event.preventDefault();
    onValue(tabs[to].value);
    requestAnimationFrame(() => list.current?.querySelectorAll<HTMLButtonElement>("[role=tab]")[to]?.focus());
  };
  return (
    <div className={`pve-tabs${plain ? " is-plain" : ""}`}>
      <div className="pve-tabs__grid">
        <div className="pve-tabs__list" role="tablist" aria-label={label} ref={list}>
          {tabs.map((tab) => {
            const on = tab.value === current.value;
            return (
              <button
                key={tab.value}
                type="button"
                role="tab"
                id={`pve-tab-${tab.value}`}
                aria-selected={on}
                tabIndex={on ? 0 : -1}
                className={`pve-tabs__tab${on ? " is-on" : ""}`}
                title={tab.hint}
                onClick={() => onValue(tab.value)}
                onKeyDown={onKey}
              >
                {!plain && <s-icon type={tab.icon as never} />}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
        {end}
        {!plain && <p className="pve-tabs__hint" aria-live="polite">
          <b>{current.label}:</b> {current.hint}
        </p>}
      </div>
    </div>
  );
}
