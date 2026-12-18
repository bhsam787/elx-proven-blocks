import { useEffect, useRef, useState } from "react";
import { timeAgo } from "../utils/time";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { Link, useFetcher, useLoaderData, useSearchParams } from "react-router";
import { authenticate } from "../shopify.server";
import { shopWithWidgets } from "../services/shop-data.server";
import { sectionPreview, showcaseContext, thumbStage } from "../services/preview.server";
import {
  deleteWidget,
  duplicateWidget,
  getWidget,
  publishWidgets,
  updateWidget,
} from "../services/widgets.server";
import { addToThemeUrl, findSection } from "../sections/catalog";
import { Pager } from "../components/Pager";
import { PreviewFrame } from "../components/PreviewFrame";
import { PageHero } from "../components/PageHero";
import { useActiveBlocks } from "../components/useActiveBlocks";
import { AddToThemeLink, CopyCode } from "../components/WidgetId";
import type { Settings } from "../widgets/registry";
import { describePlacement, hasRules, PLACE_KEY, placeGroups, placementOf } from "../widgets/placement";
import { TagInput } from "../widgets/PlacementPanel";
import { PolarisSelect } from "../widgets/SettingsForm";
import { getAnalyticsSummary } from "../services/analytics.server";

const PER_PAGE = 10;
/** Filter value for "every section" (Polaris selects can't hold an empty value). */
const ANY = "all";
const NO_TAGS = "__none";
type GroupBy = "none" | "page" | "tag";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shop = await shopWithWidgets(session.shop);
  const context = showcaseContext();
  const url = new URL(request.url);
  const tagFilter = url.searchParams.get("tag") || ANY;
  const onFilter = url.searchParams.get("on") || ANY;
  const groupParam = url.searchParams.get("group");
  const groupBy: GroupBy = groupParam === "page" || groupParam === "tag" ? groupParam : "none";

  // Tags and "Shows on" groups of every section (filters list them all).
  const placed = shop.widgets.map((widget) => {
    const place = placementOf(widget.settings as Settings);
    return { widget, place, groups: placeGroups(place, findSection(widget.type)?.page), tags: place.tags ?? [] };
  });
  const allTags = [...new Set(placed.flatMap((item) => item.tags))].sort((a, b) => a.localeCompare(b));
  const allGroups = [...new Set(placed.flatMap((item) => item.groups))].sort((a, b) => a.localeCompare(b));
  const matching = placed.filter(
    (item) =>
      (onFilter === ANY || item.groups.includes(onFilter)) &&
      (tagFilter === ANY || (tagFilter === NO_TAGS ? !item.tags.length : item.tags.includes(tagFilter))),
  );
  // Grouped: one row per section and group (a section with two tags is listed under both).
  const rows =
    groupBy === "none"
      ? matching.map((item) => ({ ...item, group: "" }))
      : matching
          .flatMap((item) => {
            const keys = groupBy === "page" ? item.groups : item.tags.length ? item.tags : ["No tags"];
            return keys.map((group) => ({ ...item, group }));
          })
          .sort((a, b) => (a.group === "No tags" ? 1 : b.group === "No tags" ? -1 : a.group.localeCompare(b.group)));
  const groupCounts = rows.reduce<Record<string, number>>((counts, row) => {
    counts[row.group] = (counts[row.group] ?? 0) + 1;
    return counts;
  }, {});

  // Pagination: render previews only for the current page.
  const total = rows.length;
  const pages = Math.max(1, Math.ceil(total / PER_PAGE));
  const asked = Number(url.searchParams.get("page")) || 1;
  const page = Math.min(pages, Math.max(1, Math.floor(asked)));
  const start = (page - 1) * PER_PAGE;
  const widgets = await Promise.all(
    rows.slice(start, start + PER_PAGE).map(async ({ widget, place, group }) => {
      const section = findSection(widget.type);
      return {
        group,
        tags: place.tags ?? [],
        showsOn: hasRules(place) ? describePlacement(place) : null,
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
    all: shop.widgets.length,
    allTags,
    allGroups,
    groupCounts,
    filters: { tag: tagFilter, on: onFilter, group: groupBy },
  };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const shop = await shopWithWidgets(session.shop);
  const form = await request.formData();
  const id = String(form.get("id") ?? "");
  const intent = form.get("intent");
  if (intent === "tags") {
    // Tags are admin-only: saved, nothing to publish.
    const widget = await getWidget(shop.id, id);
    if (!widget) return { ok: false as const, error: "This section no longer exists." };
    let tags: unknown = [];
    try {
      tags = JSON.parse(String(form.get("tags") ?? "[]"));
    } catch {
      // Bad input: no tags.
    }
    const settings = widget.settings as Settings;
    await updateWidget(shop.id, id, {
      settings: { ...settings, [PLACE_KEY]: { ...placementOf(settings), tags } },
    });
    return { ok: true as const, message: "Tags saved" };
  }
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
  const { widgets, page, pages, total, start, all, allTags, allGroups, groupCounts, filters } = useLoaderData<typeof loader>();
  const [, setParams] = useSearchParams();
  const [tagging, setTagging] = useState<{ id: string; name: string; tags: string[] } | null>(null);
  const tagModal = useRef<HTMLElementTagNameMap["s-modal"]>(null);
  const filtered = filters.tag !== ANY || filters.on !== ANY;
  const setFilter = (key: "tag" | "on" | "group", value: string) =>
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (value === ANY || (key === "group" && value === "none")) next.delete(key);
      else next.set(key, value);
      next.delete("page");
      return next;
    });
  const fetcher = useFetcher<typeof action>();
  const blocks = useActiveBlocks();
  const [deleting, setDeleting] = useState<(typeof widgets)[number] | null>(null);
  const modal = useRef<HTMLElementTagNameMap["s-modal"]>(null);

  useEffect(() => {
    if (fetcher.state !== "idle" || !fetcher.data) return;
    if (fetcher.data.ok) {
      modal.current?.hideOverlay();
      tagModal.current?.hideOverlay();
      shopify.toast.show(fetcher.data.message);
    } else shopify.toast.show(fetcher.data.error, { isError: true });
  }, [fetcher.state, fetcher.data]);

  const submit = (intent: string, id: string) => fetcher.submit({ intent, id }, { method: "post" });

  const table = (group: string, rows: typeof widgets) => (
            <s-section padding="none" accessibilityLabel={group || "Your sections"}>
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
                  {rows.map((widget, index) => {
                    const menuId = `more-${widget.id}-${index}${group ? `-${group.replace(/[^a-z0-9]+/gi, "-")}` : ""}`;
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
                              {(widget.tags.length > 0 || widget.showsOn) && (
                                <div className="pvp-rowmeta">
                                  {widget.tags.map((tag) => (
                                    <s-badge key={tag} icon="hashtag">
                                      {tag}
                                    </s-badge>
                                  ))}
                                  {widget.showsOn && <s-text color="subdued">Shows on: {widget.showsOn}</s-text>}
                                </div>
                              )}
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
                              <s-button
                                icon="hashtag"
                                onClick={() => {
                                  setTagging({ id: widget.id, name: widget.name, tags: widget.tags });
                                  tagModal.current?.showOverlay();
                                }}
                              >
                                Edit tags
                              </s-button>
                              <s-button icon="location" href={`/app/widgets/${widget.id}?tab=place`}>
                                Where it shows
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
  );

  return (
    <s-page heading="My sections">
      <s-button slot="primary-action" variant="primary" href="/app/library">
        Add a section
      </s-button>
      <s-stack gap="base">
        {all === 0 ? (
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
              lead={`${all} proven ${all === 1 ? "section" : "sections"}, ready to sell. Put one on your theme or add your next winner.`}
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
            <s-section heading="Filter and group">
              {(filtered || filters.group !== "none") && (
                <s-button slot="secondary-actions" variant="tertiary" onClick={() => setParams(new URLSearchParams())}>
                  Clear
                </s-button>
              )}
              <div className="pvp-filters">
                <PolarisSelect
                  label="Shows on"
                  value={filters.on}
                  options={[{ value: ANY, label: "Any page" }, ...allGroups.map((group) => ({ value: group, label: group }))]}
                  onValue={(value) => setFilter("on", value)}
                />
                <PolarisSelect
                  label="Tag"
                  value={filters.tag}
                  options={[
                    { value: ANY, label: "All tags" },
                    ...allTags.map((tag) => ({ value: tag, label: tag })),
                    { value: NO_TAGS, label: "No tags" },
                  ]}
                  onValue={(value) => setFilter("tag", value)}
                />
                <PolarisSelect
                  label="Group by"
                  value={filters.group}
                  options={[
                    { value: "none", label: "No grouping" },
                    { value: "page", label: "Where it shows" },
                    { value: "tag", label: "Tag" },
                  ]}
                  onValue={(value) => setFilter("group", value)}
                />
              </div>
              {allTags.length === 0 && (
                <s-text color="subdued">
                  Tip: add tags like “PDP” or “Black Friday” (row menu → Edit tags) to group and filter your sections.
                </s-text>
              )}
            </s-section>
            {total === 0 ? (
              <s-section>
                <s-stack gap="small-200" alignItems="start">
                  <s-text type="strong">No sections match these filters</s-text>
                  <s-button
                    variant="tertiary"
                    onClick={() => setParams(new URLSearchParams())}
                  >
                    Clear filters
                  </s-button>
                </s-stack>
              </s-section>
            ) : (
              groupRuns(widgets).map(({ group, rows }) => (
                <s-stack key={group || "all"} gap="small-200">
                  {group && (
                    <s-heading>
                      {group} <s-text color="subdued">({groupCounts[group] ?? rows.length})</s-text>
                    </s-heading>
                  )}
                  {table(group, rows)}
                </s-stack>
              ))
            )}
            {pages > 1 && total > 0 && <Pager hrefFor={(n) => pageHref(filters, n)} page={page} pages={pages} total={total} start={start} shown={widgets.length} />}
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
      <s-modal id="tag-widget" heading={tagging ? `Tags for “${tagging.name}”` : "Tags"} ref={tagModal}>
        <s-stack gap="base">
          <s-paragraph color="subdued">Your own labels to filter and group sections. Shoppers never see them.</s-paragraph>
          {tagging && (
            <TagInput
              label="Add a tag"
              placeholder="e.g. PDP"
              values={tagging.tags}
              suggestions={allTags}
              onChange={(tags) => setTagging((current) => (current ? { ...current, tags } : current))}
            />
          )}
        </s-stack>
        <s-button
          slot="primary-action"
          variant="primary"
          loading={fetcher.state !== "idle" || undefined}
          onClick={() =>
            tagging && fetcher.submit({ intent: "tags", id: tagging.id, tags: JSON.stringify(tagging.tags) }, { method: "post" })
          }
        >
          Save tags
        </s-button>
        <s-button slot="secondary-actions" commandFor="tag-widget" command="--hide">
          Cancel
        </s-button>
      </s-modal>
    </s-page>
  );
}

/** Consecutive rows of one group (a group can continue on the next page). */
function groupRuns<T extends { group: string }>(rows: T[]) {
  const runs: { group: string; rows: T[] }[] = [];
  for (const row of rows) {
    const last = runs[runs.length - 1];
    if (last && last.group === row.group) last.rows.push(row);
    else runs.push({ group: row.group, rows: [row] });
  }
  return runs;
}

function pageHref(filters: { tag: string; on: string; group: string }, page: number) {
  const params = new URLSearchParams();
  if (filters.on !== ANY) params.set("on", filters.on);
  if (filters.tag !== ANY) params.set("tag", filters.tag);
  if (filters.group !== "none") params.set("group", filters.group);
  if (page > 1) params.set("page", String(page));
  const query = params.toString();
  return query ? `/app/widgets?${query}` : "/app/widgets";
}
