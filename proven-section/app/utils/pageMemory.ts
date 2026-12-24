/**
 * Fast page changes: a page the merchant already opened shows at once with the data of
 * the last visit, and PageMemory (app/components) reads the new data right after.
 * Only for overview pages, which draw straight from their loader data. Editors keep their
 * own copy of what they load, so they always wait for fresh data.
 */
import type { ClientLoaderFunctionArgs, ShouldRevalidateFunction } from "react-router";

const MAX_AGE = 10 * 60_000;
const SHOPIFY_PARAMS = ["index", "embedded", "hmac", "host", "id_token", "locale", "session", "shop", "timestamp", "_routes"];

const pages = new Map<string, { data: unknown; at: number }>();
const shownOld = new Set<string>();

/** The page and its own settings (range, view…), without Shopify's parameters. */
export function pageKey(href: string) {
  const url = new URL(href, window.location.origin);
  SHOPIFY_PARAMS.forEach((name) => url.searchParams.delete(name));
  url.searchParams.sort();
  return `${url.pathname.replace(/\/$/, "")}?${url.searchParams}`;
}

/** Use as a route's clientLoader: `export const clientLoader = rememberPage;` */
export async function rememberPage({ request, serverLoader }: ClientLoaderFunctionArgs): Promise<unknown> {
  const key = pageKey(request.url);
  const known = pages.get(key);
  // While a page change runs, the address is still the old page's. The same address = a refresh.
  if (known && key !== pageKey(window.location.href) && Date.now() - known.at < MAX_AGE) {
    shownOld.add(key);
    return known.data;
  }
  const data = await serverLoader();
  // Slow parts (utils/useSettled) are remembered as their answers, so they show at once too.
  const copy = { ...(data as Record<string, unknown>) };
  for (const [name, part] of Object.entries(copy))
    if (part instanceof Promise) void part.then((value) => (copy[name] = value));
  pages.set(key, { data: copy, at: Date.now() });
  return data;
}

/** True once when the page shows data of an earlier visit: read it again now. */
export const needsRefresh = (key: string) => shownOld.delete(key);

/** Something was saved: every page waits for fresh data the next time. */
export const forgetPages = () => pages.clear();

/** For pages that filter in the browser: a new filter in the address needs no server; a refresh of the same address does. */
export const filtersInBrowser: ShouldRevalidateFunction = ({ currentUrl, nextUrl, formMethod, defaultShouldRevalidate }) =>
  !formMethod && currentUrl.pathname === nextUrl.pathname ? currentUrl.href === nextUrl.href : defaultShouldRevalidate;
