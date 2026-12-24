import { useCallback, useEffect, useRef, useState } from "react";
import type { ActionFunctionArgs, ClientActionFunctionArgs, HeadersFunction, LinksFunction, LoaderFunctionArgs, ShouldRevalidateFunction } from "react-router";
import { useFetcher, useLoaderData, useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { AppProvider } from "@shopify/shopify-app-react-router/react";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { customCssOf, publishWidgets, updateWidget } from "../services/widgets.server";
import { sectionPreview, storeContext } from "../services/preview.server";
import { cleanSettings, usableTranslations, type Settings } from "../widgets/registry";
import { usePreviewLanguageClicks } from "../components/PreviewLanguage";
import { findSection } from "../sections/catalog";
import { CustomCssPanel, DEFAULT_DEVICE, PREVIEW_DEVICES, deviceLabel, type PreviewDevice } from "../css/CustomCssPanel";
import { cssVocabulary } from "../css/vocabulary.server";
import { CUSTOM_CSS_MAX } from "../css/cssTools";
import appStyles from "../styles/app.css?url";
import studioStyles from "../css/cssEditor.css?url";
import editorStyles from "../styles/p-editor.css?url";
import { PolarisSelect } from "../widgets/polaris";

/**
 * Full-screen custom CSS studio for one section (like Chopi's): opened by the
 * section editor in an App Bridge max modal (`src` route), since a code
 * editor needs its own page.
 */
export const links: LinksFunction = () => [
  { rel: "stylesheet", href: appStyles },
  { rel: "stylesheet", href: studioStyles },
  { rel: "stylesheet", href: editorStyles },
];

export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  // The widget (scoped to this shop), its CSS and the store, side by side: the studio opens faster.
  const id = params.widgetId ?? "";
  const [widget, cssById, context] = await Promise.all([
    prisma.widget.findFirst({ where: { id, shop: { shop: session.shop } } }),
    customCssOf([id]),
    storeContext(admin, session.shop),
  ]);
  if (!widget) throw new Response("Section not found", { status: 404 });
  const settings = cleanSettings(widget.type, widget.settings as Settings);
  const vocabulary = cssVocabulary(widget.type);
  const customCss = cssById[widget.id] ?? "";
  return {
    apiKey: process.env.SHOPIFY_API_KEY || "",
    widget: { id: widget.id, code: widget.code, name: widget.name, type: widget.type, customCss },
    typeName: findSection(widget.type)?.name ?? widget.type,
    settings,
    /** Usable translations: the preview header's language switcher shows them. */
    translations: usableTranslations(widget.type, settings, widget.translations),
    vocabulary,
    preview:
      (await sectionPreview(widget.type, context, {
        settings,
        // On a real page, like the store (picking still only takes the section's parts).
        interactive: true,
        locale: "",
      })) ?? "",
  };
};

/** Saves the CSS and updates the storefront. */
export const action = async ({ request, params }: ActionFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const shop = await prisma.shop.findUniqueOrThrow({ where: { shop: session.shop }, select: { id: true } });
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

/** A lost connection becomes a message: an error thrown here would replace the studio and lose the CSS. */
export const clientAction = async ({ serverAction }: ClientActionFunctionArgs) => {
  try {
    return await serverAction<typeof action>();
  } catch (error) {
    if (error instanceof Response) throw error;
    return { ok: false, error: "Couldn't save. Check your connection and try again." };
  }
};

/** Tells the section editor (which opened this page in a modal) to close it and reload. */
function notifyDone() {
  const message = { type: "elx:css-done" };
  window.opener?.postMessage(message, window.location.origin);
  if (window.parent !== window) window.parent.postMessage(message, window.location.origin);
}

function CssStudio() {
  const data = useLoaderData<typeof loader>();
  const fetcher = useFetcher<typeof clientAction>();
  const [css, setCss] = useState(data.widget.customCss);
  const [saved, setSaved] = useState(data.widget.customCss);
  // A phone by default (Chopi's studio); bigger screens are in the list too.
  const [device, setDevice] = useState<PreviewDevice>(DEFAULT_DEVICE);
  const [closing, setClosing] = useState(false);
  const dirty = css !== saved;
  const busy = fetcher.state !== "idle";

  // The language switcher in the preview's store header.
  const translated = useFetcher<{ html: string | null }>();
  usePreviewLanguageClicks((locale) => {
    const settings = { ...data.settings, ...data.translations[locale] } as Settings;
    translated.submit(JSON.stringify({ type: data.widget.type, settings, source: "store", locale }), { method: "post", action: "/app/api/preview", encType: "application/json" });
  });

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
      <header className="pv-csspage__bar pvc-bar">
        <div className="pvc-bar__title">
          <s-icon type="code" />
          <span className="pvc-bar__names">
            <s-text type="strong">Custom CSS</s-text>
            <s-text color="subdued">
              {data.widget.name} · {data.widget.code} · styles this section only
            </s-text>
          </span>
          <s-badge tone={dirty ? "warning" : "success"}>{dirty ? "Unsaved" : "Saved"}</s-badge>
        </div>
        <s-stack direction="inline" gap="small-200" alignItems="center">
          <div className="pvc-bar__device">
            <PolarisSelect
              label="Preview size"
              hideLabel
              value={device.id}
              options={PREVIEW_DEVICES.map((item) => ({ value: item.id, label: deviceLabel(item) }))}
              onValue={(id) => setDevice(PREVIEW_DEVICES.find((item) => item.id === id) ?? DEFAULT_DEVICE)}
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
        <CustomCssPanel
          value={css}
          vocabulary={data.vocabulary}
          root={data.vocabulary.root}
          previewHtml={translated.data?.html ?? data.preview}
          device={device}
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

/** A CSS save doesn't change what this page shows. */
export const shouldRevalidate: ShouldRevalidateFunction = () => false;
