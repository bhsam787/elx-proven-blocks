import { useEffect, useRef, useState } from "react";
import { PreviewFrame } from "./PreviewFrame";

export type Device = "desktop" | "mobile";

/**
 * The big preview with a desktop browser and a phone. Both stay mounted (the
 * hidden one keeps its size and its demo cart), so switching is a cross-fade
 * and a smooth height change: the page under it never jumps.
 */
export function DevicePreview({
  html,
  device,
  title,
  live = false,
  url = "your-store.com",
}: {
  html: string;
  device: Device;
  title: string;
  live?: boolean;
  url?: string;
}) {
  const desktop = useRef<HTMLDivElement>(null);
  const mobile = useRef<HTMLDivElement>(null);
  const [heights, setHeights] = useState<Record<Device, number>>({ desktop: 0, mobile: 0 });
  // Mobile mounts on first use, then stays (no cost until someone looks).
  const [mobileOn, setMobileOn] = useState(device === "mobile");
  useEffect(() => {
    if (device === "mobile") setMobileOn(true);
    // Warm the phone up shortly after the page settles, so the first switch is instant.
    const timer = setTimeout(() => setMobileOn(true), 1500);
    return () => clearTimeout(timer);
  }, [device]);

  useEffect(() => {
    const observers = (
      [
        ["desktop", desktop.current],
        ["mobile", mobile.current],
      ] as const
    )
      .filter(([, el]) => el)
      .map(([key, el]) => {
        const observer = new ResizeObserver(() => {
          const height = el!.offsetHeight;
          setHeights((current) => (current[key] === height ? current : { ...current, [key]: height }));
        });
        observer.observe(el!);
        return observer;
      });
    return () => observers.forEach((observer) => observer.disconnect());
  }, [mobileOn]);

  const active = heights[device] || heights.desktop || undefined;
  return (
    <div className="pv-devices" style={{ height: active }} data-device={device}>
      <div ref={desktop} className={`pv-devices__layer${device === "desktop" ? " is-on" : ""}`} aria-hidden={device !== "desktop"}>
        <div className="pv-browser">
          <div className="pv-browser__bar">
            <span className="pv-browser__dots">
              <i />
              <i />
              <i />
            </span>
            <span className="pv-browser__url">{url}</span>
          </div>
          <PreviewFrame html={html} width={1180} live={live} minHeight={420} title={`${title} on desktop`} />
        </div>
      </div>
      {mobileOn && (
        <div ref={mobile} className={`pv-devices__layer${device === "mobile" ? " is-on" : ""}`} aria-hidden={device !== "mobile"}>
          <div className="pv-phone">
            <div className="pv-phone__screen">
              <PreviewFrame html={html} width={366} fit={false} live={live} minHeight={560} title={`${title} on mobile`} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
