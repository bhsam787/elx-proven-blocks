import { useEffect, useRef, useState } from "react";
import { PreviewFrame } from "./PreviewFrame";
import phoneCss from "./device-phone.css?inline";

export type Device = "desktop" | "mobile";

/** The section's box in a preview page: the first of its parts that shows (a popup draws itself in a layer of its own). */
export function sectionBox(doc: Document | null | undefined): DOMRect | null {
  for (const selector of ["[data-ps-widget]", ".ps-portal", ".elx-bd", ".ps"]) {
    for (const element of doc?.querySelectorAll(selector) ?? []) {
      // A popup's layer covers the whole page: its open panel is the section.
      const modal = element.querySelector<HTMLElement>("[aria-modal]");
      const panel = modal && modal.offsetWidth > 2 && modal.ownerDocument.defaultView?.getComputedStyle(modal).visibility !== "hidden" ? modal : null;
      const box = (panel ?? element).getBoundingClientRect();
      if (box.width >= 2 && box.height >= 2) return box;
    }
  }
  return null;
}

/** On the phone ELX stands beside the whole phone, level with the part of the section that shows; on desktop beside the section. */
export function clipToPhone<T extends { top: number; bottom: number; left: number; right: number }>(
  rect: T,
  frame: HTMLElement,
  wrap: { top: number; left: number },
): T {
  const screen = frame.closest(".pv-phone__screen")?.getBoundingClientRect();
  const phone = frame.closest(".pv-phone")?.getBoundingClientRect();
  if (!screen || !phone) return rect;
  const clamp = (y: number) => Math.min(Math.max(y, screen.top - wrap.top), screen.bottom - wrap.top);
  return { ...rect, top: clamp(rect.top), bottom: clamp(rect.bottom), left: phone.left - wrap.left, right: phone.right - wrap.left };
}

/** The phone drawn at its real size (390 × 844 screen + bezel), then scaled to fit the window. */
const PHONE = { width: 408, height: 862 };
const phoneScale = (windowHeight: number, room: number) =>
  Math.min(
    Math.min(720, Math.max(520, windowHeight - 250)) / PHONE.height,
    room / PHONE.width,
  );

/**
 * The big preview with a desktop browser and a phone. Both stay mounted (the
 * hidden one keeps its size and its demo cart), so switching is a cross-fade
 * and a smooth height change: the page under it never jumps. The phone has a
 * real phone's height: the page scrolls inside it and goes to the section by itself.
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
  const [heights, setHeights] = useState<Record<Device, number>>({
    desktop: 0,
    mobile: 0,
  });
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
          setHeights((current) =>
            current[key] === height ? current : { ...current, [key]: height },
          );
        });
        observer.observe(el!);
        return observer;
      });
    return () => observers.forEach((observer) => observer.disconnect());
  }, [mobileOn]);

  const [scale, setScale] = useState(0.78);
  useEffect(() => {
    const fit = () =>
      setScale(
        phoneScale(
          window.innerHeight,
          mobile.current?.clientWidth || PHONE.width,
        ),
      );
    fit();
    const observer = new ResizeObserver(fit);
    if (mobile.current) observer.observe(mobile.current);
    window.addEventListener("resize", fit);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", fit);
    };
  }, [mobileOn]);

  // The page inside the phone goes to the section, and stays on it while photos load
  // and push it down, until the merchant scrolls.
  useEffect(() => {
    const scroller =
      mobile.current?.querySelector<HTMLElement>(".pv-phone__screen");
    if (device !== "mobile" || !scroller) return;
    let last: number | null = null;
    const show = () => {
      if (last !== null && Math.abs(scroller.scrollTop - last) > 2) return;
      const frame = scroller.querySelector<HTMLIFrameElement>(
        "iframe[data-active]",
      );
      const doc = frame?.contentDocument;
      const box = sectionBox(doc);
      if (!frame || !box || box.height < 2) return;
      // In the phone's own pixels (it is drawn scaled).
      const drawn =
        scroller.getBoundingClientRect().width / scroller.offsetWidth || 1;
      const top =
        (frame.getBoundingClientRect().top -
          scroller.getBoundingClientRect().top) /
          drawn +
        box.top;
      const room = scroller.clientHeight;
      const visible = top >= 0 && top + box.height <= room - 8;
      const filling =
        box.height > room && top <= 40 && top + box.height >= room;
      if (!visible && !filling)
        scroller.scrollTop += top - Math.max(24, (room - box.height) / 2);
      last = scroller.scrollTop;
    };
    const timers = [60, 350, 850, 1500, 2500, 4000, 6000].map((ms) =>
      window.setTimeout(show, ms),
    );
    return () => timers.forEach(clearTimeout);
  }, [html, device, mobileOn]);

  // The status bar takes the page's own background, so it reads as one screen.
  const [screen, setScreen] = useState("");
  const matchScreen = (doc: Document) => {
    const color =
      doc.defaultView?.getComputedStyle(doc.body).backgroundColor ?? "";
    setScreen(/^rgb\(/.test(color) ? color : "");
  };
  const [red, green, blue] = (screen.match(/\d+/g) ?? [255, 255, 255]).map(
    Number,
  );
  const dark = red * 0.299 + green * 0.587 + blue * 0.114 < 128;

  const active = heights[device] || heights.desktop || undefined;
  return (
    <div className="pv-devices" style={{ height: active }} data-device={device}>
      <div
        ref={desktop}
        className={`pv-devices__layer${device === "desktop" ? " is-on" : ""}`}
        aria-hidden={device !== "desktop"}
      >
        <div className="pv-browser">
          <div className="pv-browser__bar">
            <span className="pv-browser__dots">
              <i />
              <i />
              <i />
            </span>
            <span className="pv-browser__url">{url}</span>
          </div>
          <PreviewFrame
            html={html}
            width={1180}
            live={live}
            minHeight={420}
            title={`${title} on desktop`}
          />
        </div>
      </div>
      {mobileOn && (
        <div
          ref={mobile}
          className={`pv-devices__layer${device === "mobile" ? " is-on" : ""}`}
          aria-hidden={device !== "mobile"}
        >
          {/* Printed with the markup: styles injected into <head> are lost when React re-renders the document. */}
          <style dangerouslySetInnerHTML={{ __html: phoneCss }} />
          <div
            className="pv-phonebox"
            style={{ width: PHONE.width * scale, height: PHONE.height * scale }}
          >
            <div
              className="pv-phone pv-phone--real"
              style={{ transform: `scale(${scale})` }}
            >
              <div
                className="pv-phone__glass"
                style={screen ? { background: screen } : undefined}
              >
                <div
                  className={`pv-phone__status${dark ? " is-dark" : ""}`}
                  aria-hidden="true"
                >
                  <span>9:41</span>
                  <i className="pv-phone__island" />
                  <PhoneIcons />
                </div>
                <div className="pv-phone__screen">
                  <PreviewFrame
                    html={html}
                    width={390}
                    live={live}
                    minHeight={560}
                    title={`${title} on mobile`}
                    onDocument={matchScreen}
                  />
                </div>
                <i
                  className={`pv-phone__home${dark ? " is-dark" : ""}`}
                  aria-hidden="true"
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/** Signal, Wi-Fi and battery in the phone's status bar. */
function PhoneIcons() {
  return (
    <svg
      className="pv-phone__icons"
      width="66"
      height="13"
      viewBox="0 0 66 13"
      fill="currentColor"
    >
      <rect x="0" y="8" width="3" height="4.5" rx="0.9" />
      <rect x="4.7" y="5.7" width="3" height="6.8" rx="0.9" />
      <rect x="9.4" y="3.2" width="3" height="9.3" rx="0.9" />
      <rect x="14.1" y="0.6" width="3" height="11.9" rx="0.9" />
      <g
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
      >
        <path d="M23.3 4.6a9.2 9.2 0 0 1 12.4 0" />
        <path d="M26 7.7a5.2 5.2 0 0 1 7 0" />
      </g>
      <circle cx="29.5" cy="10.8" r="1.5" />
      <rect
        x="41.5"
        y="1"
        width="21"
        height="11"
        rx="3.4"
        fill="none"
        stroke="currentColor"
        opacity="0.4"
      />
      <rect x="43.2" y="2.7" width="17.6" height="7.6" rx="2" />
      <path d="M64 4.8c.9.3 1.4 1 1.4 1.7S64.9 7.9 64 8.2z" opacity="0.45" />
    </svg>
  );
}
