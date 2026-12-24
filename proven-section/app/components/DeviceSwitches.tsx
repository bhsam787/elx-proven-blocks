/**
 * Phones / Tablets / Desktop on-off switches of one section. Controlled: the editor keeps them with the other unsaved
 * changes and applies them on Save (user, 2026-12-25: they used to apply on the store with the click).
 */
import { DEVICES } from "../utils/device";
import { cleanDevices, deviceLetter, deviceNames, without } from "../utils/sectionDevices";
import { Icon } from "./Icon";

export function DeviceSwitches({ name, on, testing, onChange, compact }: {
  name: string;
  on: string;
  /** Devices in a running A/B test: locked. */
  testing: string;
  onChange: (on: string) => void;
  /** Icons only (lists). */
  compact?: boolean;
}) {
  const shown = cleanDevices(on + testing);
  return (
    <div className={`pv-dsw${compact ? " is-compact" : ""}`} role="group" aria-label={`Devices ${name} is on`}>
      {DEVICES.map((device) => {
        const letter = deviceLetter(device.id);
        const active = shown.includes(letter);
        const locked = testing.includes(letter);
        const state = locked ? "In test" : active ? "On" : "Off";
        return (
          <button
            key={device.id}
            type="button"
            role="switch"
            aria-checked={active}
            aria-label={`${device.label}: ${state}`}
            title={`${device.label}: ${state}`}
            className={`pv-dsw__item${active ? " is-on" : ""}${locked ? " is-locked" : ""}`}
            disabled={locked}
            onClick={() => onChange(cleanDevices(active ? without(shown, letter) : shown + letter))}
          >
            <Icon name={device.icon} size={compact ? 15 : 18} />
            {!compact && (
              <>
                <span>
                  <b>{device.label}</b>
                  <small>{state}</small>
                </span>
                <i aria-hidden="true" />
              </>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** The switches with their explanation (the editor's Placement tab). */
export function DeviceSwitchCard({ name, on, savedOn, testing, onChange }: {
  name: string;
  on: string;
  /** What the store uses now (the last save). */
  savedOn: string;
  testing: string;
  onChange: (on: string) => void;
}) {
  const changed = cleanDevices(on) !== cleanDevices(savedOn);
  return (
    <s-section heading="Which devices it's on">
      <s-stack gap="base">
        <DeviceSwitches name={name} on={on} testing={testing} onChange={onChange} />
        <s-text color="subdued">
          {testing
            ? `An A/B test is running on ${deviceNames(testing)}. End it to switch ${testing.length === 1 ? "that device" : "those devices"} off.`
            : changed
              ? "Not saved yet: click Save to apply this on your store."
              : on
                ? "Click Save after a change to apply it on your store. On a device that is off, shoppers don't see the section and it isn't counted."
                : "It's off everywhere: no shopper sees it, even where the block is on your theme."}
        </s-text>
      </s-stack>
    </s-section>
  );
}
