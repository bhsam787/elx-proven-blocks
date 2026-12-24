import { useEffect } from "react";
import { useFetchers, useLocation, useNavigation, useRevalidator } from "react-router";
import { forgetPages, needsRefresh, pageKey } from "../utils/pageMemory";

/** The pages in the app menu: their code is fetched while the browser is idle. */
const MENU = ["app._index", "app.library._index", "app.popular._index", "app.widgets._index", "app.cart._index", "app.bundles._index", "app.ab-tests", "app.analytics", "app.pricing", "app.help"];
/** What is saved here without a form changes the overview pages too. */
const EDITORS = /^\/app\/(widgets|cart|bundles)\/./;

type Manifest = { routes: Record<string, { module: string; imports?: string[] } | undefined> };

function preloadMenu() {
  const manifest = (window as { __reactRouterManifest?: Manifest }).__reactRouterManifest;
  const files = new Set(MENU.flatMap((id) => {
    const route = manifest?.routes[`routes/${id}`];
    return route ? [route.module, ...(route.imports ?? [])] : [];
  }));
  files.forEach((href) => {
    if (document.querySelector(`link[rel="modulepreload"][href="${href}"]`)) return;
    document.head.append(Object.assign(document.createElement("link"), { rel: "modulepreload", href }));
  });
}

/** Keeps page changes fast (see utils/pageMemory) and shows Shopify's loading bar while one takes a moment. */
export function PageMemory() {
  const location = useLocation();
  const { state, formMethod } = useNavigation();
  const saving = useFetchers().some((fetcher) => fetcher.formMethod && fetcher.formMethod !== "GET");
  const { revalidate } = useRevalidator();
  const saved = saving || (!!formMethod && formMethod !== "GET");

  useEffect(() => {
    if (saved) forgetPages();
    // Also when it ends: a page read meanwhile may still have the old data.
    return () => {
      if (saved) forgetPages();
    };
  }, [saved]);

  useEffect(() => {
    if (EDITORS.test(location.pathname)) forgetPages();
    if (needsRefresh(pageKey(window.location.href))) void revalidate();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per page change
  }, [location.key]);

  const waiting = state !== "idle";
  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => shopify.loading(true), 150);
    return () => {
      clearTimeout(timer);
      shopify.loading(false);
    };
  }, [waiting]);

  useEffect(() => {
    if (!import.meta.env.PROD) return;
    if (!window.requestIdleCallback) {
      const timer = setTimeout(preloadMenu, 3000);
      return () => clearTimeout(timer);
    }
    const id = window.requestIdleCallback(preloadMenu, { timeout: 8000 });
    return () => window.cancelIdleCallback(id);
  }, []);
  return null;
}
