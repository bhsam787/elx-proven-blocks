/**
 * Form controls for the cart editor, on top of the Polaris field wrappers in
 * app/widgets/SettingsForm.tsx (React 18 can't wire `s-*` field events).
 */
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type {
  BoxStyle,
  CollectionRef,
  FontKey,
  IconName,
  ImageRef,
  ProductRef,
  Spacing,
  TextStyle,
} from "../../packages/cart-core/src/types";
import { PolarisField, PolarisSelect, PolarisSwitch, RangeField, Segmented } from "../widgets/polaris";

// ---------------------------------------------------------------------------
// Hover → highlight in the preview
// ---------------------------------------------------------------------------

/** What a hovered setting changes: a part key the preview outlines (null: nothing). */
export const HighlightContext = createContext<(part: string | null) => void>(() => undefined);

/** Settings that change one part of the drawer: hovering them outlines it in the preview. */
export function Part({ part, children }: { part: string; children: ReactNode }) {
  const highlight = useContext(HighlightContext);
  return (
    // Hover only: a pointer convenience, the fields inside stay keyboard reachable.
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions
    <div className="pvc-part" onMouseEnter={() => highlight(part)} onMouseLeave={() => highlight(null)}>
      {children}
    </div>
  );
}

/** A titled card of settings. */
export function Card({
  title,
  part,
  children,
  aside,
}: {
  title: string;
  part?: string;
  children: ReactNode;
  aside?: ReactNode;
}) {
  const body = (
    <s-section heading={title}>
      {aside}
      <s-stack gap="base">{children}</s-stack>
    </s-section>
  );
  return part ? <Part part={part}>{body}</Part> : body;
}

/** Two fields side by side when there's room. */
export function Pair({ children }: { children: ReactNode }) {
  return <div className="pvc-pair">{children}</div>;
}

// ---------------------------------------------------------------------------
// Basic inputs
// ---------------------------------------------------------------------------

export function Text({
  label,
  value,
  onChange,
  details,
  placeholder,
  multiline,
}: {
  label: string;
  value: string | undefined;
  onChange: (value: string) => void;
  details?: string;
  placeholder?: string;
  multiline?: boolean;
}) {
  return (
    <PolarisField
      kind={multiline ? "textarea" : "text"}
      rows={multiline ? 2 : undefined}
      label={label}
      value={value ?? ""}
      details={details}
      placeholder={placeholder}
      onValue={onChange}
    />
  );
}

export function Toggle({
  label,
  checked,
  onChange,
  details,
}: {
  label: string;
  checked: boolean | undefined;
  onChange: (checked: boolean) => void;
  details?: string;
}) {
  return <PolarisSwitch label={label} checked={Boolean(checked)} details={details} onValue={onChange} />;
}

export function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
  details,
}: {
  label: string;
  value: T | undefined;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  details?: string;
}) {
  // Up to 3 short options read best as a segmented control.
  if (options.length <= 3 && options.every((option) => option.label.length <= 12))
    return (
      <div className="pvc-choice">
        <s-text>{label}</s-text>
        <Segmented label={label} value={value} fill options={options} onValue={(next) => onChange(next as T)} />
        {details && <s-text color="subdued">{details}</s-text>}
      </div>
    );
  return <PolarisSelect label={label} value={value ?? options[0]?.value ?? ""} options={options} details={details} onValue={(next) => onChange(next as T)} />;
}

export function Slider({
  label,
  value,
  min,
  max,
  step,
  unit = "px",
  fallback,
  onChange,
  details,
}: {
  label: string;
  value: number | undefined;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  /** Where the knob sits while unset. */
  fallback?: number;
  onChange: (value: number) => void;
  details?: string;
}) {
  const unset = value === undefined || value === null;
  return (
    <RangeField
      label={label}
      value={unset ? (fallback ?? min) : value}
      min={min}
      max={max}
      step={step}
      unit={unit}
      muted={unset}
      display={unset ? "Auto" : undefined}
      details={details}
      onValue={onChange}
    />
  );
}

/** A color; blank = the drawer's own color. */
export function ColorInput({
  label,
  value,
  onChange,
  placeholder = "Drawer default",
  resettable = true,
}: {
  label: string;
  value: string | undefined;
  onChange: (value: string | undefined) => void;
  placeholder?: string;
  /** Blank means "the drawer's color" (tokens are always set: no reset). */
  resettable?: boolean;
}) {
  return (
    <div className="pvc-color">
      <PolarisField kind="color" label={label} value={value ?? ""} placeholder={placeholder} onValue={(next) => onChange(next.trim() || undefined)} />
      {value && resettable && (
        <s-button variant="tertiary" icon="reset" onClick={() => onChange(undefined)} accessibilityLabel={`Reset ${label}`} />
      )}
    </div>
  );
}

/** Money in the shop's currency; stored in minor units. */
export function Money({
  label,
  value,
  currency,
  onChange,
  details,
}: {
  label: string;
  value: number | undefined;
  currency: string;
  onChange: (minor: number) => void;
  details?: string;
}) {
  const major = value === undefined ? "" : String(Math.round(value) / 100);
  return (
    <PolarisField
      kind="number"
      label={`${label}${currency ? ` (${currency})` : ""}`}
      value={major}
      min={0}
      step={0.01}
      details={details}
      onValue={(next) => {
        const number = Number(String(next).replace(",", "."));
        if (Number.isFinite(number) && number >= 0) onChange(Math.round(number * 100));
      }}
    />
  );
}

export const ICONS: IconName[] = [
  "truck", "gift", "percent", "star", "heart", "shield", "lock", "return", "clock", "leaf", "check", "bolt", "box",
  "tag", "card", "chat", "info", "sparkle", "fire", "bag", "cart", "globe", "medal", "arrow-right", "none",
];
const iconLabel = (icon: string) => (icon === "none" ? "No icon" : icon.charAt(0).toUpperCase() + icon.slice(1).replace("-", " "));

export function IconPick({ label = "Icon", value, onChange }: { label?: string; value: IconName | undefined; onChange: (icon: IconName) => void }) {
  return (
    <PolarisSelect
      label={label}
      value={value ?? "none"}
      options={ICONS.map((icon) => ({ value: icon, label: iconLabel(icon) }))}
      onValue={(next) => onChange(next as IconName)}
    />
  );
}

export const FONTS: { value: FontKey; label: string }[] = [
  { value: "theme", label: "Theme font" },
  { value: "sans", label: "Sans serif" },
  { value: "serif", label: "Serif" },
  { value: "rounded", label: "Rounded" },
  { value: "mono", label: "Monospace" },
  { value: "display", label: "Custom font stack" },
];

/** What the app may do with Shopify Files (from the session's scopes). */
export const FilesContext = createContext<{ read: boolean; write: boolean }>({ read: false, write: false });

interface PickedFile {
  fileId: string;
  url: string | null;
  alt: string;
  ready: boolean;
}
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** A picked file id → its image URL (waits while Shopify still processes it). */
async function resolveFile(id: string): Promise<PickedFile | null> {
  for (let attempt = 0; attempt < 10; attempt++) {
    const response = await fetch(`/app/api/cart-files?ids=${encodeURIComponent(id)}`);
    const body = (await response.json()) as { files?: PickedFile[]; error?: string };
    if (!response.ok) throw new Error(body.error ?? "Couldn't load the selected image.");
    const file = body.files?.[0];
    if (!file) return null;
    if (file.ready) return file;
    await wait(800);
  }
  throw new Error("The image is still processing in Shopify. Try again in a moment.");
}

type Intents = { invoke?: (action: string, options: unknown) => Promise<{ complete?: Promise<unknown> } & Record<string, unknown>> };

/**
 * An image: picked from the store's Files with Shopify's file picker (where
 * merchants can also upload), uploaded straight to Files, or a pasted link.
 * Picking needs `read_files`, uploading `write_files`: without them only the link field shows.
 */
export function ImageInput({ label, value, onChange }: { label: string; value: ImageRef | undefined; onChange: (image: ImageRef | undefined) => void }) {
  const scopes = useContext(FilesContext);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const latest = useRef(onChange);
  latest.current = onChange;
  const intents = typeof shopify !== "undefined" ? ((shopify as unknown as { intents?: Intents }).intents ?? null) : null;
  const canPick = scopes.read && typeof intents?.invoke === "function";
  const canUpload = scopes.write;

  const pick = async () => {
    setError(null);
    setBusy(true);
    try {
      const activity = await intents!.invoke!("pick:shopify/File", {
        data: { mediaTypes: ["MediaImage"], multiSelect: false, selectedFiles: value?.fileId ? [value.fileId] : [] },
      });
      const response = (activity.complete ? await activity.complete : activity) as { code?: string; data?: { ids?: string[] } } | undefined;
      const id = response?.code === "ok" ? response.data?.ids?.[0] : undefined;
      if (!id) return;
      const file = await resolveFile(id);
      if (!file?.url) throw new Error("Please choose an image file.");
      latest.current({ url: file.url, fileId: file.fileId, alt: file.alt || value?.alt || undefined });
    } catch (pickError) {
      setError(pickError instanceof Error ? pickError.message : "Couldn't open the file picker.");
    } finally {
      setBusy(false);
    }
  };

  // Native listener: the hidden file input's change event.
  useEffect(() => {
    const element = input.current;
    if (!element) return;
    const onFile = async () => {
      const file = element.files?.[0];
      element.value = "";
      if (!file) return;
      setBusy(true);
      setError(null);
      try {
        const form = new FormData();
        form.append("file", file);
        const response = await fetch("/app/api/cart-upload", { method: "POST", body: form });
        const body = (await response.json()) as { url?: string; fileId?: string; error?: string };
        if (!response.ok || !body.url) throw new Error(body.error ?? "Upload failed");
        latest.current({ url: body.url, fileId: body.fileId });
      } catch (uploadError) {
        setError(uploadError instanceof Error ? uploadError.message : "Upload failed");
      } finally {
        setBusy(false);
      }
    };
    element.addEventListener("change", onFile);
    return () => element.removeEventListener("change", onFile);
  }, [canUpload]);

  return (
    <s-stack gap="small-200">
      <s-stack direction="inline" gap="small-200" alignItems="center" justifyContent="space-between">
        <s-text type="strong">{label}</s-text>
        <s-stack direction="inline" gap="small-100">
          {canPick && (
            <s-button icon="image" loading={busy || undefined} onClick={() => void pick()}>
              {value?.url ? "Change" : "Select image"}
            </s-button>
          )}
          {canUpload && (
            <>
              <input ref={input} type="file" accept="image/*" hidden />
              <s-button icon="upload" variant={canPick ? "tertiary" : undefined} loading={(!canPick && busy) || undefined} onClick={() => input.current?.click()}>
                Upload
              </s-button>
            </>
          )}
          {value?.url && <s-button icon="delete" variant="tertiary" tone="critical" accessibilityLabel={`Remove ${label}`} onClick={() => onChange(undefined)} />}
        </s-stack>
      </s-stack>
      {value?.url && <img className="pvc-thumb" src={value.url} alt="" width={64} height={64} />}
      <PolarisField
        label={`${label} link`}
        value={value?.url ?? ""}
        placeholder="https://cdn.shopify.com/…"
        details={canPick ? "Or paste an image link." : "Paste an image link (Content → Files in Shopify gives you one)."}
        onValue={(url) => onChange(url.trim() ? { ...(value ?? {}), url: url.trim(), fileId: undefined } : undefined)}
      />
      {value?.url && <PolarisField label="Alt text" value={value.alt ?? ""} onValue={(alt) => onChange({ ...value, alt })} />}
      {error && <s-text tone="critical">{error}</s-text>}
    </s-stack>
  );
}

// ---------------------------------------------------------------------------
// Products and collections (App Bridge resource picker)
// ---------------------------------------------------------------------------

interface PickedProduct {
  id: string;
  handle: string;
  title: string;
  images?: { originalSrc?: string; url?: string }[];
  variants?: { id?: string; price?: string | number }[];
}

const toRef = (picked: PickedProduct): ProductRef => {
  const variant = picked.variants?.[0];
  const price = variant?.price === undefined ? undefined : Math.round(Number(variant.price) * 100);
  return {
    id: picked.id,
    handle: picked.handle,
    title: picked.title,
    image: picked.images?.[0]?.originalSrc ?? picked.images?.[0]?.url,
    variantId: variant?.id,
    price: Number.isFinite(price) ? price : undefined,
  };
};

export function ProductsPicker({
  label,
  value,
  onChange,
  max = 8,
  details,
}: {
  label: string;
  value: ProductRef[];
  onChange: (products: ProductRef[]) => void;
  max?: number;
  details?: string;
}) {
  const pick = async () => {
    const selection = (await shopify.resourcePicker({
      type: "product",
      multiple: max > 1 ? max : false,
      action: "select",
      filter: { variants: false },
      selectionIds: value.map((product) => ({ id: product.id })),
    })) as unknown as PickedProduct[] | undefined;
    if (!selection) return;
    onChange(selection.slice(0, max).map(toRef));
  };
  return (
    <s-stack gap="small-200">
      <s-stack direction="inline" gap="small-200" alignItems="center" justifyContent="space-between">
        <s-text type="strong">{label}</s-text>
        <s-button icon="product" onClick={() => void pick()}>
          {value.length ? "Change" : max > 1 ? "Pick products" : "Pick a product"}
        </s-button>
      </s-stack>
      {value.length > 0 && (
        <ul className="pvc-picks">
          {value.map((product) => (
            <li key={product.id}>
              {product.image ? <img src={product.image} alt="" width={36} height={36} /> : <span className="pvc-picks__ph" />}
              <s-text>{product.title}</s-text>
              <s-button
                variant="tertiary"
                icon="x"
                accessibilityLabel={`Remove ${product.title}`}
                onClick={() => onChange(value.filter((item) => item.id !== product.id))}
              />
            </li>
          ))}
        </ul>
      )}
      {details && <s-text color="subdued">{details}</s-text>}
    </s-stack>
  );
}

export function CollectionPicker({
  label,
  value,
  onChange,
}: {
  label: string;
  value: CollectionRef | undefined;
  onChange: (collection: CollectionRef | undefined) => void;
}) {
  const pick = async () => {
    const selection = (await shopify.resourcePicker({
      type: "collection",
      multiple: false,
      action: "select",
      selectionIds: value ? [{ id: value.id }] : [],
    })) as unknown as { id: string; handle: string; title: string }[] | undefined;
    const picked = selection?.[0];
    if (picked) onChange({ id: picked.id, handle: picked.handle, title: picked.title });
  };
  return (
    <s-stack direction="inline" gap="small-200" alignItems="center" justifyContent="space-between">
      <s-stack gap="small-100">
        <s-text type="strong">{label}</s-text>
        <s-text color="subdued">{value ? value.title : "No collection yet"}</s-text>
      </s-stack>
      <s-stack direction="inline" gap="small-100">
        {value && <s-button variant="tertiary" icon="x" accessibilityLabel="Clear collection" onClick={() => onChange(undefined)} />}
        <s-button icon="collection" onClick={() => void pick()}>
          {value ? "Change" : "Pick a collection"}
        </s-button>
      </s-stack>
    </s-stack>
  );
}

// ---------------------------------------------------------------------------
// Box and text styles (block Design popup, header, footer panel)
// ---------------------------------------------------------------------------

const sides = (spacing: Spacing | undefined): [number, number, number, number] | undefined =>
  spacing === undefined ? undefined : typeof spacing === "number" ? [spacing, spacing, spacing, spacing] : spacing;

/** Padding / margin: top-bottom and left-right sliders (most designs need only those). */
function SpacingFields({ label, value, onChange }: { label: string; value: Spacing | undefined; onChange: (value: Spacing | undefined) => void }) {
  const current = sides(value);
  const set = (vertical: number | undefined, horizontal: number | undefined) => {
    const v = vertical ?? current?.[0] ?? 0;
    const h = horizontal ?? current?.[1] ?? 0;
    onChange(v === h ? v : [v, h, v, h]);
  };
  return (
    <Pair>
      <Slider label={`${label}, top & bottom`} value={current?.[0]} min={0} max={48} fallback={0} onChange={(v) => set(v, undefined)} />
      <Slider label={`${label}, left & right`} value={current?.[1]} min={0} max={48} fallback={0} onChange={(h) => set(undefined, h)} />
    </Pair>
  );
}

/** Box fields a block can leave out (its own Look card already has them, or they do nothing there). */
export type BoxKey = keyof BoxStyle;
export function BoxFields({ value, onChange, omit = [] }: { value: BoxStyle | undefined; onChange: (box: BoxStyle | undefined) => void; omit?: BoxKey[] }) {
  const box = value ?? {};
  // A field with a saved value always shows, so it can be changed back.
  const has = (key: BoxKey) => !omit.includes(key) || box[key] !== undefined;
  const set = <K extends keyof BoxStyle>(key: K, next: BoxStyle[K] | undefined) => {
    const copy = { ...box, [key]: next };
    if (next === undefined || next === "") delete copy[key];
    onChange(Object.keys(copy).length ? copy : undefined);
  };
  return (
    <s-stack gap="base">
      {(has("background") || has("gradient")) && (
        <Pair>
          {has("background") ? <ColorInput label="Background" value={box.background} onChange={(v) => set("background", v)} placeholder="None" /> : <span />}
          {has("gradient") ? <Text label="Gradient (CSS)" value={box.gradient} placeholder="linear-gradient(…)" onChange={(v) => set("gradient", v.trim() || undefined)} /> : <span />}
        </Pair>
      )}
      {has("padding") && <SpacingFields label="Space inside" value={box.padding} onChange={(v) => set("padding", v)} />}
      {has("margin") && <SpacingFields label="Space outside" value={box.margin} onChange={(v) => set("margin", v)} />}
      {(has("radius") || has("borderWidth")) && (
        <Pair>
          {has("radius") ? <Slider label="Corner radius" value={box.radius} min={0} max={32} fallback={0} onChange={(v) => set("radius", v)} /> : <span />}
          {has("borderWidth") ? <Slider label="Border width" value={box.borderWidth} min={0} max={6} fallback={0} onChange={(v) => set("borderWidth", v)} /> : <span />}
        </Pair>
      )}
      {(has("borderColor") || has("shadow")) && (
      <Pair>
        {has("borderColor") ? <ColorInput label="Border color" value={box.borderColor} onChange={(v) => set("borderColor", v)} /> : <span />}
        {has("shadow") ? <Choice
          label="Shadow"
          value={box.shadow ?? "none"}
          options={[
            { value: "none", label: "None" },
            { value: "soft", label: "Soft" },
            { value: "medium", label: "Medium" },
            { value: "strong", label: "Strong" },
          ]}
          onChange={(v) => set("shadow", v === "none" ? undefined : v)}
        /> : <span />}
      </Pair>
      )}
      {has("borderBottomOnly") && <Toggle label="Bottom border only" checked={box.borderBottomOnly} onChange={(v) => set("borderBottomOnly", v || undefined)} />}
      {Object.keys(box).length > 0 && (
        <s-button variant="tertiary" icon="reset" onClick={() => onChange(undefined)}>
          Reset box to the drawer&apos;s look
        </s-button>
      )}
    </s-stack>
  );
}

export function TextStyleFields({
  value,
  onChange,
  showAlign = true,
  showColor = true,
}: {
  value: TextStyle | undefined;
  onChange: (style: TextStyle | undefined) => void;
  showAlign?: boolean;
  /** Off when the block's Look card already sets this text's colour. */
  showColor?: boolean;
}) {
  const style = value ?? {};
  const colorShown = showColor || style.color !== undefined;
  const set = <K extends keyof TextStyle>(key: K, next: TextStyle[K] | undefined) => {
    const copy = { ...style, [key]: next };
    if (next === undefined || next === "" || next === false) delete copy[key];
    onChange(Object.keys(copy).length ? copy : undefined);
  };
  return (
    <s-stack gap="base">
      <Pair>
        <Slider label="Size" value={style.size} min={10} max={32} fallback={14} onChange={(v) => set("size", v)} />
        <PolarisSelect
          label="Weight"
          value={String(style.weight ?? "auto")}
          options={[
            { value: "auto", label: "Auto" },
            { value: "400", label: "Regular" },
            { value: "500", label: "Medium" },
            { value: "600", label: "Semibold" },
            { value: "700", label: "Bold" },
            { value: "800", label: "Extra bold" },
          ]}
          onValue={(v) => set("weight", v === "auto" ? undefined : (Number(v) as TextStyle["weight"]))}
        />
      </Pair>
      <Pair>
        {colorShown ? <ColorInput label="Color" value={style.color} onChange={(v) => set("color", v)} /> : <span />}
        <PolarisSelect
          label="Font"
          value={style.font ?? "auto"}
          options={[{ value: "auto", label: "Drawer font" }, ...FONTS.filter((font) => font.value !== "display")]}
          onValue={(v) => set("font", v === "auto" ? undefined : (v as FontKey))}
        />
      </Pair>
      <Pair>
        {showAlign ? (
          <Choice
            label="Align"
            value={style.align ?? "left"}
            options={[
              { value: "left", label: "Left" },
              { value: "center", label: "Center" },
              { value: "right", label: "Right" },
            ]}
            onChange={(v) => set("align", v)}
          />
        ) : (
          <span />
        )}
        <Slider label="Letter spacing" value={style.letterSpacing} min={-1} max={4} step={0.1} fallback={0} onChange={(v) => set("letterSpacing", v)} />
      </Pair>
      <Pair>
        <Toggle label="Uppercase" checked={style.transform === "uppercase"} onChange={(v) => set("transform", v ? "uppercase" : undefined)} />
        <Toggle label="Italic" checked={style.italic} onChange={(v) => set("italic", v || undefined)} />
      </Pair>
    </s-stack>
  );
}
