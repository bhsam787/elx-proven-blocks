/** Phones / Tablets / Desktop on-off switches of one section. They work right away, without Save. */
import { useEffect } from "react";
import { useFetcher } from "react-router";
import type { action } from "../routes/app.api.section-devices";
import { DEVICES } from "../utils/device";
import { cleanDevices, deviceLetter, deviceNames, without } from "../utils/sectionDevices";
import { Icon } from "./Icon";

export function DeviceSwitches({ id, name, on, testing, compact }: {
  id: string;
  name: string;
  on: string;
  /** Devices in a running A/B test: locked. */
  testing: string;
  /** Icons only (lists). */
  compact?: boolean;
}) {
  const fetcher = useFetcher<typeof action>();
  const busy = fetcher.state !== "idle";
  const sent = fetcher.formData?.get("devices");
  const shown = typeof sent === "string" ? cleanDevices(sent + testing) : on;
  useEffect(() => {
    if (fetcher.state !== "idle" || !fetcher.data) return;
    if (fetcher.data.ok) shopify.toast.show(fetcher.data.message);
    else shopify.toast.show(fetcher.data.error, { isError: true });
  }, [fetcher.state, fetcher.data]);
  return (
    <div className={`pv-dsw${compact ? " is-compact" : ""}`} role="group" aria-label={`Devices ${name} is on`} aria-busy={busy}>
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
            disabled={busy || locked}
            onClick={() =>
              void fetcher.submit(
                { id, devices: active ? without(shown, letter) : shown + letter },
                { method: "post", action: "/app/api/section-devices" },
              )
            }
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
export function DeviceSwitchCard({ id, name, on, testing }: { id: string; name: string; on: string; testing: string }) {
  return (
    <s-section heading="Which devices it's on">
      <s-stack gap="base">
        <DeviceSwitches id={id} name={name} on={on} testing={testing} />
        <s-text color="subdued">
          {testing
            ? `An A/B test is running on ${deviceNames(testing)}. End it to switch ${testing.length === 1 ? "that device" : "those devices"} off.`
            : on
              ? "Changes work on your store right away. On a device that is off, shoppers don't see the section and it isn't counted."
              : "It's off everywhere: no shopper sees it, even where the block is on your theme."}
        </s-text>
      </s-stack>
    </s-section>
  );
}
