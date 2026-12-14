import { useEffect, useRef, useState, type ReactNode } from "react";
import { ThumbFrame } from "./ThumbFrame";
import { Segmented } from "../widgets/SettingsForm";

const DEVICES = [
  { id: "desktop", label: "Desktop", icon: "desktop", width: 1200 },
  { id: "tablet", label: "Tablet", icon: "tablet", width: 768 },
  { id: "phone", label: "Phone", icon: "mobile", width: 390 },
] as const;

export type Device = (typeof DEVICES)[number]["id"];

/**
 * A big live preview of one section in a dialog: try it on desktop, tablet or
 * phone without leaving the library. `aside` is shown under the title.
 */
export function FullPreview({
  html,
  title,
  aside,
  footer,
  onClose,
  initialDevice = "desktop",
}: {
  html: string;
  title: string;
  aside?: ReactNode;
  footer?: ReactNode;
  onClose: () => void;
  initialDevice?: Device;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [device, setDevice] = useState<Device>(initialDevice);
  const [box, setBox] = useState({ width: 900, height: 560 });

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    element.showModal();
    // The dialog is 100vw - 48 (max 1320) by 100vh - 48; head, foot and padding take the rest.
    const fit = () =>
      setBox({
        width: Math.min(window.innerWidth - 48, 1320) - 48,
        height: Math.max(240, window.innerHeight - 48 - 64 - 58 - 48),
      });
    fit();
    // A click on the backdrop (the dialog itself, not its content) closes it.
    const backdrop = (event: MouseEvent) => event.target === element && element.close();
    element.addEventListener("click", backdrop);
    window.addEventListener("resize", fit);
    return () => {
      element.removeEventListener("click", backdrop);
      window.removeEventListener("resize", fit);
    };
  }, []);

  const current = DEVICES.find((item) => item.id === device)!;
  const frameWidth = Math.min(box.width, current.width);

  return (
    <dialog
      ref={dialog}
      className="pv-fullpreview"
      aria-label={`${title} preview`}
      onClose={onClose}
    >
      <div className="pv-fullpreview__head">
        <div className="pv-fullpreview__title">
          <strong>{title}</strong>
          {aside}
        </div>
        <Segmented
          label="Device"
          value={device}
          options={DEVICES.map((item) => ({ value: item.id, label: item.label, icon: item.icon }))}
          onValue={(value) => setDevice(value as Device)}
        />
        <s-button icon="x" variant="tertiary" accessibilityLabel="Close preview" onClick={() => dialog.current?.close()} />
      </div>
      <div className="pv-fullpreview__stage">
        <div className="pv-fullpreview__device" style={{ width: frameWidth }}>
          <ThumbFrame html={html} title={`${title} preview`} width={current.width} height={box.height} hug={false} lazy={false} />
        </div>
      </div>
      {footer && <div className="pv-fullpreview__foot">{footer}</div>}
    </dialog>
  );
}
