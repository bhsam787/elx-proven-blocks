import { useEffect, useRef, useState } from "react";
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
import { Icon } from "../components/Icon";
import { PageHero } from "../components/PageHero";
import { useActiveBlocks } from "../components/useActiveBlocks";
import { AddToThemeLink, WidgetIdBox } from "../components/WidgetId";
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
          stage: thumbStage(widget.type),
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

function timeAgo(iso: string) {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

/** Page numbers to show: first, last, current ±1, with gaps as null. */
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
      <div className="pv-stack">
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
            <Link to="/app/library" className="pv-pill pv-pill--primary">
              Browse the library <Icon name="arrow" size={16} />
            </Link>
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
              <Link to="/app/library" className="pv-pill pv-pill--primary">
                Add a section <Icon name="plus" size={15} />
              </Link>
              <Link to="/app/analytics" className="pv-pill pv-pill--secondary">
                See analytics
              </Link>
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
            <div className="pv-wlist">
              {widgets.map((widget, index) => {
                return (
                  <article key={widget.id} className="pv-witem" style={{ animationDelay: `${index * 40}ms` }}>
                    <Link to={`/app/widgets/${widget.id}`} className="pv-witem__thumb" aria-label={`Edit ${widget.name}`}>
                      {widget.thumb && <PreviewFrame html={widget.thumb} width={560} className="pv-frame--thumb" />}
                    </Link>
                    <div className="pv-witem__main">
                      <div className="pv-chips">
                        <span className="pv-chip">{widget.typeName}</span>
                      </div>
                      <Link to={`/app/widgets/${widget.id}`} className="pv-witem__name">
                        {widget.name}
                      </Link>
                      <WidgetIdBox code={widget.code} compact />
                      <div className="pv-witem__meta">
                        <span>Edited {timeAgo(widget.updatedAt)}</span>
                        {widget.stats && (
                          <Link to="/app/analytics" className="pv-an-mini" title="Last 30 days">
                            <Icon name="trend" size={13} />
                            {widget.stats.views.toLocaleString("en-US")} views · {widget.stats.orders.toLocaleString("en-US")}{" "}
                            {widget.stats.orders === 1 ? "order" : "orders"}
                          </Link>
                        )}
                      </div>
                    </div>
                    <div className="pv-witem__actions">
                      <Link to={`/app/widgets/${widget.id}`} className="pv-btn pv-btn--sm pv-btn--dark">
                        Edit
                      </Link>
                      {widget.addUrl && (
                        <AddToThemeLink code={widget.code} href={widget.addUrl} className="pv-btn pv-btn--sm" />
                      )}
                      <s-button variant="tertiary" icon="menu-horizontal" commandFor={`more-${widget.id}`} accessibilityLabel="More actions" />
                      <s-popover id={`more-${widget.id}`}>
                        <s-stack gap="none">
                          <s-button variant="tertiary" onClick={() => submit("duplicate", widget.id)}>
                            Duplicate
                          </s-button>
                          <s-button
                            variant="tertiary"
                            tone="critical"
                            onClick={() => {
                              setDeleting(widget);
                              modal.current?.showOverlay();
                            }}
                          >
                            Delete
                          </s-button>
                        </s-stack>
                      </s-popover>
                    </div>
                  </article>
                );
              })}
            </div>
            {pages > 1 && <Pager hrefFor={(n) => (n === 1 ? "/app/widgets" : `/app/widgets?page=${n}`)} page={page} pages={pages} total={total} start={start} shown={widgets.length} />}
          </>
        )}
      </div>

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
