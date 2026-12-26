import { useEffect, useRef, useState, type ReactNode } from "react";
import { DevicePreview, type Device } from "../components/DevicePreview";
import { Segmented } from "./polaris";
import { pickProducts } from "../bundles/lib";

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
  complete = false,
  productId,
  onProduct,
  language,
  note,
}: {
  html: string;
  title: string;
  noun?: "product" | "collection";
  products: { id: string; title: string }[];
  /** `products` lists every match (not just the first few): a pick outside it is known not to get the content. */
  complete?: boolean;
  productId?: string;
  onProduct: (id: string) => void;
  /** Language select, and what the shown language means (PreviewLanguage.tsx). */
  language?: ReactNode;
  note?: ReactNode;
}) {
  const [device, setDevice] = useState<Device>("desktop");
  /** Titles of products picked from Shopify's picker that aren't in `products`. */
  const [extra, setExtra] = useState<Record<string, string>>({});
  const shownId = productId ?? products[0]?.id;
  const shownTitle = products.find((product) => product.id === shownId)?.title ?? (shownId ? extra[shownId] : undefined);
  const outside = complete && Boolean(shownId) && !products.some((product) => product.id === shownId);
  /** Shopify's own picker: search the whole store, one at a time. */
  const pick = async () => {
    if (noun === "product") {
      const picked = await pickProducts(shownId ? [shownId] : [], false);
      if (!picked?.[0]) return;
      setExtra((have) => ({ ...have, [picked[0].id]: picked[0].title }));
      return onProduct(picked[0].id);
    }
    const picked = (await shopify.resourcePicker({
      type: "collection",
      multiple: false,
      action: "select",
      selectionIds: shownId ? [{ id: `gid://shopify/Collection/${shownId}` }] : [],
    })) as unknown as { id: string; title: string }[] | undefined;
    if (!picked?.[0]) return;
    const id = String(picked[0].id).split("/").pop()!;
    setExtra((have) => ({ ...have, [id]: picked[0].title }));
    onProduct(id);
  };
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
        {products.length > 0 && (
          <div className="pvpe__pick">
            <s-button icon={noun === "product" ? "product" : "collection"} onClick={() => void pick()} accessibilityLabel={`Preview another ${noun}`}>
              <span className="pvpe__pickname" title={shownTitle}>{shownTitle ?? `Pick a ${noun}`}</span>
            </s-button>
          </div>
        )}
      </div>
      {note}
      {outside && (
        <s-banner tone="warning">
          This {noun} doesn&apos;t match this row, so on your store it keeps the section&apos;s own content. The preview shows how this row would look on it.
        </s-banner>
      )}
      {!products.length && <s-banner tone="info">No {noun} picked yet: the preview shows a sample {noun}.</s-banner>}
      <DevicePreview html={html} device={device} title={title} live />
    </div>
  );
}
