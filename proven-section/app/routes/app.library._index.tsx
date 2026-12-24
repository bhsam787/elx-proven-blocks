import { useEffect, useMemo, useState } from "react";
import type {
  ActionFunctionArgs,
  LoaderFunctionArgs,
  ShouldRevalidateFunction,
} from "react-router";
import { useLoaderData, useSearchParams } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { shopWithWidgets } from "../services/shop-data.server";
import { loadProof } from "../services/store-proof.server";
import { GOALS, goalLabel } from "../sections/catalog";
import { FIT_PAGES, fitPageParam, pagesOf } from "../sections/pages";
import { QUICK_CATEGORIES } from "../sections/categories";
import { matchSection, searchTerms, sectionSearchFields } from "../sections/search";
import { SectionCard } from "../sections/ui";
import { useSavedSections } from "../sections/useSaved";
import { PageHero } from "../components/PageHero";
import {
  BAR_ICONS,
  GOAL_LOOK,
  SegmentBar,
  type BarItem,
} from "../components/SegmentBar";
import { ALL, useFieldValue } from "../components/useFieldValue";

/** Filters live in the URL but the loader ignores them: a filter change needs no server round trip. */
export const shouldRevalidate: ShouldRevalidateFunction = ({
  currentUrl,
  nextUrl,
  formMethod,
  defaultShouldRevalidate,
}) =>
  !formMethod && currentUrl.pathname === nextUrl.pathname
    ? false
    : defaultShouldRevalidate;

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const [shop, proven] = await Promise.all([shopWithWidgets(session.shop), loadProof()]);
  const entries = proven.libraryEntries();
  const inUse: Record<string, number> = {};
  for (const widget of shop.widgets)
    inUse[widget.type] = (inUse[widget.type] ?? 0) + 1;
  return {
    entries,
    inUse,
    saved: shop.saved.map((row) => row.sectionId),
    summary: proven.summary,
  };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const form = await request.formData();
  const sectionId = String(form.get("sectionId") ?? "");
  const shop = await prisma.shop.findUniqueOrThrow({
    where: { shop: session.shop },
  });
  if (form.get("intent") === "toggle-save" && sectionId) {
    // "save" = the state the merchant wants (1/0), so repeated or crossed requests can't flip it twice.
    // Without it (old clients): toggle.
    const want = form.get("save");
    const key = { shopId_sectionId: { shopId: shop.id, sectionId } };
    const on =
      want === "1" || want === "0"
        ? want === "1"
        : !(await prisma.savedSection.findUnique({ where: key }));
    if (on)
      await prisma.savedSection.upsert({
        where: key,
        create: { shopId: shop.id, sectionId },
        update: {},
      });
    else
      await prisma.savedSection.deleteMany({
        where: { shopId: shop.id, sectionId },
      });
    return { ok: true, saved: on };
  }
  return { ok: false };
};

type Sort = "trending" | "lift" | "wins";

/** The two quick lists that share the bar (V2 design). Free plan / In use still work as ?list= links. */
const BAR_LISTS = [
  { id: "trending", label: "Trending", icon: BAR_ICONS.trending },
  { id: "saved", label: "Saved", icon: BAR_ICONS.saved },
];

export default function Library() {
  const { entries, inUse, saved, summary } = useLoaderData<typeof loader>();
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState("");
  // Desktop: the section alone. Mobile: the whole demo page in a phone. Remembered per browser.
  const [view, setView] = useState<"desktop" | "mobile">("desktop");
  useEffect(() => {
    try {
      if (localStorage.getItem("elx:library-view") === "mobile")
        setView("mobile");
    } catch {
      /* storage blocked: keep desktop */
    }
  }, []);
  const chooseView = (next: "desktop" | "mobile") => {
    setView(next);
    try {
      localStorage.setItem("elx:library-view", next);
    } catch {
      /* storage blocked */
    }
  };
  const goal = params.get("goal");
  // Old links used catalog names (?page=Product page); fitPageParam maps them.
  const page = fitPageParam(params.get("page"));
  // Quick lists (trending, free, in-use, saved) share the browse row with the goals: one of them at a time.
  // ?saved=1 is the old link for the Saved list.
  const list =
    params.get("list") ?? (params.get("saved") === "1" ? "saved" : null);
  const sort = (params.get("sort") as Sort) || "trending";

  // The heart flips at once; the server catches up (BUG-005).
  const { savedSet, toggle: toggleSave } = useSavedSections(saved);

  const set = (key: string, value: string | null) => {
    const next = new URLSearchParams(params);
    if (value === null || next.get(key) === value) next.delete(key);
    else next.set(key, value);
    setParams(next, { replace: true, preventScrollReset: true });
  };

  const inList = (entry: (typeof entries)[number], id: string | null) =>
    !id ||
    (id === "trending"
      ? entry.trending
      : id === "free"
        ? entry.tier === "FREE"
        : id === "in-use"
          ? (inUse[entry.id] ?? 0) > 0
          : id === "saved"
            ? savedSet.has(entry.id)
            : true);

  const terms = useMemo(() => searchTerms(query), [query]);
  const shown = useMemo(() => {
    const matches = entries.filter(
      (entry) =>
        (!goal || entry.goal === goal) &&
        (!page || pagesOf(entry).includes(page)) &&
        inList(entry, list) &&
        Boolean(matchSection(sectionSearchFields(entry), terms)),
    );
    return [...matches].sort((a, b) =>
      sort === "lift"
        ? (b.proof.medianLift ?? 0) - (a.proof.medianLift ?? 0)
        : sort === "wins"
          ? b.proof.wins - a.proof.wins
          : b.trendScore - a.trendScore,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entries, goal, page, list, terms, sort, savedSet, inUse]);

  const clearFilters = () => {
    setQuery("");
    const next = new URLSearchParams(params);
    ["goal", "page", "saved", "list", "type"].forEach((key) =>
      next.delete(key),
    );
    setParams(next, { replace: true, preventScrollReset: true });
  };

  const searchRef = useFieldValue<HTMLElementTagNameMap["s-search-field"]>(
    "input",
    query,
    setQuery,
  );
  const pageRef = useFieldValue<HTMLElementTagNameMap["s-select"]>(
    "change",
    page ?? "",
    (value) => set("page", value || null),
  );
  const sortRef = useFieldValue<HTMLElementTagNameMap["s-select"]>(
    "change",
    sort,
    (value) => set("sort", value === "trending" ? null : value),
  );

  const countPage = (id: string) =>
    entries.filter((entry) => pagesOf(entry).includes(id as never)).length;
  const countBy = (key: "goal" | "page", value: string) =>
    entries.filter((entry) => entry[key] === value).length;
  const countList = (id: string) =>
    entries.filter((entry) => inList(entry, id)).length;
  /** Browse row: picking a goal clears the quick list and the other way round. */
  const browse = (key: "goal" | "list", value: string | null) => {
    const next = new URLSearchParams(params);
    ["goal", "list", "saved"].forEach((name) => next.delete(name));
    if (value !== null && params.get(key) !== value) next.set(key, value);
    setParams(next, { replace: true, preventScrollReset: true });
  };
  const barItems: BarItem[] = [
    {
      key: "all",
      label: "All sections",
      count: entries.length,
      color: GOAL_LOOK.all.color,
      path: GOAL_LOOK.all.icon,
      active: !goal && !list,
      onPick: () => browse("goal", null),
    },
    ...GOALS.map((item) => {
      const look = GOAL_LOOK[item] ?? GOAL_LOOK.all;
      return {
        key: `goal:${item}`,
        label: goalLabel(item),
        count: countBy("goal", item),
        color: look.color,
        path: look.icon,
        active: goal === item,
        onPick: () => browse("goal", item),
      };
    }),
    ...BAR_LISTS.map((item) => ({
      key: `list:${item.id}`,
      label: item.label,
      count: countList(item.id),
      color: "#303030",
      path: item.icon,
      active: list === item.id,
      onPick: () => browse("list", item.id),
    })),
  ];
  const heading =
    (goal ? goalLabel(goal) : null) ??
    QUICK_CATEGORIES.find((item) => item.id === list)?.label ??
    "All sections";

  return (
    <s-page heading="Section library" inlineSize="large">
      <s-link slot="breadcrumb-actions" href="/app">
        Home
      </s-link>
      <s-stack gap="base">
        <PageHero
          id="pv-library-title"
          eyebrow="Section library"
          title={
            <>
              Stop guessing. <em>Start with winners.</em>
            </>
          }
          lead={`${entries.length} sections that beat the original in real A/B tests, ${summary.winningTests} wins behind them. Open one to see the proof, then make it yours.`}
          lines={[
            {
              text: "Every section here beat the original in a real A/B test!",
              pose: "celebrate",
            },
            {
              text: "Pick a goal below and I'll show you the sections that win for it.",
              pose: "point",
            },
            {
              text: "Tap the heart to save a section for later.",
              pose: "love",
            },
            {
              text: "Not sure? Sort by Most tests won to start with the safest bets.",
              pose: "radar",
            },
          ]}
        />

        <s-section accessibilityLabel="Filter sections">
          <s-stack gap="base">
            <s-query-container>
              <s-grid
                gridTemplateColumns="@container (inline-size <= 760px) 1fr, 2fr 1fr 1fr"
                gap="small-200"
                alignItems="end"
              >
                <s-search-field
                  label="Search sections"
                  labelAccessibilityVisibility="exclusive"
                  placeholder="Search sections, e.g. reviews, shipping, bundle"
                  value={query}
                  ref={searchRef}
                />
                <s-select
                  label="Page"
                  labelAccessibilityVisibility="exclusive"
                  icon="page"
                  value={page ?? ""}
                  ref={pageRef}
                >
                  <s-option
                    value={ALL}
                  >{`All pages (${entries.length})`}</s-option>
                  {FIT_PAGES.map((item) => (
                    <s-option key={item.id} value={item.id}>
                      {`${item.label} (${countPage(item.id)})`}
                    </s-option>
                  ))}
                </s-select>
                <s-select
                  label="Sort sections"
                  labelAccessibilityVisibility="exclusive"
                  icon="sort"
                  value={sort}
                  ref={sortRef}
                >
                  <s-option value="trending">Sort: Trending</s-option>
                  <s-option value="lift">Sort: Biggest lift</s-option>
                  <s-option value="wins">Sort: Most tests won</s-option>
                </s-select>
              </s-grid>
            </s-query-container>
            <SegmentBar items={barItems} />
            <s-stack
              direction="inline"
              gap="small-200"
              alignItems="center"
              justifyContent="space-between"
            >
              <s-stack direction="inline" gap="small-200" alignItems="center">
                <s-text color="subdued">
                  <s-text type="strong">{heading}</s-text> · Showing{" "}
                  <s-text type="strong">{shown.length}</s-text> of{" "}
                  {entries.length} sections
                </s-text>
                {(goal || page || list || query) && (
                  <s-button variant="tertiary" icon="x" onClick={clearFilters}>
                    Clear filters
                  </s-button>
                )}
              </s-stack>
              <s-stack direction="inline" gap="small-200" alignItems="center">
                <s-button-group gap="none" accessibilityLabel="Preview on">
                  <s-press-button
                    slot="secondary-actions"
                    icon="desktop"
                    pressed={view === "desktop"}
                    onClick={() => chooseView("desktop")}
                  >
                    Desktop
                  </s-press-button>
                  <s-press-button
                    slot="secondary-actions"
                    icon="mobile"
                    pressed={view === "mobile"}
                    onClick={() => chooseView("mobile")}
                  >
                    Mobile
                  </s-press-button>
                </s-button-group>
              </s-stack>
            </s-stack>
          </s-stack>
        </s-section>

        {shown.length ? (
          <div
            className={`pv-grid${view === "desktop" ? " pv-grid--desk" : ""}`}
          >
            {shown.map((entry, index) => (
              <SectionCard
                key={entry.id}
                entry={entry}
                thumb={null}
                index={index}
                inUse={inUse[entry.id] ?? 0}
                device={view}
                terms={terms}
                matchExcerpt={matchSection(sectionSearchFields(entry), terms)?.excerpt ?? null}
                saved={savedSet.has(entry.id)}
                onToggleSave={() => toggleSave(entry.id)}
              />
            ))}
          </div>
        ) : (
          <s-section accessibilityLabel="No results">
            <s-stack gap="base" alignItems="center" padding="large">
              <s-icon type="search" color="subdued" />
              <s-heading>No sections match these filters</s-heading>
              <s-text color="subdued">
                Try another goal or page, or a shorter search.
              </s-text>
              <s-button
                onClick={() => {
                  setQuery("");
                  setParams(new URLSearchParams(), { replace: true });
                }}
              >
                Clear filters
              </s-button>
            </s-stack>
          </s-section>
        )}
      </s-stack>
    </s-page>
  );
}
