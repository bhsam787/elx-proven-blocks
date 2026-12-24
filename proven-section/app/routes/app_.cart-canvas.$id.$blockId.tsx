import type { ActionFunctionArgs, HeadersFunction, LinksFunction, LoaderFunctionArgs, ShouldRevalidateFunction } from "react-router";
import { useLoaderData, useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { AppProvider } from "@shopify/shopify-app-react-router/react";
import { authenticate } from "../shopify.server";
import { allCanvases, loadDrawer, saveCanvasBlocks, type CanvasSaveItem } from "../cart/canvas/canvas.server";
import { storeProducts } from "../services/cart.server";
import { CanvasEditor } from "../cart/canvas/CanvasEditor";
import canvasStyles from "../cart/canvas/canvas.css?url";

/**
 * Full-screen canvas editor for the canvas blocks of a cart drawer (all of
 * them, shown in the drawer with the other blocks around them); it opens at
 * `blockId`, or with a new canvas section on top when `blockId` is "new". The cart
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
  const canvases = allCanvases(drawer.draft);
  const blockId = params.blockId ?? "";
  const startId = blockId === "new" ? "new" : canvases.some((block) => block.id === blockId) ? blockId : null;
  return {
    apiKey: process.env.SHOPIFY_API_KEY || "",
    drawer: { id: drawer.id, name: drawer.name },
    canvases,
    startId,
    design: drawer.draft,
    currency: store.currency || "USD",
    store: { products: store.products, moneyFormat: store.moneyFormat },
  };
};

export const action = async ({ request, params }: ActionFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const raw = (await request.formData()).get("items");
  let items: CanvasSaveItem[];
  try {
    items = JSON.parse(String(raw));
    if (!Array.isArray(items) || !items.length || items.length > 30) throw new Error("bad");
  } catch {
    return { ok: false, error: "The canvas couldn't be read. Reload and try again." };
  }
  try {
    return await saveCanvasBlocks(session.shop, params.id ?? "", items);
  } catch (error) {
    console.error(`Cart canvas save failed for ${session.shop}`, error);
    return { ok: false, error: "Couldn't save the canvas. Please try again." };
  }
};

export default function CartCanvasRoute() {
  const data = useLoaderData<typeof loader>();
  return (
    <AppProvider apiKey={data.apiKey}>
      {data.startId ? (
        <CanvasEditor
          drawerId={data.drawer.id}
          drawerName={data.drawer.name}
          canvases={data.canvases}
          startId={data.startId}
          design={data.design}
          currency={data.currency}
          store={data.store}
        />
      ) : (
        <s-page heading="Canvas not found">
          <s-section>
            <s-stack gap="base">
              <s-banner tone="critical">This canvas is no longer in the drawer. It may have been removed in another tab.</s-banner>
              <s-button
                variant="primary"
                onClick={() => {
                  const message = { type: "elx:cart-canvas-done", drawerId: data.drawer.id, blocks: [] };
                  window.opener?.postMessage(message, window.location.origin);
                  if (window.parent !== window) window.parent.postMessage(message, window.location.origin);
                }}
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
