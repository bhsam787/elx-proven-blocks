import { useEffect, useRef, useState } from "react";
import { timeAgo } from "../utils/time";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { Link, useFetcher, useLoaderData } from "react-router";
import { authenticate } from "../shopify.server";
import { shopWithWidgets } from "../services/shop-data.server";
import { sectionPreview, showcaseContext, thumbStage } from "../services/preview.server";
import {
  deleteWidget,
  duplicateWidget,
  publishWidgets,
} from "../services/widgets.server";
import { addToThemeUrl, findSection } from "../sections/catalog";
import { Pager } from "../components/Pager";
import { PreviewFrame } from "../components/PreviewFrame";
import { PageHero } from "../components/PageHero";
import { useActiveBlocks } from "../components/useActiveBlocks";
import { AddToThemeLink, CopyCode } from "../components/WidgetId";
import type { Settings } from "../widgets/registry";
import { getAnalyticsSummary } from "../services/analytics.server";

const PER_PAGE = 10;

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shop = await shopWithWidgets(session.shop);
  const context = showcaseContext();
  // Pagination: render previews only for the current page.
  const total = shop.widgets.length;
  const pages = Math.max(1, Math.ceil(total / PER_PAGE));
  const asked = Number(new URL(request.url).searchParams.get("page")) || 1;
  const page = Math.min(pages, Math.max(1, Math.floor(asked)));
  const start = (page - 1) * PER_PAGE;
  const widgets = await Promise.all(
    shop.widgets.slice(start, start + PER_PAGE).map(async (widget) => {
      const section = findSection(widget.type);
      return {
        id: widget.id,
        code: widget.code,
        name: widget.name,
        type: widget.type,
        typeName: section?.name ?? widget.type,
        updatedAt: widget.updatedAt.toISOString(),
        addUrl: section ? addToThemeUrl(session.shop, process.env.SHOPIFY_API_KEY || "", section) : null,
        thumb: await sectionPreview(widget.type, context, {
          stage: thumbStage(),
          highlight: false,
          settings: widget.settings as Settings,
        }),
      };
    }),
  );
  // Views and orders per widget, last 30 days (none before real data).
  const stats = await getAnalyticsSummary(shop.id, "30d")
    .then((summary) =>
      summary.hasData
        ? Object.fromEntries(
            summary.widgets.map((w) => [w.id, { views: w.totals.views, orders: w.totals.orders }]),
          )
        : {},
    )
    .catch(() => ({}) as Record<string, { views: number; orders: number }>);
  return {
    widgets: widgets.map((widget) => ({ ...widget, stats: stats[widget.id] ?? null })),
    page,
    pages,
    total,
    start,
  };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const shop = await shopWithWidgets(session.shop);
  const form = await request.formData();
  const id = String(form.get("id") ?? "");
  const intent = form.get("intent");
  if (intent === "delete") await deleteWidget(shop.id, id);
  else if (intent === "duplicate") await duplicateWidget(shop.id, id);
  else return { ok: false as const, error: "Unknown action" };
  try {
    await publishWidgets(admin, shop.id);
  } catch (error) {
    console.error(`Publish failed for ${session.shop}`, error);
    return { ok: false as const, error: "Saved, but your store couldn't be updated. Please try again." };
  }
  return {
    ok: true as const,
    message: intent === "delete" ? "Section deleted" : intent === "duplicate" ? "Section duplicated" : "Default updated",
  };
};

export default function Widgets() {
  const { widgets, page, pages, total, start } = useLoaderData<typeof loader>();
  const fetcher = useFetcher<typeof action>();
  const blocks = useActiveBlocks();
  const [deleting, setDeleting] = useState<(typeof widgets)[number] | null>(null);
  const modal = useRef<HTMLElementTagNameMap["s-modal"]>(null);

  useEffect(() => {
    if (fetcher.state !== "idle" || !fetcher.data) return;
    if (fetcher.data.ok) {
      modal.current?.hideOverlay();
      shopify.toast.show(fetcher.data.message);
    } else shopify.toast.show(fetcher.data.error, { isError: true });
  }, [fetcher.state, fetcher.data]);

  const submit = (intent: string, id: string) => fetcher.submit({ intent, id }, { method: "post" });

  return (
    <s-page heading="My sections">
      <s-button slot="primary-action" variant="primary" href="/app/library">
        Add a section
      </s-button>
      <s-stack gap="base">
        {total === 0 ? (
          <PageHero
            id="pv-widgets-title"
            eyebrow="Nothing here yet"
            title={
              <>
                Your first <em>proven winner</em> is a click away
              </>
            }
            lead="Pick a section from the library. We set it up with the defaults that won, you make it yours, then add it to your theme."
            lines={[
              { text: "Let's add your first section! I'll help you every step of the way.", pose: "wave" },
              { text: "Not sure where to start? Trust badges and delivery dates win almost everywhere.", pose: "point" },
            ]}
          >
            <s-button variant="primary" href="/app/library" icon="arrow-right">
              Browse the library
            </s-button>
          </PageHero>
        ) : (
          <>
            <PageHero
              id="pv-widgets-title"
              eyebrow="My sections"
              title={
                <>
                  Your <em>winning lineup</em>
                </>
              }
              lead={`${total} proven ${total === 1 ? "section" : "sections"}, ready to sell. Put one on your theme or add your next winner.`}
              lines={[
                { text: "Click Add to theme and I'll copy the section ID for you!", pose: "point" },
                { text: "One block, many sections: paste a different ID into each block.", pose: "music" },
                { text: "Curious how they do? The Analytics page shows views, orders and revenue.", pose: "flip" },
              ]}
            >
              <s-button variant="primary" href="/app/library" icon="plus">
                Add a section
              </s-button>
              <s-button href="/app/analytics">See analytics</s-button>
            </PageHero>
            <s-banner tone={blocks.state === "ready" && !blocks.onTheme ? "warning" : "info"}>
              {blocks.state === "ready" &&
                (blocks.onTheme ? (
                  <>
                    <strong>The ELX Proven Section block is on your theme.</strong>{" "}
                  </>
                ) : (
                  <>
                    <strong>The ELX Proven Section block isn&apos;t on your live theme yet.</strong>{" "}
                  </>
                ))}
              Every section shows through one theme block, “ELX Proven Section”. Click <strong>Add to theme</strong>: we
              copy the section&apos;s ID and open your theme editor with the block added. Paste the ID into the block and
              save. Add the block once per section you want to show.
            </s-banner>
            <s-section padding="none" accessibilityLabel="Your sections">
              <s-table>
                <s-table-header-row>
                  <s-table-header listSlot="primary">Section</s-table-header>
                  <s-table-header listSlot="inline">Status</s-table-header>
                  <s-table-header listSlot="labeled">Section ID</s-table-header>
                  <s-table-header listSlot="labeled">Last 30 days</s-table-header>
                  <s-table-header listSlot="labeled">Edited</s-table-header>
                  <s-table-header listSlot="secondary">
                    <span className="pm-visually-hidden">Actions</span>
                  </s-table-header>
                </s-table-header-row>
                <s-table-body>
                  {widgets.map((widget) => {
                    const menuId = `more-${widget.id}`;
                    const views = widget.stats?.views ?? 0;
                    return (
                      <s-table-row key={widget.id}>
                        <s-table-cell>
                          <s-stack direction="inline" gap="base" alignItems="center">
                            <Link to={`/app/widgets/${widget.id}`} className="pm-thumb" aria-label={`Edit ${widget.name}`}>
                              {widget.thumb && <PreviewFrame html={widget.thumb} width={560} className="pm-thumb__frame" />}
                            </Link>
                            <s-stack gap="small-500">
                              <s-link href={`/app/widgets/${widget.id}`}>
                                <s-text type="strong">{widget.name}</s-text>
                              </s-link>
                              <s-text color="subdued">{widget.typeName}</s-text>
                            </s-stack>
                          </s-stack>
                        </s-table-cell>
                        <s-table-cell>
                          {views > 0 ? (
                            <s-badge tone="success" icon="eye-check-mark">
                              Live
                            </s-badge>
                          ) : (
                            <s-badge>Not seen yet</s-badge>
                          )}
                        </s-table-cell>
                        <s-table-cell>
                          <CopyCode code={widget.code} />
                        </s-table-cell>
                        <s-table-cell>
                          {widget.stats ? (
                            <s-link href="/app/analytics" accessibilityLabel="Last 30 days in Analytics">
                              {widget.stats.views.toLocaleString("en-US")} {widget.stats.views === 1 ? "view" : "views"} ·{" "}
                              {widget.stats.orders.toLocaleString("en-US")} {widget.stats.orders === 1 ? "order" : "orders"}
                            </s-link>
                          ) : (
                            <s-text color="subdued">No data yet</s-text>
                          )}
                        </s-table-cell>
                        <s-table-cell>
                          <s-text color="subdued">{timeAgo(widget.updatedAt)}</s-text>
                        </s-table-cell>
                        <s-table-cell>
                          <s-stack direction="inline" gap="small-200" alignItems="center" justifyContent="end">
                            {widget.addUrl && <AddToThemeLink code={widget.code} href={widget.addUrl} />}
                            <s-button
                              variant="tertiary"
                              icon="menu-horizontal"
                              commandFor={menuId}
                              accessibilityLabel={`More actions for ${widget.name}`}
                            />
                            <s-menu id={menuId} accessibilityLabel={`Actions for ${widget.name}`}>
                              <s-button icon="edit" href={`/app/widgets/${widget.id}`}>
                                Edit
                              </s-button>
                              <s-button icon="duplicate" onClick={() => submit("duplicate", widget.id)}>
                                Duplicate
                              </s-button>
                              <s-button
                                icon="delete"
                                tone="critical"
                                onClick={() => {
                                  setDeleting(widget);
                                  modal.current?.showOverlay();
                                }}
                              >
                                Delete
                              </s-button>
                            </s-menu>
                          </s-stack>
                        </s-table-cell>
                      </s-table-row>
                    );
                  })}
                </s-table-body>
              </s-table>
            </s-section>
            {pages > 1 && <Pager hrefFor={(n) => (n === 1 ? "/app/widgets" : `/app/widgets?page=${n}`)} page={page} pages={pages} total={total} start={start} shown={widgets.length} />}
          </>
        )}
      </s-stack>

      <s-modal id="delete-widget" heading={deleting ? `Delete “${deleting.name}”?` : "Delete section?"} ref={modal}>
        <s-paragraph>
          ELX Proven Section blocks with the ID {deleting?.code} will show nothing on your store. You can&apos;t undo
          this.
        </s-paragraph>
        <s-button
          slot="primary-action"
          variant="primary"
          tone="critical"
          loading={fetcher.state !== "idle"}
          onClick={() => deleting && submit("delete", deleting.id)}
        >
          Delete section
        </s-button>
        <s-button slot="secondary-actions" commandFor="delete-widget" command="--hide">
          Cancel
        </s-button>
      </s-modal>
    </s-page>
  );
}
