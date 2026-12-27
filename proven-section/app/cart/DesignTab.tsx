/**
 * Design tab: Quick styles, drawer-wide tokens, the header look and the
 * footer panel look. Settings tab: behavior (side, phones, takeover…).
 */
import type { BoxStyle, CartDesign, Tokens, Behavior } from "../../packages/cart-core/src/types";
import { applyPhoneView, forDevice, phoneCount, resetPhone, type DesignDevice } from "../../packages/cart-core/src/phone";
import { Press, Segmented } from "../widgets/polaris";
import { BoxFields, Card, Choice, ColorInput, FONTS, Pair, Slider, Text, Toggle } from "./fields";
import { HeaderDesign } from "./BlockForm";

/** One-click looks for the whole drawer (same names as the sections' quick styles). */
export const CART_PRESETS: { id: string; label: string; swatch: [string, string]; tokens: Partial<Tokens> }[] = [
  {
    id: "clean",
    label: "Clean",
    swatch: ["#ffffff", "#1a1a1a"],
    tokens: { background: "#ffffff", surface: "#f6f6f6", text: "#1a1a1a", muted: "#6b6b6b", border: "#e6e6e6", accent: "#1a1a1a", accentText: "#ffffff", radius: 10, buttonRadius: 8, imageRadius: 8, imageBackground: "#f3f3f3" },
  },
  {
    id: "bold",
    label: "Bold",
    swatch: ["#fff7ed", "#c2410c"],
    tokens: { background: "#ffffff", surface: "#fff7ed", text: "#111827", muted: "#57534e", border: "#fed7aa", accent: "#c2410c", accentText: "#ffffff", radius: 14, buttonRadius: 12, imageRadius: 12, imageBackground: "#fff7ed" },
  },
  {
    id: "soft",
    label: "Soft",
    swatch: ["#fdf2f8", "#9d174d"],
    tokens: { background: "#fffbfd", surface: "#fdf2f8", text: "#3b0a24", muted: "#7a5065", border: "#f5d0e4", accent: "#9d174d", accentText: "#ffffff", radius: 18, buttonRadius: 999, imageRadius: 16, imageBackground: "#fdf2f8" },
  },
  {
    id: "dark",
    label: "Dark",
    swatch: ["#111111", "#f5c451"],
    tokens: { background: "#111111", surface: "#1d1d1d", text: "#f5f5f5", muted: "#a3a3a3", border: "#2e2e2e", accent: "#f5c451", accentText: "#111111", radius: 12, buttonRadius: 10, imageRadius: 10, imageBackground: "#1d1d1d" },
  },
  {
    id: "sharp",
    label: "Sharp",
    swatch: ["#ffffff", "#000000"],
    tokens: { background: "#ffffff", surface: "#f4f4f4", text: "#000000", muted: "#555555", border: "#000000", accent: "#000000", accentText: "#ffffff", radius: 0, buttonRadius: 0, imageRadius: 0, imageBackground: "#f4f4f4" },
  },
];

const presetOf = (tokens: Tokens) =>
  CART_PRESETS.find((preset) => Object.entries(preset.tokens).every(([key, value]) => tokens[key as keyof Tokens] === value))?.id ?? null;

/**
 * "Desktop & all | Phones": which design the fields below edit. Synced with the preview size.
 * On Phones every change is kept as a phone-only value; blank = same as desktop.
 */
export function DeviceSwitch({
  device,
  onDevice,
  count,
  onReset,
}: {
  device: DesignDevice;
  onDevice: (device: DesignDevice) => void;
  /** Phone-only values set for this part. */
  count: number;
  onReset: () => void;
}) {
  return (
    <div className={`pvc-device${device === "phone" ? " is-phone" : ""}`}>
      <Segmented
        label="Edit the design for"
        value={device}
        fill
        onValue={(next) => onDevice(next as DesignDevice)}
        options={[
          { value: "desktop", icon: "desktop", label: "Desktop & all" },
          { value: "phone", icon: "mobile", label: count ? `Phones · ${count}` : "Phones" },
        ]}
      />
      <s-text color="subdued">
        {device === "phone"
          ? "Changes here apply to phones only. Anything you don't change stays like desktop."
          : count
            ? `Applies everywhere, except the ${count} value${count === 1 ? "" : "s"} set for phones.`
            : "Applies to desktop and phones. Switch to Phones to change sizes or spacing for phones only."}
      </s-text>
      {device === "phone" && count > 0 && (
        <s-button variant="tertiary" icon="reset" onClick={onReset}>
          Use the desktop design on phones
        </s-button>
      )}
    </div>
  );
}

export function DesignTab({
  design: shared,
  change: changeShared,
  device,
  onDevice,
}: {
  design: CartDesign;
  change: (next: CartDesign, key?: string) => void;
  device: DesignDevice;
  onDevice: (device: DesignDevice) => void;
}) {
  // On Phones the fields show (and edit) the phone design; only the differences are stored.
  const design = forDevice(shared, device);
  const change = (next: CartDesign, key?: string) =>
    changeShared(device === "phone" ? applyPhoneView(shared, next) : next, key && device === "phone" ? `phone:${key}` : key);
  const phone = shared.phone;
  const count = phoneCount(phone?.tokens) + phoneCount(phone?.header) + phoneCount(phone?.footerBox);
  const tokens = design.tokens;
  const setToken = <K extends keyof Tokens>(key: K, value: Tokens[K]) => change({ ...design, tokens: { ...tokens, [key]: value } }, `token:${key}`);
  const color = (key: keyof Tokens, label: string) => (
    <ColorInput label={label} value={(tokens[key] as string) || undefined} placeholder="" resettable={false} onChange={(v) => v && setToken(key, v as never)} />
  );
  const active = presetOf(tokens);
  return (
    <s-stack gap="base">
      <DeviceSwitch
        device={device}
        onDevice={onDevice}
        count={count}
        onReset={() => {
          let next = resetPhone(shared, "tokens");
          next = resetPhone(next, "header");
          changeShared(resetPhone(next, "footerBox"));
        }}
      />
      <s-section heading="Quick styles">
        <div className="pve-presets" role="group" aria-label="Quick styles">
          {CART_PRESETS.map((preset) => (
            <Press
              key={preset.id}
              pressed={active === preset.id}
              accessibilityLabel={`${preset.label} look`}
              onPress={() => change({ ...design, tokens: { ...tokens, ...preset.tokens } })}
            >
              <span className="pve-swatch" style={{ background: preset.swatch[0] }}>
                <i style={{ background: preset.swatch[1] }} />
              </span>
              {preset.label}
            </Press>
          ))}
        </div>
      </s-section>

      <Card title="Colors" part="drawer">
        <div className="pvc-colors">
          {color("background", "Background")}
          {color("surface", "Cards and panels")}
          {color("text", "Text")}
          {color("muted", "Secondary text")}
          {color("border", "Lines and borders")}
          {color("accent", "Buttons and highlights")}
          {color("accentText", "Button text")}
          {color("sale", "Sale prices")}
          {color("success", "Success")}
          {color("imageBackground", "Behind product images")}
        </div>
      </Card>

      <Card title="Fonts" part="drawer">
        <Pair>
          <Choice label="Font" value={tokens.font} options={FONTS} onChange={(v) => setToken("font", v)} />
          <Choice
            label="Headings"
            value={tokens.headingFont ?? tokens.font}
            options={FONTS.filter((font) => font.value !== "display")}
            onChange={(v) => setToken("headingFont", v)}
          />
        </Pair>
        {tokens.font === "display" && (
          <Text
            label="Font stack"
            value={tokens.fontCustom}
            placeholder={'"Helvetica Neue", Arial, sans-serif'}
            details="Fonts your theme already loads, or system fonts."
            onChange={(v) => setToken("fontCustom", v || undefined)}
          />
        )}
        <Slider label="Text size" value={tokens.baseSize} min={13} max={18} onChange={(v) => setToken("baseSize", v)} />
      </Card>

      <Card title="Shape and spacing" part="drawer">
        <Pair>
          <Slider label="Cards and panels" value={tokens.radius} min={0} max={28} onChange={(v) => setToken("radius", v)} />
          <Slider label="Buttons" value={Math.min(tokens.buttonRadius, 40)} min={0} max={40} onChange={(v) => setToken("buttonRadius", v >= 40 ? 999 : v)} details="All the way right = pill." />
        </Pair>
        <Slider label="Product images" value={tokens.imageRadius} min={0} max={28} onChange={(v) => setToken("imageRadius", v)} />
        <Choice
          label="Density"
          value={tokens.density}
          options={[
            { value: "compact", label: "Compact" },
            { value: "comfortable", label: "Comfortable" },
            { value: "airy", label: "Airy" },
          ]}
          onChange={(v) => setToken("density", v)}
        />
      </Card>

      <s-heading>Header</s-heading>
      <HeaderDesign header={design.header} onChange={(header) => change({ ...design, header }, "header-design")} />

      <Card title="Footer panel" part="footer">
        <s-text color="subdued">The sticky area with totals and checkout.</s-text>
        <BoxFields value={design.footerBox} onChange={(footerBox: BoxStyle | undefined) => change({ ...design, footerBox }, "footer-box")} />
      </Card>
    </s-stack>
  );
}

export function SettingsTab({ design, change }: { design: CartDesign; change: (next: CartDesign, key?: string) => void }) {
  const behavior = design.behavior;
  const set = <K extends keyof Behavior>(key: K, value: Behavior[K]) => change({ ...design, behavior: { ...behavior, [key]: value } }, `behavior:${key}`);
  return (
    <s-stack gap="base">
      <Card title="Drawer">
        <Choice
          label="Opens from"
          value={behavior.side}
          options={[
            { value: "right", label: "Right" },
            { value: "left", label: "Left" },
          ]}
          onChange={(v) => set("side", v)}
        />
        <Choice
          label="On phones"
          value={behavior.mobile}
          options={[
            { value: "side", label: "From the side" },
            { value: "bottom", label: "Bottom sheet" },
            { value: "full", label: "Full screen" },
          ]}
          onChange={(v) => set("mobile", v)}
        />
        <Slider label="Width on desktop" value={behavior.width} min={340} max={600} step={10} onChange={(v) => set("width", v)} />
        <Choice
          label="Animation"
          value={behavior.animation}
          options={[
            { value: "slide", label: "Slide" },
            { value: "fade", label: "Fade" },
            { value: "none", label: "None" },
          ]}
          onChange={(v) => set("animation", v)}
          details="Shoppers who ask for reduced motion get no animation."
        />
      </Card>
      <Card title="Overlay">
        <ColorInput label="Overlay color" value={behavior.overlay} placeholder="rgba(0,0,0,0.45)" onChange={(v) => set("overlay", v ?? "rgba(0,0,0,0.45)")} />
        <Slider label="Blur behind" value={behavior.overlayBlur} min={0} max={12} onChange={(v) => set("overlayBlur", v)} />
        <Toggle label="Clicking the overlay closes the drawer" checked={behavior.closeOnOverlay} onChange={(v) => set("closeOnOverlay", v)} />
      </Card>
      <Card title="Your theme's cart">
        {/* One choice: "Only update the cart count" is what the old "Open the drawer after add to cart" switch did when off
            (2026-12-27). A drawer saved with the switch off shows that option. */}
        <Choice
          label="After add to cart"
          value={behavior.openOnAdd === false ? "none" : (behavior.addMode ?? "drawer")}
          options={[
            { value: "drawer", label: "Open the drawer" },
            { value: "popup", label: "Centred pop-up on desktop (won +11.6% in our tests)" },
            { value: "none", label: "Only update the cart count" },
          ]}
          details="Phones always use the drawer (or the bottom sheet)."
          onChange={(v) => change({ ...design, behavior: { ...behavior, addMode: v as Behavior["addMode"], openOnAdd: true } }, "behavior:addMode")}
        />
        <Toggle
          label="Animate the total in the checkout button"
          checked={behavior.animateTotal}
          details="The total rolls to its new value when the cart changes."
          onChange={(v) => set("animateTotal", v)}
        />
        <Toggle
          label="The cart icon opens this drawer"
          checked={behavior.takeoverIcon}
          details="Instead of your theme's cart drawer or cart page."
          onChange={(v) => set("takeoverIcon", v)}
        />
        <Toggle
          label="Hide the theme's own cart drawer and popup"
          checked={behavior.hideThemeDrawer}
          onChange={(v) => set("hideThemeDrawer", v)}
        />
        <Text
          label="Cart button selector (optional)"
          value={behavior.cartSelector}
          placeholder=".my-cart-button"
          details="Only if your theme's cart icon doesn't open the drawer: its CSS selector."
          onChange={(v) => set("cartSelector", v.trim() || undefined)}
        />
      </Card>
      <Card title="Checkout">
        <Choice
          label="The checkout button goes to"
          value={behavior.checkoutTarget}
          options={[
            { value: "checkout", label: "Checkout" },
            { value: "cart", label: "Cart page" },
          ]}
          onChange={(v) => set("checkoutTarget", v)}
        />
      </Card>
    </s-stack>
  );
}
