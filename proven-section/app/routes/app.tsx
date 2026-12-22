import type {
  HeadersFunction,
  LinksFunction,
  LoaderFunctionArgs,
} from "react-router";
import { Outlet, useLoaderData, useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { AppProvider } from "@shopify/shopify-app-react-router/react";
import { authenticate } from "../shopify.server";
import { ensureShop } from "../models/shop.server";
import { refreshPublishedOnce } from "../services/widgets.server";
import appStyles from "../styles/app.css?url";
import elxBotStyles from "../components/elx-bot.css?url";
import libraryStyles from "../styles/p-library.css?url";
import sectionClassicStyles from "../styles/p-section-classic.css?url";
import popularStyles from "../styles/p-popular.css?url";
import manageStyles from "../styles/p-manage.css?url";
import analyticsStyles from "../styles/p-analytics.css?url";
import analyticsClassicStyles from "../styles/p-analytics-classic.css?url";
import editorStyles from "../styles/p-editor.css?url";
import cartStyles from "../styles/p-cart.css?url";
import cartGalleryStyles from "../styles/p-cart-gallery.css?url";
import cartChopiStyles from "../styles/p-cart-chopi.css?url";
import bundleStyles from "../styles/p-bundles.css?url";

export const links: LinksFunction = () => [
  { rel: "stylesheet", href: appStyles },
  // ELX, the helper bot: on the home hero and, later, beside previews.
  { rel: "stylesheet", href: elxBotStyles },
  // Polaris restructure: one file per page group, loaded after app.css so they win.
  ...[libraryStyles, sectionClassicStyles, popularStyles, manageStyles, analyticsStyles, analyticsClassicStyles, editorStyles, cartStyles, cartGalleryStyles, cartChopiStyles, bundleStyles].map((href) => ({ rel: "stylesheet", href })),
];

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session, admin } = await authenticate.admin(request);
  await ensureShop(session.shop, admin);
  refreshPublishedOnce(admin, session.shop);
  return { apiKey: process.env.SHOPIFY_API_KEY || "" };
};

// The layout's loader (auth + shop row) only needs to run on the first load:
// child loaders authenticate on their own, so page changes skip a few DB round trips.
export const shouldRevalidate = () => false;

export default function App() {
  const { apiKey } = useLoaderData<typeof loader>();
  return (
    <AppProvider apiKey={apiKey}>
      <s-app-nav>
        <s-link href="/app" {...({ rel: "home" } as object)}>
          Home
        </s-link>
        <s-link href="/app/library">Section library</s-link>
        <s-link href="/app/popular">Popular sections</s-link>
        <s-link href="/app/widgets">My sections</s-link>
        <s-link href="/app/cart">Cart drawer</s-link>
        <s-link href="/app/bundles">Bundles</s-link>
        <s-link href="/app/ab-tests">A/B tests</s-link>
        <s-link href="/app/analytics">Analytics</s-link>
        <s-link href="/app/pricing">Pricing</s-link>
        <s-link href="/app/help">Help</s-link>
      </s-app-nav>
      <Outlet />
    </AppProvider>
  );
}

export function ErrorBoundary() {
  return boundary.error(useRouteError());
}

export const headers: HeadersFunction = (headersArgs) => boundary.headers(headersArgs);
