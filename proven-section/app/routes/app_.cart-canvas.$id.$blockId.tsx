import type { ActionFunctionArgs, HeadersFunction, LinksFunction, LoaderFunctionArgs, ShouldRevalidateFunction } from "react-router";
import { useLoaderData, useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { AppProvider } from "@shopify/shopify-app-react-router/react";
import { authenticate } from "../shopify.server";
import { findCanvas, loadDrawer, saveCanvasBlock } from "../cart/canvas/canvas.server";
import { storeProducts } from "../services/cart.server";
import { CanvasEditor } from "../cart/canvas/CanvasEditor";
import canvasStyles from "../cart/canvas/canvas.css?url";

/**
 * Full-screen canvas editor for one canvas block of a cart drawer. The cart
 * editor opens it in an App Bridge max modal (`src` = this route), so it
 * lives outside the `/app` layout (no nav). Save writes the block into the
 * drawer's draft; "Done" saves and posts `elx:cart-canvas-done` to the
 * opener with the saved block.
 */
export const links: LinksFunction = () => [{ rel: "stylesheet", href: canvasStyles }];

export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const [drawer, store] = await Promise.all([loadDrawer(session.shop, params.id ?? ""), storeProducts(admin, session.shop)]);
  if (!drawer) throw new Response("Cart drawer not found", { status: 404 });
  const found = findCanvas(drawer.draft, params.blockId ?? "");
  return {
    apiKey: process.env.SHOPIFY_API_KEY || "",
    drawer: { id: drawer.id, name: drawer.name },
    block: found?.block ?? null,
    design: drawer.draft,
    currency: store.currency || "USD",
  };
};

export const action = async ({ request, params }: ActionFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const raw = (await request.formData()).get("block");
  let block: unknown;
  try {
    block = JSON.parse(String(raw));
  } catch {
    return { ok: false, error: "This canvas couldn't be read. Reload and try again." };
  }
  if ((block as { id?: string })?.id !== params.blockId) return { ok: false, error: "This canvas doesn't match the page. Reload and try again." };
  try {
    return await saveCanvasBlock(session.shop, params.id ?? "", block);
  } catch (error) {
    console.error(`Cart canvas save failed for ${session.shop}`, error);
    return { ok: false, error: "Couldn't save the canvas. Please try again." };
  }
};

export default function CartCanvasRoute() {
  const data = useLoaderData<typeof loader>();
  return (
    <AppProvider apiKey={data.apiKey}>
      {data.block ? (
        <CanvasEditor drawerId={data.drawer.id} drawerName={data.drawer.name} block={data.block} design={data.design} currency={data.currency} />
      ) : (
        <s-page heading="Canvas not found">
          <s-section>
            <s-stack gap="base">
              <s-banner tone="critical">This canvas is no longer in the drawer. It may have been removed in another tab.</s-banner>
              <s-button
                variant="primary"
                onClick={() => window.parent?.postMessage({ type: "elx:cart-canvas-done", drawerId: data.drawer.id, block: null }, window.location.origin)}
              >
                Close the editor
              </s-button>
            </s-stack>
          </s-section>
        </s-page>
      )}
    </AppProvider>
  );
}

export function ErrorBoundary() {
  return boundary.error(useRouteError());
}

export const headers: HeadersFunction = (headersArgs) => boundary.headers(headersArgs);

/** Saving doesn't change what this page shows (it keeps its own state). */
export const shouldRevalidate: ShouldRevalidateFunction = () => false;
