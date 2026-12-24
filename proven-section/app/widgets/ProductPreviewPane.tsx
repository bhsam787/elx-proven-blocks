import { useEffect, useRef, useState, type ReactNode } from "react";
import { DevicePreview, type Device } from "../components/DevicePreview";
import { PolarisSelect, Segmented } from "./SettingsForm";

/**
 * Product content row editor: the product page in a browser window or phone that
 * always fits the pane. The page scrolls inside the device and goes to the
 * section by itself (first load, other product, other device, off-screen change).
 */
export function ProductPreviewPane({
  html,
  title,
  noun = "product",
  products,
  productId,
  onProduct,
  language,
  note,
}: {
  html: string;
  title: string;
  noun?: "product" | "collection";
  products: { id: string; title: string }[];
  productId?: string;
  onProduct: (id: string) => void;
  /** Language select, and what the shown language means (PreviewLanguage.tsx). */
  language?: ReactNode;
  note?: ReactNode;
}) {
  const [device, setDevice] = useState<Device>("desktop");
  const pane = useRef<HTMLDivElement>(null);

  // The browser window; the phone does this itself (DevicePreview).
  useEffect(() => {
    if (device !== "desktop") return;
    const show = () => {
      const frame = pane.current?.querySelector<HTMLIFrameElement>(".pv-devices__layer.is-on iframe[data-active]");
      const scroller = frame?.closest<HTMLElement>(".pv-browser");
      const doc = frame?.contentDocument;
      const target = doc?.querySelector<HTMLElement>("[data-ps-widget]") ?? doc?.querySelector<HTMLElement>(".ps");
      const box = target?.getBoundingClientRect();
      if (!frame || !scroller || !box || box.height < 2) return;
      const outer = frame.getBoundingClientRect();
      const scale = outer.width / (frame.offsetWidth || outer.width);
      const top = outer.top - scroller.getBoundingClientRect().top + box.top * scale;
      const height = box.height * scale;
      if (top >= 48 && top + height <= scroller.clientHeight - 12) return;
      scroller.scrollTo({ top: Math.max(0, scroller.scrollTop + top - Math.max(56, (scroller.clientHeight - height) / 2)), behavior: "smooth" });
    };
    // The new page swaps in, then its photos change the height.
    const timers = [350, 900, 1600].map((ms) => window.setTimeout(show, ms));
    return () => timers.forEach(clearTimeout);
  }, [html, device]);

  return (
    <div className="pvpe__preview" ref={pane}>
      <div className="pvpe__bar">
        <Segmented
          toolbar
          label="Device"
          value={device}
          onValue={(next) => setDevice(next as Device)}
          options={[
            { value: "desktop", icon: "desktop", label: "Desktop" },
            { value: "mobile", icon: "mobile", label: "Mobile" },
          ]}
        />
        {language}
        {products.length > 1 && (
          <div className="pvpe__pick">
            <PolarisSelect
              label={`Preview ${noun}`}
              hideLabel
              value={productId ?? products[0].id}
              options={products.map((product) => ({ value: product.id, label: product.title }))}
              onValue={onProduct}
            />
          </div>
        )}
      </div>
      {note}
      {!products.length && <s-banner tone="info">No {noun} picked yet: the preview shows a sample {noun}.</s-banner>}
      <DevicePreview html={html} device={device} title={title} live />
    </div>
  );
}
