import { useCallback, useEffect, useRef, useState } from "react";
import type { ActionFunctionArgs, HeadersFunction, LinksFunction, LoaderFunctionArgs, ShouldRevalidateFunction } from "react-router";
import { useFetcher, useLoaderData, useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { AppProvider } from "@shopify/shopify-app-react-router/react";
import { authenticate } from "../shopify.server";
import { loadDrawer, saveDrawerCss } from "../cart/canvas/canvas.server";
import { storeProducts } from "../services/cart.server";
import { cartCssVocabulary } from "../cart/css/vocabulary.server";
import { CartCssPanel, type CartPreviewDevice } from "../cart/css/CartCssPanel";
import { PolarisSelect } from "../widgets/SettingsForm";
import appStyles from "../styles/app.css?url";
import studioStyles from "../css/cssEditor.css?url";
import editorStyles from "../styles/p-editor.css?url";
import cartCssStyles from "../cart/css/cartCss.css?url";

/**
 * Full-screen custom CSS studio for one cart drawer, opened by the cart
 * editor in an App Bridge max modal (`src` = this route). Saves into the
 * drawer's draft (`design.customCss`); "Done" saves and posts
 * `elx:cart-css-done` with the CSS to the opener.
 */
export const links: LinksFunction = () => [
  { rel: "stylesheet", href: appStyles },
  { rel: "stylesheet", href: studioStyles },
  { rel: "stylesheet", href: editorStyles },
  { rel: "stylesheet", href: cartCssStyles },
];

export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const [drawer, store] = await Promise.all([loadDrawer(session.shop, params.id ?? ""), storeProducts(admin, session.shop)]);
  if (!drawer) throw new Response("Cart drawer not found", { status: 404 });
  return {
    apiKey: process.env.SHOPIFY_API_KEY || "",
    drawer: { id: drawer.id, name: drawer.name },
    design: drawer.draft,
    customCss: drawer.draft.customCss ?? "",
    vocabulary: cartCssVocabulary(drawer.draft),
    moneyFormat: store.moneyFormat || undefined,
  };
};

export const action = async ({ request, params }: ActionFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const css = (await request.formData()).get("css");
  try {
    return await saveDrawerCss(session.shop, params.id ?? "", css);
  } catch (error) {
    console.error(`Cart CSS save failed for ${session.shop}`, error);
    return { ok: false, error: "Couldn't save the CSS. Please try again." };
  }
};

/** Tells the cart editor (which opened this page in a modal) to close it and take the CSS. */
function notifyDone(drawerId: string, css: string | null) {
  const message = { type: "elx:cart-css-done", drawerId, css };
  window.parent?.postMessage(message, window.location.origin);
  if (window.opener) window.opener.postMessage(message, window.location.origin);
}

function CartCssStudio() {
  const data = useLoaderData<typeof loader>();
  const fetcher = useFetcher<typeof action>();
  const [css, setCss] = useState(data.customCss);
  const [saved, setSaved] = useState(data.customCss);
  const [device, setDevice] = useState<CartPreviewDevice>("phone");
  const [closing, setClosing] = useState(false);
  const dirty = css !== saved;
  const busy = fetcher.state !== "idle";

  const submitted = useRef(css);
  const save = useCallback(() => {
    submitted.current = css;
    fetcher.submit({ css }, { method: "post" });
  }, [fetcher, css]);

  useEffect(() => {
    if (fetcher.state !== "idle" || !fetcher.data) return;
    if (fetcher.data.ok) {
      setSaved(submitted.current);
      if (closing) notifyDone(data.drawer.id, submitted.current);
      else shopify.toast.show("CSS saved to the draft");
    } else {
      setClosing(false);
      shopify.toast.show(fetcher.data.error ?? "Couldn't save", { isError: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetcher.state, fetcher.data]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        if (dirty && !busy) save();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [dirty, busy, save]);

  const done = () => {
    if (!dirty) return notifyDone(data.drawer.id, null);
    setClosing(true);
    save();
  };

  return (
    <div className="pv-csspage pv-studio">
      <header className="pv-csspage__bar pvc-bar">
        <div className="pvc-bar__title">
          <s-icon type="code" />
          <span className="pvc-bar__names">
            <s-text type="strong">Custom CSS</s-text>
            <s-text color="subdued">{data.drawer.name} · cart drawer</s-text>
          </span>
          <s-badge tone={dirty ? "warning" : "success"}>{dirty ? "Unsaved" : "Saved"}</s-badge>
        </div>
        <s-stack direction="inline" gap="small-200" alignItems="center">
          <div className="pvc-bar__device">
            <PolarisSelect
              label="Preview size"
              hideLabel
              value={device}
              options={[
                { value: "phone", label: "Phone (390 px)" },
                { value: "desktop", label: `Desktop (${Math.min(720, Math.max(300, Math.round(data.design.behavior?.width || 420)))} px)` },
              ]}
              onValue={(value) => setDevice(value === "desktop" ? "desktop" : "phone")}
            />
          </div>
          <s-button disabled={!dirty || busy || undefined} loading={(busy && !closing) || undefined} onClick={save}>
            Save
          </s-button>
          <s-button variant="primary" loading={(busy && closing) || undefined} onClick={done}>
            Done
          </s-button>
        </s-stack>
      </header>
      <main className="pv-csspage__body">
        <CartCssPanel value={css} design={data.design} vocabulary={data.vocabulary} device={device} moneyFormat={data.moneyFormat} onChange={setCss} />
      </main>
    </div>
  );
}

export default function CartCssRoute() {
  const data = useLoaderData<typeof loader>();
  return (
    <AppProvider apiKey={data.apiKey}>
      <CartCssStudio />
    </AppProvider>
  );
}

export function ErrorBoundary() {
  return boundary.error(useRouteError());
}

export const headers: HeadersFunction = (headersArgs) => boundary.headers(headersArgs);

/** A CSS save doesn't change what this page shows. */
export const shouldRevalidate: ShouldRevalidateFunction = () => false;
