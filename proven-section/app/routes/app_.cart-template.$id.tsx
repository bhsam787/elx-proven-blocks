/**
 * Template preview, opened from the cart drawer gallery in an App Bridge max
 * modal (`src` = this route; it is not a nav destination). A large showcase
 * (Desktop | Mobile, Filled | Goal reached | Empty) beside the template's
 * details. ← → flip through the templates; the gallery hears about it
 * (`elx:cart-template-view`) so the modal title follows; "Use this template" and
 * Close are here and tell the gallery too (`-use`, `-close`).
 */
import { useEffect, useMemo, useState } from "react";
import type { HeadersFunction, LinksFunction, LoaderFunctionArgs, ShouldRevalidateFunction } from "react-router";
import { useLoaderData, useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { AppProvider } from "@shopify/shopify-app-react-router/react";
import { authenticate } from "../shopify.server";
import { storeProducts } from "../services/cart.server";
import { cartTemplates } from "../cart/design";
import { CartPreview } from "../cart/Preview";
import { BLOCK_META } from "../../packages/cart-core/src/blocks";
import type { Block, CartDesign, FontKey } from "../../packages/cart-core/src/types";
import { firstVertical, goalCart, headlineProof, parseProof, PhoneMock, screenColor, stageStyle, topGoal, type TemplateItem } from "../components/cart-gallery";
import { Segmented } from "../widgets/SettingsForm";
import appStyles from "../styles/app.css?url";
import editorStyles from "../styles/p-editor.css?url";
import cartStyles from "../styles/p-cart.css?url";
import galleryStyles from "../styles/p-cart-gallery.css?url";

export const links: LinksFunction = () => [appStyles, editorStyles, cartStyles, galleryStyles].map((href) => ({ rel: "stylesheet", href }));

export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const filter = new URL(request.url).searchParams.get("filter");
  const store = await storeProducts(admin, session.shop);
  const all: TemplateItem[] = cartTemplates()
    .filter((template) => template.id !== "canvas")
    .map((template) => ({
      id: template.id,
      name: template.name,
      tagline: template.tagline,
      vertical: template.vertical,
      group: template.group === "proven" ? "proven" : "style",
      proven: Array.isArray(template.proven) ? template.proven.filter((line) => typeof line === "string") : [],
      design: template.design,
    }));
  if (!all.some((template) => template.id === params.id)) throw new Response("Template not found", { status: 404 });
  // Flip through the same list the gallery showed.
  const scoped = filter === "proven" || filter === "style" ? all.filter((template) => template.group === filter) : all;
  const templates = scoped.some((template) => template.id === params.id) ? scoped : all;
  return {
    apiKey: process.env.SHOPIFY_API_KEY || "",
    id: params.id ?? "",
    templates,
    currency: store.currency || "USD",
    moneyFormat: store.moneyFormat || undefined,
  };
};

type Device = "desktop" | "phone";
type State = "filled" | "goal" | "empty";

function tellGallery(message: { type: string; id: string }) {
  window.opener?.postMessage(message, window.location.origin);
  if (window.parent && window.parent !== window) window.parent.postMessage(message, window.location.origin);
}

// ---------------------------------------------------------------------------
// Details
// ---------------------------------------------------------------------------

const FONT_NAMES: Record<FontKey, string> = {
  theme: "Your theme's font",
  sans: "System sans",
  serif: "Serif",
  rounded: "Rounded",
  mono: "Monospace",
  display: "Display",
};
const fontName = (key?: FontKey, custom?: string) =>
  custom ? custom.split(",")[0].replace(/["']/g, "").trim() : key ? FONT_NAMES[key] ?? key : "";

function blockRows(blocks: Block[]) {
  return blocks
    .filter((block) => !block.hidden)
    .map((block) => {
      const meta = BLOCK_META[block.type];
      return { id: block.id, icon: meta?.icon ?? "layout-block", label: block.name || meta?.label || block.type };
    });
}

function Inside({ design }: { design: CartDesign }) {
  const zones = [
    { name: "Header", icon: "layout-header", rows: [{ id: "header", icon: "text-title", label: `Title “${design.header.title}”${design.header.count !== "none" ? " with count" : ""}` }] },
    { name: "Body", icon: "layout-section", rows: blockRows(design.body) },
    { name: "Footer", icon: "layout-footer", rows: blockRows(design.footer) },
  ];
  return (
    <div className="pcg-layers">
      {zones.map((zone) =>
        zone.rows.length ? (
          <div key={zone.name} className="pcg-layers__zone">
            <div className="pcg-layers__head">
              <s-text color="subdued">{zone.name}</s-text>
            </div>
            <ul>
              {zone.rows.map((row) => (
                <li key={row.id}>
                  <s-icon type={row.icon as "cart"} size="small" color="subdued" />
                  <span>{row.label}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null,
      )}
    </div>
  );
}

function Look({ design }: { design: CartDesign }) {
  const t = design.tokens;
  const swatches = [
    ["Base", t.background],
    ["Text", t.text],
    ["Accent", t.accent],
    ["Surface", t.surface],
    ["Sale", t.sale],
  ].filter(([, color]) => color);
  const body = fontName(t.font, t.fontCustom);
  const heading = fontName(t.headingFont, t.headingFontCustom);
  const facts = [
    ["Text font", body],
    ...(heading && heading !== body ? [["Headings", heading]] : []),
    ["Corners", `${t.radius}px cards · ${t.buttonRadius}px buttons`],
    ["Density", t.density.charAt(0).toUpperCase() + t.density.slice(1)],
  ];
  return (
    <s-stack gap="base">
      <div className="pcg-swatches">
        {swatches.map(([label, color]) => (
          <div key={label} className="pcg-swatch">
            <span className="pcg-swatch__chip" style={{ background: color }} />
            <span className="pcg-swatch__label">{label}</span>
            <span className="pcg-swatch__hex">{color.toUpperCase()}</span>
          </div>
        ))}
      </div>
      <dl className="pcg-facts">
        {facts.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </s-stack>
  );
}

function Proof({ item }: { item: TemplateItem }) {
  return (
    <ul className="pcg-proof">
      {item.proven.map((line) => {
        const proof = parseProof(line);
        return (
          <li key={line}>
            <span className="pcg-proof__lift">{proof.lift}</span>
            <span className="pcg-proof__what">
              {proof.what}
              {proof.industryFull && <span className="pcg-proof__who">{proof.industryFull}</span>}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

// ---------------------------------------------------------------------------
// Showcase
// ---------------------------------------------------------------------------

function Showcase({ item, device, state, currency, moneyFormat }: { item: TemplateItem; device: Device; state: State; currency: string; moneyFormat?: string }) {
  const cart = useMemo(() => (state === "goal" ? goalCart(item.design, currency) : undefined), [state, item.design, currency]);
  const preview = (
    <CartPreview
      // Not keyed by the cart state: switching Filled / Goal / Empty re-renders in place (no blank frame).
      key={`${item.id}-${device}`}
      design={item.design}
      products={null}
      currency={currency}
      moneyFormat={moneyFormat}
      device={device}
      empty={state === "empty"}
      cart={cart}
      fit="pane"
      fill={device === "desktop"}
      title={`${item.name} cart drawer, ${device === "phone" ? "phone" : "desktop"}`}
    />
  );
  if (device === "phone")
    return (
      <div className="pcg-show__phone">
        <PhoneMock className="is-large" screen={screenColor(item.design)}>{preview}</PhoneMock>
      </div>
    );
  const left = item.design.behavior.side === "left";
  return (
    <div className="pcg-browser">
      <div className="pcg-browser__bar" aria-hidden="true">
        <span className="pcg-browser__dots">
          <i />
          <i />
          <i />
        </span>
        <span className="pcg-browser__url">yourstore.com</span>
      </div>
      <div className={`pcg-browser__screen${left ? " is-left" : ""}`}>
        <div className="pcg-skel" aria-hidden="true">
          <div className="pcg-skel__nav">
            <i className="is-logo" />
            <i />
            <i />
            <i />
            <i className="is-cart" />
          </div>
          <div className="pcg-skel__hero">
            <i className="is-media" />
            <div>
              <i className="is-line is-short" />
              <i className="is-line is-title" />
              <i className="is-line" />
              <i className="is-line" />
              <i className="is-btn" />
            </div>
          </div>
          <div className="pcg-skel__grid">
            <i />
            <i />
            <i />
            <i />
          </div>
        </div>
        <div className="pcg-browser__drawer">{preview}</div>
      </div>
    </div>
  );
}

function TemplatePreview() {
  const data = useLoaderData<typeof loader>();
  const [id, setId] = useState(data.id);
  const [device, setDevice] = useState<Device>("desktop");
  const [state, setState] = useState<State>("filled");
  const index = Math.max(0, data.templates.findIndex((template) => template.id === id));
  const item = data.templates[index];
  const hasGoal = topGoal(item.design) > 0;
  const shownState: State = state === "goal" && !hasGoal ? "filled" : state;
  const count = data.templates.length;
  const go = (step: number) => setId(data.templates[(index + step + count) % count].id);

  useEffect(() => {
    tellGallery({ type: "elx:cart-template-view", id: item.id });
    document.querySelector(".pcg-modal__details")?.scrollTo({ top: 0 });
  }, [item.id]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable]")) return;
      if (event.key === "ArrowRight") go(1);
      else if (event.key === "ArrowLeft") go(-1);
      else return;
      event.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const others = [1, 2, 3].map((step) => data.templates[(index + step) % count]).filter((other, i, list) => other.id !== item.id && list.indexOf(other) === i);
  const proof = item.group === "proven" ? headlineProof(item) : null;
  const hasLifts = item.proven.some((line) => /^[+−-]?\d/.test(line));

  return (
    <div className="pcg-modal">
      <header className="pcg-modal__bar">
        <div className="pcg-modal__nav">
          <s-button icon="chevron-left" variant="tertiary" accessibilityLabel="Previous template" onClick={() => go(-1)}>
            Previous
          </s-button>
          <s-text color="subdued">
            {index + 1} of {count}
          </s-text>
          <s-button icon="chevron-right" variant="tertiary" accessibilityLabel="Next template" onClick={() => go(1)}>
            Next
          </s-button>
          {proof ? <s-badge tone="success">{proof}</s-badge> : <s-badge>{item.group === "proven" ? "Proven layout" : "Style template"}</s-badge>}
        </div>
        <div className="pcg-modal__controls">
          <Segmented
            label="Device"
            value={device}
            onValue={(value) => setDevice(value as Device)}
            options={[
              { value: "desktop", label: "Desktop", icon: "desktop" },
              { value: "phone", label: "Mobile", icon: "mobile" },
            ]}
          />
          <Segmented
            label="Cart state"
            value={shownState}
            onValue={(value) => setState(value as State)}
            options={[
              { value: "filled", label: "Filled cart" },
              ...(hasGoal ? [{ value: "goal", label: "Goal reached" }] : []),
              { value: "empty", label: "Empty cart" },
            ]}
          />
          {/* Our own buttons: the modal's title bar isn't always in view on small screens. */}
          <div className="pcg-modal__actions">
            <s-button variant="primary" onClick={() => tellGallery({ type: "elx:cart-template-use", id: item.id })}>
              Use this template
            </s-button>
            <s-button onClick={() => tellGallery({ type: "elx:cart-template-close", id: item.id })}>Close</s-button>
          </div>
        </div>
      </header>

      <div className="pcg-modal__body">
        <section className={`pcg-show is-${device}`} style={stageStyle(item)} aria-label="Preview">
          <Showcase item={item} device={device} state={shownState} currency={data.currency} moneyFormat={data.moneyFormat} />
          <p className="pcg-show__hint">Try it: change a quantity or open the code row.</p>
        </section>

        <aside className="pcg-modal__details" aria-label="Template details">
          <div className="pcg-detail">
            <span className="pcg-eyebrow">{item.group === "proven" ? "Proven layout" : "Style template"}</span>
            <h1 className="pcg-detail__title">{item.name}</h1>
            <p className="pcg-detail__lead">{item.tagline}</p>
            <div className="pcg-chips">
              <span className="pcg-chips__label">Best for</span>
              {item.vertical
                .split(/\s*·\s*/)
                .filter(Boolean)
                .map((vertical) => (
                  <s-badge key={vertical}>{vertical.charAt(0).toUpperCase() + vertical.slice(1)}</s-badge>
                ))}
            </div>
          </div>

          {item.proven.length > 0 && (
            <div className="pcg-detail">
              <h2 className="pcg-detail__h">{item.group === "proven" ? "Proven results" : hasLifts ? "Built from winning patterns" : "Built in"}</h2>
              <Proof item={item} />
              <p className="pcg-detail__note">From our own A/B tests for clients, by industry. Results vary by store.</p>
            </div>
          )}

          <div className="pcg-detail">
            <h2 className="pcg-detail__h">What&apos;s inside</h2>
            <Inside design={item.design} />
          </div>

          <div className="pcg-detail">
            <h2 className="pcg-detail__h">Look &amp; feel</h2>
            <Look design={item.design} />
          </div>

          <div className="pcg-detail pcg-detail--editable">
            <s-icon type="edit" />
            <p>
              <strong>Everything is editable.</strong> Add, hide and reorder blocks, change every color, font and text, design freely on the canvas or
              write custom CSS.
            </p>
          </div>

          {others.length > 0 && (
            <div className="pcg-detail">
              <h2 className="pcg-detail__h">More templates</h2>
              <div className="pcg-others">
                {others.map((other) => (
                  <button key={other.id} type="button" className="pcg-other" style={stageStyle(other)} onClick={() => setId(other.id)}>
                    <span className="pcg-other__stage">
                      <PhoneMock className="is-mini" screen={screenColor(other.design)}>
                        <CartPreview design={other.design} products={null} currency={data.currency} device="phone" fit="card" lazy title={`${other.name} cart drawer`} />
                      </PhoneMock>
                    </span>
                    <span className="pcg-other__name">{other.name}</span>
                    <span className="pcg-other__line">{firstVertical(other.vertical)}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

export default function CartTemplateRoute() {
  const data = useLoaderData<typeof loader>();
  return (
    <AppProvider apiKey={data.apiKey}>
      <TemplatePreview />
    </AppProvider>
  );
}

export function ErrorBoundary() {
  return boundary.error(useRouteError());
}

export const headers: HeadersFunction = (headersArgs) => boundary.headers(headersArgs);

export const shouldRevalidate: ShouldRevalidateFunction = () => false;
