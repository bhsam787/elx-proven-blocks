import { useCallback, useEffect, useRef, useState } from "react";
import type { ShouldRevalidateFunction, ActionFunctionArgs, HeadersFunction, LinksFunction, LoaderFunctionArgs } from "react-router";
import { useFetcher, useLoaderData, useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { AppProvider } from "@shopify/shopify-app-react-router/react";
import { authenticate } from "../shopify.server";
import { shopWithWidgets } from "../services/shop-data.server";
import { customCssOf, getWidget, publishWidgets, updateWidget } from "../services/widgets.server";
import { sectionPreview, showcaseContext } from "../services/preview.server";
import { cleanSettings, type Settings } from "../widgets/registry";
import { findSection } from "../sections/catalog";
import { CustomCssPanel, PREVIEW_DEVICES, type PreviewDevice } from "../css/CustomCssPanel";
import { cssVocabulary } from "../css/vocabulary.server";
import { scopeCss } from "../css/scope.server";
import { CUSTOM_CSS_MAX } from "../css/cssTools";
import appStyles from "../styles/app.css?url";
import studioStyles from "../css/cssEditor.css?url";

/**
 * Full-screen custom CSS studio for one section (like Chopi's): opened by the
 * section editor in an App Bridge max modal (`src` route), since a code
 * editor needs its own page.
 */
export const links: LinksFunction = () => [
  { rel: "stylesheet", href: appStyles },
  { rel: "stylesheet", href: studioStyles },
];

export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shop = await shopWithWidgets(session.shop);
  const widget = await getWidget(shop.id, params.widgetId ?? "");
  if (!widget) throw new Response("Section not found", { status: 404 });
  const settings = cleanSettings(widget.type, widget.settings as Settings);
  const vocabulary = cssVocabulary(widget.type);
  const customCss = (await customCssOf([widget.id]))[widget.id] ?? "";
  return {
    apiKey: process.env.SHOPIFY_API_KEY || "",
    widget: { id: widget.id, code: widget.code, name: widget.name, type: widget.type, customCss },
    typeName: findSection(widget.type)?.name ?? widget.type,
    settings,
    vocabulary,
    preview:
      (await sectionPreview(widget.type, showcaseContext(), {
        settings,
        stage: "bare",
        css: scopeCss(customCss, "PREVIEW"),
      })) ?? "",
  };
};

/** Saves the CSS and updates the storefront. */
export const action = async ({ request, params }: ActionFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const shop = await shopWithWidgets(session.shop);
  const css = (await request.formData()).get("css");
  if (typeof css !== "string" || css.length > CUSTOM_CSS_MAX)
    return { ok: false, error: `Custom CSS can be at most ${CUSTOM_CSS_MAX.toLocaleString()} characters.` };
  const updated = await updateWidget(shop.id, params.widgetId ?? "", { customCss: css });
  if (!updated) return { ok: false, error: "This section no longer exists." };
  try {
    await publishWidgets(admin, shop.id);
  } catch (error) {
    console.error(`CSS publish failed for ${session.shop}`, error);
    return { ok: false, error: "Saved, but your store couldn't be updated yet. Save again in a moment." };
  }
  return { ok: true };
};

/** Tells the section editor (which opened this page in a modal) to close it and reload. */
function notifyDone() {
  window.parent?.postMessage({ type: "elx:css-done" }, window.location.origin);
}

function CssStudio() {
  const data = useLoaderData<typeof loader>();
  const fetcher = useFetcher<typeof action>();
  const render = useFetcher<{ html: string | null }>();
  const [css, setCss] = useState(data.widget.customCss);
  const [saved, setSaved] = useState(data.widget.customCss);
  const [device, setDevice] = useState<PreviewDevice>(PREVIEW_DEVICES[2]);
  const [html, setHtml] = useState(data.preview);
  const [closing, setClosing] = useState(false);
  const dirty = css !== saved;
  const busy = fetcher.state !== "idle";

  // The preview follows the CSS shortly after typing stops.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const timer = setTimeout(() => {
      render.submit(JSON.stringify({ type: data.widget.type, settings: data.settings, stage: "bare", css }), {
        method: "post",
        action: "/app/api/preview",
        encType: "application/json",
      });
    }, 250);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [css]);
  useEffect(() => {
    if (render.data?.html) setHtml(render.data.html);
  }, [render.data]);

  // What was sent: typing goes on during the save, and only this is saved.
  const submitted = useRef(css);
  const save = useCallback(() => {
    submitted.current = css;
    fetcher.submit({ css }, { method: "post" });
  }, [fetcher, css]);

  useEffect(() => {
    if (fetcher.state !== "idle" || !fetcher.data) return;
    if (fetcher.data.ok) {
      setSaved(submitted.current);
      if (closing) notifyDone();
      else shopify.toast.show("CSS saved. Your store is up to date.");
    } else {
      setClosing(false);
      shopify.toast.show(fetcher.data.error ?? "Couldn't save", { isError: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetcher.state, fetcher.data]);

  // ⌘S / Ctrl+S saves, like in a code editor.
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
    if (!dirty) return notifyDone();
    setClosing(true);
    save();
  };

  return (
    <div className="pv-csspage pv-studio">
      <header className="pv-csspage__bar">
        <div className="pv-csspage__title">
          <span className="pv-csspage__badge" aria-hidden="true">
            {"{ }"}
          </span>
          <span className="pv-csspage__names">
            <strong>Custom CSS</strong>
            <span>
              {data.widget.name} · {data.widget.code} · styles this section only
            </span>
          </span>
          <span className={`pv-csspage__state${dirty ? " is-dirty" : ""}`}>{dirty ? "Unsaved" : "Saved"}</span>
        </div>
        <div className="pv-csspage__actions">
          <label className="pv-csspage__select">
            <span className="ps-visually-hidden">Preview size</span>
            <select
              value={device.id}
              onChange={(event) => setDevice(PREVIEW_DEVICES.find((item) => item.id === event.target.value) ?? PREVIEW_DEVICES[0])}
            >
              {PREVIEW_DEVICES.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label} ({item.width}px)
                </option>
              ))}
            </select>
          </label>
          <button type="button" className="pv-csspage__btn" disabled={!dirty || busy} onClick={save}>
            {busy && !closing ? "Saving…" : "Save"}
          </button>
          <button type="button" className="pv-csspage__btn pv-csspage__btn--primary" disabled={busy && closing} onClick={done}>
            {busy && closing ? "Saving…" : "Done"}
          </button>
        </div>
      </header>
      <main className="pv-csspage__body">
        <CustomCssPanel
          value={css}
          vocabulary={data.vocabulary}
          root={data.vocabulary.root}
          previewHtml={html}
          device={device}
          updating={render.state !== "idle"}
          onChange={setCss}
        />
      </main>
    </div>
  );
}

export default function CssRoute() {
  const data = useLoaderData<typeof loader>();
  return (
    <AppProvider apiKey={data.apiKey}>
      <CssStudio />
    </AppProvider>
  );
}

export function ErrorBoundary() {
  return boundary.error(useRouteError());
}

export const headers: HeadersFunction = (headersArgs) => boundary.headers(headersArgs);

/** Live preview renders (the preview API) don't change this page's data. */
export const shouldRevalidate: ShouldRevalidateFunction = ({ formAction, defaultShouldRevalidate }) =>
  formAction?.startsWith("/app/api/preview") ? false : defaultShouldRevalidate;
