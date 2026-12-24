import { useEffect, useMemo, useRef, useState } from "react";
import { timeAgo } from "../utils/time";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { Link, useFetcher, useLoaderData, useSearchParams } from "react-router";
import { authenticate } from "../shopify.server";
import { shopWithWidgets } from "../services/shop-data.server";
import { sectionPreview, storeContext, thumbStage } from "../services/preview.server";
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
import { EVERYWHERE, sectionDevicesOf, type SectionDevices } from "../services/section-devices.server";
import { DeviceSwitches } from "../components/DeviceSwitches";
import { AddToThemeLink, CopyCode } from "../components/WidgetId";
import type { Settings } from "../widgets/registry";
import { PLACE_KEY, tagsOf } from "../widgets/placement";
import { TagInput } from "../widgets/PlacementPanel";
import { PolarisSelect } from "../widgets/SettingsForm";
import { useFieldValue } from "../components/useFieldValue";
import { getAnalyticsSummary } from "../services/analytics.server";

const PER_PAGE = 10;
/** Filter value for "every section" (Polaris selects can't hold an empty value). */
const ANY = "all";
const NO_TAGS = "__none";
type GroupBy = "none" | "tag";

/** Sort options for My sections (value → label); the first is the default. */
const SORTS = [
  { value: "edited", label: "Last edited" },
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "name", label: "Name A–Z" },
  { value: "name-desc", label: "Name Z–A" },
  { value: "views", label: "Most views (30 days)" },
  { value: "orders", label: "Most orders (30 days)" },
  { value: "type", label: "Section type" },
] as const;
type Sort = (typeof SORTS)[number]["value"];
/** "Checklist 2" before "Checklist 10". */
const natural = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });

type Filters = { q: string; type: string; tag: string; status: string; sort: Sort; group: GroupBy };
/** One of the merchant's sections, as the list needs it (no thumbnail). */
type Item = {
  id: string;
  code: string;
  name: string;
  type: string;
  typeName: string;
  tags: string[];
  createdAt: number;
  updatedAt: string;
  addUrl: string | null;
  stats: { views: number; orders: number } | null;
  devices: SectionDevices;
};

function parseFilters(params: URLSearchParams): Filters & { page: number } {
  const sort = params.get("sort");
  const status = params.get("status");
  return {
    q: (params.get("q") ?? "").trim(),
    type: params.get("type") || ANY,
    tag: params.get("tag") || ANY,
    status: status === "live" || status === "unseen" ? status : ANY,
    sort: SORTS.some((item) => item.value === sort) ? (sort as Sort) : "edited",
    group: params.get("group") === "tag" ? "tag" : "none",
    page: Math.max(1, Math.floor(Number(params.get("page")) || 1)),
  };
}

/**
 * Search, filters, sort, grouping and the page, in one place: the browser runs it on every
 * keystroke (instant, always over ALL sections), the server once for the first thumbnails.
 */
function findRows(items: Item[], filters: Filters, askedPage: number) {
  const words = filters.q.toLowerCase().split(/\s+/).filter(Boolean);
  const matching = items.filter((item) => {
    if (filters.type !== ANY && item.type !== filters.type) return false;
    if (filters.tag !== ANY && (filters.tag === NO_TAGS ? item.tags.length : !item.tags.includes(filters.tag))) return false;
    if (filters.status !== ANY && (filters.status === "live") !== (item.stats?.views ?? 0) > 0) return false;
    if (!words.length) return true;
    const haystack = [item.name, item.code, item.typeName, ...item.tags].join(" ").toLowerCase();
    return words.every((word) => haystack.includes(word));
  });
  const edited = (item: Item) => Date.parse(item.updatedAt);
  matching.sort((a, b) => {
    switch (filters.sort) {
      case "newest":
        return b.createdAt - a.createdAt;
      case "oldest":
        return a.createdAt - b.createdAt;
      case "name":
        return natural(a.name, b.name);
      case "name-desc":
        return natural(b.name, a.name);
      case "views":
        return (b.stats?.views ?? 0) - (a.stats?.views ?? 0) || edited(b) - edited(a);
      case "orders":
        return (b.stats?.orders ?? 0) - (a.stats?.orders ?? 0) || edited(b) - edited(a);
      case "type":
        return a.typeName.localeCompare(b.typeName) || natural(a.name, b.name);
      default:
        return edited(b) - edited(a);
    }
  });
  // Grouped: one row per section and group (a section with two tags is listed under both).
  const rows =
    filters.group === "none"
      ? matching.map((item) => ({ ...item, group: "" }))
      : matching
          .flatMap((item) => (item.tags.length ? item.tags : ["No tags"]).map((group) => ({ ...item, group })))
          // Stable sort: inside a group the chosen sort order stays.
          .sort((a, b) => (a.group === b.group ? 0 : a.group === "No tags" ? 1 : b.group === "No tags" ? -1 : a.group.localeCompare(b.group)));
  const groupCounts = rows.reduce<Record<string, number>>((counts, row) => {
    counts[row.group] = (counts[row.group] ?? 0) + 1;
    return counts;
  }, {});
  const total = rows.length;
  const pages = Math.max(1, Math.ceil(total / PER_PAGE));
  const page = Math.min(pages, askedPage);
  const start = (page - 1) * PER_PAGE;
  return { rows: rows.slice(start, start + PER_PAGE), matched: matching.length, total, pages, page, start, groupCounts };
}

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const shop = await shopWithWidgets(session.shop);
  const { page, ...filters } = parseFilters(new URL(request.url).searchParams);

  // Thumbnails show the merchant's store and live theme, like the editor. Views and orders per
  // widget, last 30 days (none before real data): for the Status filter and sorting.
  const [context, stats, devices] = await Promise.all([
    storeContext(admin, session.shop, { freshTheme: true }),
    getAnalyticsSummary(shop.id, "30d")
      .then((summary) =>
        summary.hasData
          ? Object.fromEntries(summary.widgets.map((w) => [w.id, { views: w.totals.views, orders: w.totals.orders }]))
          : {},
      )
      .catch(() => ({}) as Record<string, { views: number; orders: number }>),
    sectionDevicesOf(shop.id),
  ]);
  const statsOf = (id: string) => (stats as Record<string, { views: number; orders: number }>)[id] ?? null;
  const apiKey = process.env.SHOPIFY_API_KEY || "";

  // Every section, light (no thumbnails): the browser searches, filters, sorts and pages them.
  const items: Item[] = shop.widgets.map((widget) => {
    const section = findSection(widget.type);
    return {
      id: widget.id,
      devices: devices[widget.id] ?? EVERYWHERE,
      code: widget.code,
      name: widget.name,
      type: widget.type,
      typeName: section?.name ?? widget.type,
      tags: tagsOf(widget.settings as Settings),
      createdAt: widget.createdAt.getTime(),
      updatedAt: widget.updatedAt.toISOString(),
      addUrl: section ? addToThemeUrl(session.shop, apiKey, section) : null,
      stats: statsOf(widget.id),
    };
  });
  const allTags = [...new Set(items.flatMap((item) => item.tags))].sort((a, b) => a.localeCompare(b));
  const tagCounts = Object.fromEntries(allTags.map((tag) => [tag, items.filter((item) => item.tags.includes(tag)).length]));
  const typeCounts = items.reduce<Record<string, { name: string; count: number }>>((all, item) => {
    all[item.type] = { name: item.typeName, count: (all[item.type]?.count ?? 0) + 1 };
    return all;
  }, {});
  const types = Object.entries(typeCounts)
    .map(([value, { name, count }]) => ({ value, name, count }))
    .sort((a, b) => a.name.localeCompare(b.name));

  // Thumbnails for the page the merchant opened; other rows load theirs when shown.
  const byId = new Map(shop.widgets.map((widget) => [widget.id, widget]));
  const first = findRows(items, filters, page).rows;
  const thumbs = Object.fromEntries(
    await Promise.all(
      first.map(async (row) => {
        const widget = byId.get(row.id)!;
        const html = await sectionPreview(widget.type, context, {
          stage: thumbStage(),
          highlight: false,
          settings: widget.settings as Settings,
        });
        return [`${row.id}:${row.updatedAt}`, html] as const;
      }),
    ),
  );
  return {
    items,
    thumbs,
    allTags,
    tagCounts,
    untagged: items.filter((item) => !item.tags.length).length,
    types,
    liveCount: items.filter((item) => (item.stats?.views ?? 0) > 0).length,
  };
};

/** Search, filters, sort and pages change only the URL: they never reload the page data. */
export const shouldRevalidate = ({
  formMethod,
  currentUrl,
  nextUrl,
  defaultShouldRevalidate,
}: {
  formMethod?: string;
  currentUrl: URL;
  nextUrl: URL;
  defaultShouldRevalidate: boolean;
}) => (!formMethod && currentUrl.pathname === nextUrl.pathname ? false : defaultShouldRevalidate);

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
      settings: { ...settings, [PLACE_KEY]: { tags } },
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
  const { items, thumbs, allTags, tagCounts, untagged, types, liveCount } = useLoaderData<typeof loader>();
  const [params, setParams] = useSearchParams();
  const [tagging, setTagging] = useState<{ id: string; name: string; tags: string[] } | null>(null);
  const tagModal = useRef<HTMLElementTagNameMap["s-modal"]>(null);
  type FilterKey = "q" | "type" | "tag" | "status" | "sort" | "group";
  const DEFAULTS: Record<FilterKey, string> = { q: "", type: ANY, tag: ANY, status: ANY, sort: "edited", group: "none" };
  const setFilter = (key: FilterKey, value: string) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (!value || value === DEFAULTS[key]) next.delete(key);
        else next.set(key, value);
        next.delete("page");
        return next;
      },
      { replace: key === "q", preventScrollReset: true },
    );
  const { page: urlPage, ...urlFilters } = parseFilters(params);

  // Search box: the list follows every keystroke (in the browser); the URL catches up after a
  // short pause so Back and shared links keep the search. The box follows the URL only when it
  // changed from elsewhere (Back, Clear all).
  const [query, setQuery] = useState(urlFilters.q);
  const sentQuery = useRef(urlFilters.q);
  useEffect(() => {
    if (urlFilters.q === sentQuery.current) return;
    sentQuery.current = urlFilters.q;
    setQuery(urlFilters.q);
  }, [urlFilters.q]);
  useEffect(() => {
    if (query.trim() === sentQuery.current) return;
    const timer = window.setTimeout(() => {
      sentQuery.current = query.trim();
      setFilter("q", query.trim());
    }, 400);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);
  const searchRef = useFieldValue<HTMLElementTagNameMap["s-search-field"]>("input", query, setQuery);
  const filters: Filters = { ...urlFilters, q: query.trim() };
  // A new search always starts on page 1 (the URL's page belongs to the old search).
  const askedPage = filters.q === urlFilters.q ? urlPage : 1;
  const found = useMemo(
    () => findRows(items, filters, askedPage),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [items, filters.q, filters.type, filters.tag, filters.status, filters.sort, filters.group, askedPage],
  );
  const { rows: widgets, page, pages, total, matched, start, groupCounts } = found;
  const all = items.length;
  const filtered = filters.q !== "" || filters.type !== ANY || filters.tag !== ANY || filters.status !== ANY;
  const changed = filtered || filters.sort !== "edited" || filters.group !== "none";
  const clearAll = () => {
    sentQuery.current = "";
    setQuery("");
    setParams(new URLSearchParams(), { preventScrollReset: true });
  };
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
                  <s-table-header listSlot="labeled">Devices</s-table-header>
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
                              <RowThumb id={widget.id} version={widget.updatedAt} initial={thumbs[`${widget.id}:${widget.updatedAt}`]} />
                            </Link>
                            <s-stack gap="small-500">
                              <s-link href={`/app/widgets/${widget.id}`}>
                                <s-text type="strong">{widget.name}</s-text>
                              </s-link>
                              <s-text color="subdued">{widget.typeName}</s-text>
                              {widget.tags.length > 0 && (
                                <div className="pvp-rowmeta">
                                  {widget.tags.map((tag) => (
                                    <s-badge key={tag} icon="hashtag">
                                      {tag}
                                    </s-badge>
                                  ))}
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
                          <DeviceSwitches id={widget.id} name={widget.name} {...widget.devices} compact />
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
            <s-section heading="Find a section">
              {changed && (
                <s-button slot="secondary-actions" variant="tertiary" onClick={clearAll}>
                  Clear all
                </s-button>
              )}
              <s-stack gap="base">
                <div className="pvp-find">
                  <div className="pvp-find__search">
                    <s-search-field
                      label="Search your sections"
                      labelAccessibilityVisibility="exclusive"
                      placeholder="Search by name, section ID, type or tag"
                      value={query}
                      ref={searchRef}
                    />
                  </div>
                  <PolarisSelect
                    label="Sort by"
                    value={filters.sort}
                    options={SORTS.map((item) => ({ value: item.value, label: item.label }))}
                    onValue={(value) => setFilter("sort", value)}
                  />
                </div>
                <div className="pvp-filters">
                  <PolarisSelect
                    label="Section type"
                    value={filters.type}
                    options={[
                      { value: ANY, label: `All types (${all})` },
                      ...types.map((item) => ({ value: item.value, label: `${item.name} (${item.count})` })),
                    ]}
                    onValue={(value) => setFilter("type", value)}
                  />
                  <PolarisSelect
                    label="Status"
                    value={filters.status}
                    options={[
                      { value: ANY, label: `Any status (${all})` },
                      { value: "live", label: `Live, seen in 30 days (${liveCount})` },
                      { value: "unseen", label: `Not seen yet (${all - liveCount})` },
                    ]}
                    onValue={(value) => setFilter("status", value)}
                  />
                  <PolarisSelect
                    label="Tag"
                    value={filters.tag}
                    options={[
                      { value: ANY, label: "All tags" },
                      ...allTags.map((tag) => ({ value: tag, label: `${tag} (${tagCounts[tag] ?? 0})` })),
                      { value: NO_TAGS, label: `No tags (${untagged})` },
                    ]}
                    onValue={(value) => setFilter("tag", value)}
                  />
                  <PolarisSelect
                    label="Group by"
                    value={filters.group}
                    options={[
                      { value: "none", label: "No grouping" },
                      { value: "tag", label: "Tag" },
                    ]}
                    onValue={(value) => setFilter("group", value)}
                  />
                </div>
                <s-text color="subdued">
                  {filtered ? `${matched} of ${all} ${all === 1 ? "section" : "sections"} match` : `${all} ${all === 1 ? "section" : "sections"}`}
                  {` · sorted by ${SORTS.find((item) => item.value === filters.sort)?.label.toLowerCase() ?? "last edited"}`}
                  {allTags.length === 0 && " · Tip: add tags like “PDP” or “Black Friday” (row menu → Edit tags) to group and filter them."}
                </s-text>
              </s-stack>
            </s-section>
            <div className="pvp-results">
            {total === 0 ? (
              <s-section>
                <s-stack gap="small-200" alignItems="start">
                  <s-text type="strong">
                    {filters.q ? `No sections match “${filters.q}”${filtered && (filters.type !== ANY || filters.tag !== ANY || filters.status !== ANY) ? " with these filters" : ""}` : "No sections match these filters"}
                  </s-text>
                  <s-button variant="tertiary" onClick={clearAll}>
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
            </div>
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

function pageHref(filters: Filters, page: number) {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.type !== ANY) params.set("type", filters.type);
  if (filters.tag !== ANY) params.set("tag", filters.tag);
  if (filters.status !== ANY) params.set("status", filters.status);
  if (filters.sort !== "edited") params.set("sort", filters.sort);
  if (filters.group !== "none") params.set("group", filters.group);
  if (page > 1) params.set("page", String(page));
  const query = params.toString();
  return query ? `/app/widgets?${query}` : "/app/widgets";
}

/** Thumbnails loaded so far this session (id:updatedAt → HTML), so paging back is instant. */
const THUMBS = new Map<string, string>();

/** A row's thumbnail: from the page data when it came with it, else fetched once when shown. */
function RowThumb({ id, version, initial }: { id: string; version: string; initial?: string | null }) {
  const key = `${id}:${version}`;
  if (initial && !THUMBS.has(key)) THUMBS.set(key, initial);
  const [html, setHtml] = useState(() => THUMBS.get(key) ?? null);
  useEffect(() => {
    const known = THUMBS.get(key);
    if (known) {
      setHtml(known);
      return;
    }
    setHtml(null);
    let live = true;
    fetch(`/app/api/widget-thumb?id=${encodeURIComponent(id)}`)
      .then((response) => (response.ok ? response.json() : { html: null }))
      .then((data: { html: string | null }) => {
        if (!data.html) return;
        THUMBS.set(key, data.html);
        if (live) setHtml(data.html);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [id, key]);
  return html ? <PreviewFrame html={html} width={560} className="pm-thumb__frame" /> : <span className="pm-thumb__wait" aria-hidden="true" />;
}
