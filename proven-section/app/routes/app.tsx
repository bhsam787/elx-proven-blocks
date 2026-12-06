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
import appStyles from "../styles/app.css?url";
import elxBotStyles from "../components/elx-bot.css?url";

export const links: LinksFunction = () => [
  { rel: "stylesheet", href: appStyles },
  // ELX, the helper bot: on the home hero and, later, beside previews.
  { rel: "stylesheet", href: elxBotStyles },
];

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session, admin } = await authenticate.admin(request);
  await ensureShop(session.shop, admin);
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
