import { useCallback, useEffect, useRef, useState } from "react";
import type { ActionFunctionArgs, HeadersFunction, LinksFunction, LoaderFunctionArgs, ShouldRevalidateFunction } from "react-router";
import { useFetcher, useLoaderData, useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { AppProvider } from "@shopify/shopify-app-react-router/react";
import { authenticate } from "../shopify.server";
import { shopIdOf } from "../services/cart.server";
import { getBundle, saveBundleDraft } from "../services/bundles.server";
import { previewPool, productsByIds } from "../bundles/products.server";
import { referencedIds } from "../bundles/lib";
import { bundleCssVocabulary } from "../bundles/css/vocabulary";
import { BUNDLE_CSS_MAX, BundleCssPanel } from "../bundles/css/BundleCssPanel";
import { PolarisSelect } from "../widgets/SettingsForm";
import appStyles from "../styles/app.css?url";
import studioStyles from "../css/cssEditor.css?url";
import editorStyles from "../styles/p-editor.css?url";
import bundleStyles from "../styles/p-bundles.css?url";

/**
 * Full-screen custom CSS studio for one bundle, opened by the bundle editor in an
 * App Bridge max modal (`src` = this route), like the section and cart studios.
 * Saves into the bundle's draft (`design.customCss`); "Done" saves and posts
 * `elx:bundle-css-done` with the CSS to the opener.
 */
export const links: LinksFunction = () => [
  { rel: "stylesheet", href: appStyles },
  { rel: "stylesheet", href: studioStyles },
  { rel: "stylesheet", href: editorStyles },
  { rel: "stylesheet", href: bundleStyles },
];

export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const shopId = await shopIdOf(session.shop);
  const row = await getBundle(shopId, params.id ?? "");
  if (!row) throw new Response("Bundle not found", { status: 404 });
  const [pool, refs] = await Promise.all([previewPool(admin, session.shop), productsByIds(admin, referencedIds(row.draft))]);
  const product = new URL(request.url).searchParams.get("product") ?? "";
  return {
    apiKey: process.env.SHOPIFY_API_KEY || "",
    bundle: { id: row.id, code: row.code, name: row.name },
    draft: row.draft,
    pool,
    refs,
    product,
    vocabulary: bundleCssVocabulary(),
  };
};

export const action = async ({ request, params }: ActionFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shopId = await shopIdOf(session.shop);
  const css = String((await request.formData()).get("css") ?? "");
  if (css.length > BUNDLE_CSS_MAX) return { ok: false, error: `Custom CSS is too long (${css.length.toLocaleString("en")} of ${BUNDLE_CSS_MAX.toLocaleString("en")} characters).` };
  try {
    const row = await getBundle(shopId, params.id ?? "");
    if (!row) return { ok: false, error: "This bundle no longer exists." };
    const result = await saveBundleDraft(shopId, row.id, { ...row.draft, design: { ...row.draft.design, customCss: css.trim() ? css : undefined } });
    return result.ok ? { ok: true } : { ok: false, error: result.error };
  } catch (error) {
    console.error(`Bundle CSS save failed for ${session.shop}`, error);
    return { ok: false, error: "Couldn't save the CSS. Please try again." };
  }
};

/** Tells the bundle editor (which opened this page in a modal) to close it and take the CSS. */
function notifyDone(bundleId: string, css: string | null) {
  const message = { type: "elx:bundle-css-done", bundleId, css };
  window.parent?.postMessage(message, window.location.origin);
  if (window.opener) window.opener.postMessage(message, window.location.origin);
}

function BundleCssStudio() {
  const data = useLoaderData<typeof loader>();
  const fetcher = useFetcher<typeof action>();
  const initial = data.draft.design.customCss ?? "";
  const [css, setCss] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [device, setDevice] = useState<"desktop" | "phone">("desktop");
  const [closing, setClosing] = useState(false);
  const dirty = css !== saved;
  const busy = fetcher.state !== "idle";
  const catalog = [...data.pool.products, ...data.refs];
  const productId =
    (data.product && catalog.some((product) => product.id === data.product) ? data.product : "") ||
    data.draft.target.productIds.find((id) => catalog.some((product) => product.id === id)) ||
    data.pool.products[0]?.id ||
    "";

  const submitted = useRef(css);
  const save = useCallback(() => {
    submitted.current = css;
    fetcher.submit({ css }, { method: "post" });
  }, [fetcher, css]);

  useEffect(() => {
    if (fetcher.state !== "idle" || !fetcher.data) return;
    if (fetcher.data.ok) {
      setSaved(submitted.current);
      if (closing) notifyDone(data.bundle.id, submitted.current);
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
    if (!dirty) return notifyDone(data.bundle.id, null);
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
            <s-text color="subdued">
              {data.bundle.name} · bundle {data.bundle.code}
            </s-text>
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
                { value: "desktop", label: "Desktop" },
                { value: "phone", label: "Phone" },
              ]}
              onValue={(value) => setDevice(value === "phone" ? "phone" : "desktop")}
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
        <BundleCssPanel
          value={css}
          bundle={data.draft}
          code={data.bundle.code}
          catalog={catalog}
          productId={productId}
          device={device}
          moneyFormat={data.pool.moneyFormat}
          currency={data.pool.currency}
          vocabulary={data.vocabulary}
          onChange={setCss}
        />
      </main>
    </div>
  );
}

export default function BundleCssRoute() {
  const data = useLoaderData<typeof loader>();
  return (
    <AppProvider apiKey={data.apiKey}>
      <BundleCssStudio />
    </AppProvider>
  );
}

export function ErrorBoundary() {
  return boundary.error(useRouteError());
}

export const headers: HeadersFunction = (headersArgs) => boundary.headers(headersArgs);

/** A CSS save doesn't change what this page shows. */
export const shouldRevalidate: ShouldRevalidateFunction = () => false;
