import type { IconName, ProductRef, TextStyle } from "../../../packages/cart-core/src/types";
import type { CanvasAction, CanvasElement } from "../../../packages/cart-core/src/canvas";
import { ColorField, FieldRow, NumberField, SelectField, SwitchField, TextField } from "./fields";

export const ICONS: IconName[] = [
  "truck", "gift", "percent", "star", "heart", "shield", "lock", "return", "clock", "leaf", "check", "bolt", "box", "tag", "card",
  "chat", "info", "sparkle", "fire", "bag", "cart", "plus", "minus", "close", "arrow-right", "chevron-down", "globe", "medal",
];
const ICON_OPTIONS = ICONS.map((icon) => ({ value: icon, label: icon.replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase()) }));

const TOKENS_HELP = "Live values: {count} {subtotal} {total} {savings} {remaining} {goal}";

const ACTIONS: { value: CanvasAction; label: string }[] = [
  { value: "none", label: "Nothing" },
  { value: "link", label: "Open a link" },
  { value: "close", label: "Close the drawer" },
  { value: "checkout", label: "Go to checkout" },
  { value: "cart", label: "View the cart page" },
];

const WEIGHTS = [
  { value: "", label: "Default" },
  { value: "400", label: "Regular" },
  { value: "500", label: "Medium" },
  { value: "600", label: "Semibold" },
  { value: "700", label: "Bold" },
  { value: "800", label: "Extra bold" },
];
const FONTS = [
  { value: "", label: "Drawer font" },
  { value: "theme", label: "Theme font" },
  { value: "sans", label: "Sans" },
  { value: "serif", label: "Serif" },
  { value: "rounded", label: "Rounded" },
  { value: "mono", label: "Mono" },
];
const ALIGNS = [
  { value: "", label: "Default" },
  { value: "left", label: "Left" },
  { value: "center", label: "Center" },
  { value: "right", label: "Right" },
];

type Patch = Partial<CanvasElement>;

/** Size, weight, color, font, alignment, spacing and case of a text. */
export function TextStyleFields({ value, onChange, label = "Text" }: { value: TextStyle | undefined; onChange: (style: TextStyle | undefined) => void; label?: string }) {
  const style = value ?? {};
  const set = (patch: Partial<TextStyle>) => {
    const next = { ...style, ...patch } as Record<string, unknown>;
    Object.keys(next).forEach((key) => (next[key] === undefined || next[key] === "") && delete next[key]);
    onChange(Object.keys(next).length ? (next as TextStyle) : undefined);
  };
  return (
    <s-stack gap="small-300">
      <FieldRow>
        <NumberField label={`${label} size (px)`} value={style.size} min={6} max={120} onChange={(size) => set({ size })} />
        <SelectField
          label="Weight"
          value={style.weight ? String(style.weight) : ""}
          options={WEIGHTS}
          onChange={(weight) => set({ weight: weight ? (Number(weight) as TextStyle["weight"]) : undefined })}
        />
      </FieldRow>
      <FieldRow>
        <ColorField label={`${label} color`} value={style.color} onChange={(color) => set({ color: color || undefined })} />
        <SelectField label="Font" value={style.font ?? ""} options={FONTS} onChange={(font) => set({ font: (font || undefined) as TextStyle["font"] })} />
      </FieldRow>
      <FieldRow>
        <SelectField label="Align" value={style.align ?? ""} options={ALIGNS} onChange={(align) => set({ align: (align || undefined) as TextStyle["align"] })} />
        <NumberField label="Line height" value={style.lineHeight} min={0.6} max={4} step={0.05} onChange={(lineHeight) => set({ lineHeight })} />
      </FieldRow>
      <FieldRow>
        <NumberField label="Letter spacing (px)" value={style.letterSpacing} min={-5} max={20} step={0.1} onChange={(letterSpacing) => set({ letterSpacing })} />
        <span />
      </FieldRow>
      <s-stack direction="inline" gap="base">
        <SwitchField label="Uppercase" checked={style.transform === "uppercase"} onChange={(on) => set({ transform: on ? "uppercase" : undefined })} />
        <SwitchField label="Italic" checked={Boolean(style.italic)} onChange={(italic) => set({ italic: italic || undefined })} />
      </s-stack>
    </s-stack>
  );
}

function ActionFields({ element, onPatch }: { element: CanvasElement; onPatch: (patch: Patch, key?: string) => void }) {
  const action = element.action ?? (element.type === "button" ? "link" : "none");
  return (
    <s-stack gap="small-300">
      <SelectField label="When tapped" value={action} options={ACTIONS} onChange={(next) => onPatch({ action: next })} />
      {action === "link" && (
        <>
          <TextField label="Link" value={element.link ?? ""} placeholder="/collections/all" onChange={(link) => onPatch({ link: link || undefined }, `${element.id}:link`)} />
          <SwitchField label="Open in a new tab" checked={Boolean(element.newTab)} onChange={(newTab) => onPatch({ newTab: newTab || undefined })} />
        </>
      )}
    </s-stack>
  );
}

async function pickProduct(current?: ProductRef): Promise<ProductRef | null> {
  const picked = (await shopify.resourcePicker({
    type: "product",
    multiple: false,
    selectionIds: current ? [{ id: current.id }] : [],
  })) as unknown as
    | {
        id: string;
        handle: string;
        title: string;
        images?: { originalSrc?: string; url?: string }[];
        variants?: { id?: string; price?: string | number }[];
      }[]
    | undefined;
  const product = picked?.[0];
  if (!product) return null;
  const variant = product.variants?.[0];
  return {
    id: product.id,
    handle: product.handle,
    title: product.title,
    image: product.images?.[0]?.originalSrc ?? product.images?.[0]?.url,
    variantId: variant?.id,
    price: variant?.price !== undefined ? Math.round(Number(variant.price) * 100) : undefined,
  };
}

/** What the layer says or shows. */
export function ContentFields({ element, onPatch }: { element: CanvasElement; onPatch: (patch: Patch, key?: string) => void }) {
  const key = (field: string) => `${element.id}:${field}`;
  switch (element.type) {
    case "text":
      return (
        <s-stack gap="small-300">
          <TextField label={element.heading ? "Heading" : "Text"} multiline rows={3} value={element.text} details={TOKENS_HELP} onChange={(text) => onPatch({ text }, key("text"))} />
          <SwitchField label="Heading" checked={Boolean(element.heading)} onChange={(heading) => onPatch({ heading: heading || undefined })} />
          <ActionFields element={element} onPatch={onPatch} />
        </s-stack>
      );
    case "badge":
      return <TextField label="Text" value={element.text} details={TOKENS_HELP} onChange={(text) => onPatch({ text }, key("text"))} />;
    case "button":
      return (
        <s-stack gap="small-300">
          <TextField label="Label" value={element.label} details="{total} shows the cart total" onChange={(label) => onPatch({ label }, key("label"))} />
          <ActionFields element={element} onPatch={onPatch} />
        </s-stack>
      );
    case "image":
      return (
        <s-stack gap="small-300">
          <TextField
            label="Image URL"
            value={element.image?.url ?? ""}
            placeholder="https://cdn.shopify.com/…"
            details="Upload in Content → Files, then paste the link here."
            onChange={(url) => onPatch({ image: url ? { ...element.image, url } : undefined }, key("url"))}
          />
          <TextField label="Alt text" value={element.image?.alt ?? ""} onChange={(alt) => onPatch({ image: { url: element.image?.url ?? "", ...element.image, alt } }, key("alt"))} />
          <ActionFields element={element} onPatch={onPatch} />
        </s-stack>
      );
    case "icon":
      return <SelectField label="Icon" value={element.icon} options={ICON_OPTIONS} onChange={(icon) => onPatch({ icon })} />;
    case "progress":
      return (
        <s-stack gap="small-300">
          <SelectField
            label="Goal"
            value={element.source}
            options={[
              { value: "rewards", label: "Next goal of the Rewards block" },
              { value: "amount", label: "Its own amount" },
            ]}
            onChange={(source) => onPatch({ source })}
          />
          <NumberField
            label={element.source === "rewards" ? "Amount without a Rewards block" : "Goal amount"}
            value={element.amount !== undefined ? element.amount / 100 : undefined}
            min={0}
            step={0.01}
            details="In your store currency. Other currencies are converted on the store."
            onChange={(amount) => onPatch({ amount: amount === undefined ? undefined : Math.round(amount * 100) }, key("amount"))}
          />
          <TextField label="Text above the bar" value={element.label ?? ""} details="{remaining} and {goal} are this bar's own. Empty hides it." onChange={(label) => onPatch({ label }, key("label"))} />
          <TextField label="Text when reached" value={element.doneLabel ?? ""} onChange={(doneLabel) => onPatch({ doneLabel }, key("done"))} />
          <SelectField
            label="Counts"
            value={element.basis ?? "subtotal"}
            options={[
              { value: "subtotal", label: "Subtotal (before discounts)" },
              { value: "total", label: "Total (after discounts)" },
            ]}
            onChange={(basis) => onPatch({ basis })}
          />
        </s-stack>
      );
    case "countdown":
      return (
        <s-stack gap="small-300">
          <SelectField
            label="Counts down to"
            value={element.mode}
            options={[
              { value: "deadline", label: "A real deadline (date and time)" },
              { value: "reserve", label: "A per-visit reservation note" },
            ]}
            onChange={(mode) => onPatch({ mode })}
          />
          {element.mode === "deadline" ? (
            <TextField
              label="Ends at (your time zone)"
              value={element.endsAt ? toLocalInput(element.endsAt) : ""}
              placeholder="2026-12-31T23:59"
              details="Format: YYYY-MM-DDTHH:MM. Use a real end, never a fake timer."
              onChange={(value) => {
                const parsed = Date.parse(value);
                if (!Number.isNaN(parsed)) onPatch({ endsAt: new Date(parsed).toISOString() }, key("ends"));
              }}
            />
          ) : (
            <NumberField
              label="Minutes"
              value={element.minutes}
              min={1}
              max={1440}
              details="Starts when the shopper first sees it. Say what it is, e.g. “Cart saved for {time}”."
              onChange={(minutes) => onPatch({ minutes: minutes ?? 10 }, key("minutes"))}
            />
          )}
          <TextField label="Text" value={element.text} details="{time} is the timer" onChange={(text) => onPatch({ text }, key("text"))} />
          <TextField label="When it ends" value={element.endedText} onChange={(endedText) => onPatch({ endedText }, key("ended"))} />
        </s-stack>
      );
    case "payments":
      return (
        <s-stack gap="small-300">
          <SelectField
            label="Icons"
            value={element.source}
            options={[
              { value: "auto", label: "My store's payment methods" },
              { value: "custom", label: "Pick them myself" },
            ]}
            onChange={(source) => onPatch({ source })}
          />
          {element.source === "custom" && (
            <TextField
              label="Payment types"
              value={element.custom.join(", ")}
              details="Comma separated, e.g. visa, master, paypal, apple_pay"
              onChange={(text) => onPatch({ custom: text.split(",").map((part) => part.trim()).filter(Boolean) }, key("custom"))}
            />
          )}
          {element.source === "auto" && <s-text color="subdued">The editor shows sample cards; your store shows the methods you accept.</s-text>}
        </s-stack>
      );
    case "discount":
      return (
        <s-stack gap="small-300">
          <TextField
            label="Discount code"
            value={element.code}
            placeholder="WELCOME10"
            details="Create this code in Discounts first. A tap applies it to the cart."
            onChange={(code) => onPatch({ code: code.trim().toUpperCase() }, key("code"))}
          />
          <TextField label="Label" value={element.label} details="{code} shows the code" onChange={(label) => onPatch({ label }, key("label"))} />
          <TextField label="Label once applied" value={element.appliedLabel} onChange={(appliedLabel) => onPatch({ appliedLabel }, key("applied"))} />
          {!element.code && <s-banner tone="warning">Add a discount code, or shoppers will see a chip that does nothing.</s-banner>}
        </s-stack>
      );
    case "product":
      return (
        <s-stack gap="small-300">
          <s-stack direction="inline" gap="small-200" alignItems="center">
            {element.product?.image && <s-thumbnail src={element.product.image} alt="" size="small" />}
            <s-text>{element.product?.title ?? "No product yet"}</s-text>
          </s-stack>
          <s-button
            icon="product"
            onClick={async () => {
              const product = await pickProduct(element.product);
              if (product) onPatch({ product });
            }}
          >
            {element.product ? "Change product" : "Pick a product"}
          </s-button>
          <TextField label="Button" value={element.buttonLabel} onChange={(buttonLabel) => onPatch({ buttonLabel }, key("button"))} />
          <SwitchField label="Show price" checked={element.showPrice !== false} onChange={(showPrice) => onPatch({ showPrice })} />
          <SwitchField label="Show image" checked={element.showImage !== false} onChange={(showImage) => onPatch({ showImage })} />
        </s-stack>
      );
    case "shape":
      return (
        <s-stack gap="small-300">
          <s-text color="subdued">
            {element.children?.length ? "A frame: drag layers into it to group them. Double-click to select a layer inside." : "Drop layers onto it to make it a frame."}
          </s-text>
          <ActionFields element={element} onPatch={onPatch} />
        </s-stack>
      );
    case "divider":
      return <SwitchField label="Vertical" checked={Boolean(element.vertical)} onChange={(vertical) => onPatch({ vertical: vertical || undefined })} />;
  }
  return null;
}

/** How the layer looks (besides its box and effects). */
export function DesignFields({ element, onPatch }: { element: CanvasElement; onPatch: (patch: Patch, key?: string) => void }) {
  const key = (field: string) => `${element.id}:${field}`;
  const style = (field: "style" | "titleStyle", label?: string) => (
    <TextStyleFields
      label={label}
      value={(element as unknown as Record<string, TextStyle | undefined>)[field]}
      onChange={(value) => onPatch({ [field]: value } as Patch, key(field))}
    />
  );
  switch (element.type) {
    case "text":
    case "countdown":
      return (
        <s-stack gap="small-300">
          {style("style")}
          {element.type === "countdown" && (
            <>
              <SelectField
                label="Look"
                value={element.look}
                options={[
                  { value: "text", label: "Plain text" },
                  { value: "boxes", label: "Number boxes" },
                ]}
                onChange={(look) => onPatch({ look })}
              />
              {element.look === "boxes" && (
                <FieldRow>
                  <ColorField label="Box color" value={element.boxColor} onChange={(boxColor) => onPatch({ boxColor: boxColor || undefined }, key("boxColor"))} />
                  <ColorField label="Number color" value={element.boxText} onChange={(boxText) => onPatch({ boxText: boxText || undefined }, key("boxText"))} />
                </FieldRow>
              )}
            </>
          )}
        </s-stack>
      );
    case "badge":
    case "button":
    case "discount":
      return (
        <s-stack gap="small-300">
          {element.type === "button" && (
            <SelectField
              label="Style"
              value={element.variant}
              options={[
                { value: "filled", label: "Filled" },
                { value: "outline", label: "Outline" },
                { value: "text", label: "Text link" },
              ]}
              onChange={(variant) => onPatch({ variant })}
            />
          )}
          <FieldRow>
            <ColorField
              label={element.type === "button" && element.variant !== "filled" ? "Line color" : "Background"}
              value={element.background}
              onChange={(background) => onPatch({ background: background || undefined }, key("bg"))}
            />
            <ColorField label="Text color" value={element.color} onChange={(color) => onPatch({ color: color || undefined }, key("color"))} />
          </FieldRow>
          <FieldRow>
            <NumberField label="Corner radius (px)" value={element.radius} min={0} max={999} onChange={(radius) => onPatch({ radius }, key("radius"))} />
            {element.type !== "badge" ? (
              <SelectField
                label="Icon"
                value={element.icon ?? "none"}
                options={[{ value: "none", label: "None" }, ...ICON_OPTIONS]}
                onChange={(icon) => onPatch({ icon: icon === "none" ? undefined : icon })}
              />
            ) : (
              <span />
            )}
          </FieldRow>
          {element.type === "discount" && (
            <SwitchField label="Dashed border" checked={element.dashed !== false} onChange={(dashed) => onPatch({ dashed })} />
          )}
          {style("style")}
        </s-stack>
      );
    case "icon":
      return <ColorField label="Color" value={element.color} onChange={(color) => onPatch({ color: color || undefined }, key("color"))} />;
    case "image":
      return (
        <FieldRow>
          <SelectField
            label="Fit"
            value={element.fit ?? "cover"}
            options={[
              { value: "cover", label: "Fill (crop)" },
              { value: "contain", label: "Fit (whole image)" },
            ]}
            onChange={(fit) => onPatch({ fit })}
          />
          <NumberField label="Corner radius (px)" value={element.radius} min={0} max={999} onChange={(radius) => onPatch({ radius }, key("radius"))} />
        </FieldRow>
      );
    case "shape":
      return (
        <s-stack gap="small-300">
          <FieldRow>
            <ColorField label="Fill" value={element.fill} onChange={(fill) => onPatch({ fill: fill || undefined }, key("fill"))} />
            <NumberField label="Corner radius (px)" value={element.radius} min={0} max={999} onChange={(radius) => onPatch({ radius }, key("radius"))} />
          </FieldRow>
          <SwitchField
            label="Gradient fill"
            checked={Boolean(element.gradient)}
            onChange={(on) => onPatch({ gradient: on ? { from: element.fill || "#1f2a44", to: "#3b4f7d", angle: 135 } : undefined })}
          />
          {element.gradient && (
            <>
              <FieldRow>
                <ColorField label="From" value={element.gradient.from} onChange={(from) => onPatch({ gradient: { ...element.gradient!, from } }, key("gfrom"))} />
                <ColorField label="To" value={element.gradient.to} onChange={(to) => onPatch({ gradient: { ...element.gradient!, to } }, key("gto"))} />
              </FieldRow>
              <NumberField label="Angle (°)" value={element.gradient.angle} min={-360} max={360} onChange={(angle) => onPatch({ gradient: { ...element.gradient!, angle: angle ?? 0 } }, key("gangle"))} />
            </>
          )}
          <FieldRow>
            <NumberField label="Border (px)" value={element.borderWidth} min={0} max={40} onChange={(borderWidth) => onPatch({ borderWidth }, key("bw"))} />
            <ColorField label="Border color" value={element.borderColor} onChange={(borderColor) => onPatch({ borderColor: borderColor || undefined }, key("bc"))} />
          </FieldRow>
          <SelectField
            label="Border style"
            value={element.borderStyle ?? "solid"}
            options={[
              { value: "solid", label: "Solid" },
              { value: "dashed", label: "Dashed" },
              { value: "dotted", label: "Dotted" },
            ]}
            onChange={(borderStyle) => onPatch({ borderStyle })}
          />
          <SwitchField label="Circle / ellipse" checked={Boolean(element.ellipse)} onChange={(ellipse) => onPatch({ ellipse: ellipse || undefined })} />
          <SwitchField label="Clip content" details="Cuts off layers that stick out" checked={Boolean(element.clip)} onChange={(clip) => onPatch({ clip: clip || undefined })} />
        </s-stack>
      );
    case "divider":
      return (
        <FieldRow>
          <ColorField label="Color" value={element.color} onChange={(color) => onPatch({ color: color || undefined }, key("color"))} />
          <NumberField label="Thickness (px)" value={element.thickness} min={1} max={40} onChange={(thickness) => onPatch({ thickness: thickness ?? 1 }, key("thickness"))} />
        </FieldRow>
      );
    case "progress":
      return (
        <s-stack gap="small-300">
          <FieldRow>
            <ColorField label="Bar" value={element.barColor} onChange={(barColor) => onPatch({ barColor: barColor || undefined }, key("bar"))} />
            <ColorField label="Track" value={element.trackColor} onChange={(trackColor) => onPatch({ trackColor: trackColor || undefined }, key("track"))} />
          </FieldRow>
          <FieldRow>
            <NumberField label="Bar height (px)" value={element.barHeight} min={1} max={80} onChange={(barHeight) => onPatch({ barHeight }, key("bh"))} />
            <NumberField label="Corner radius (px)" value={element.radius} min={0} max={999} onChange={(radius) => onPatch({ radius }, key("radius"))} />
          </FieldRow>
          {style("style")}
        </s-stack>
      );
    case "payments":
      return (
        <s-stack gap="small-300">
          <FieldRow>
            <NumberField label="Icon height (px)" value={element.size} min={10} max={80} onChange={(size) => onPatch({ size: size ?? 22 }, key("size"))} />
            <SelectField label="Align" value={element.align} options={ALIGNS.slice(1) as { value: "left" | "center" | "right"; label: string }[]} onChange={(align) => onPatch({ align })} />
          </FieldRow>
          <SwitchField label="Grayscale" checked={element.grayscale} onChange={(grayscale) => onPatch({ grayscale })} />
        </s-stack>
      );
    case "product":
      return (
        <s-stack gap="small-300">
          <SelectField
            label="Layout"
            value={element.layout}
            options={[
              { value: "row", label: "Row (image left)" },
              { value: "stack", label: "Stacked (image on top)" },
            ]}
            onChange={(layout) => onPatch({ layout })}
          />
          <FieldRow>
            <ColorField label="Card background" value={element.background} onChange={(background) => onPatch({ background: background || undefined }, key("bg"))} />
            <NumberField label="Corner radius (px)" value={element.radius} min={0} max={999} onChange={(radius) => onPatch({ radius }, key("radius"))} />
          </FieldRow>
          <FieldRow>
            <ColorField label="Button" value={element.buttonColor} onChange={(buttonColor) => onPatch({ buttonColor: buttonColor || undefined }, key("btn"))} />
            <ColorField label="Button text" value={element.buttonText} onChange={(buttonText) => onPatch({ buttonText: buttonText || undefined }, key("btnText"))} />
          </FieldRow>
          {style("titleStyle", "Title")}
        </s-stack>
      );
  }
  return null;
}

/** An ISO date as a datetime-local value in the merchant's time zone. */
function toLocalInput(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}
