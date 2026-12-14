import { useEffect, useMemo, useState } from "react";
import type { ActionFunctionArgs, LoaderFunctionArgs, ShouldRevalidateFunction } from "react-router";
import { useFetcher, useLoaderData, useSearchParams } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { shopWithWidgets } from "../services/shop-data.server";
import { libraryEntries, SUMMARY } from "../sections/proof";
import { GOALS, PAGES } from "../sections/catalog";
import { SectionCard } from "../sections/ui";
import { PageHero } from "../components/PageHero";
import { ALL, useFieldValue } from "../components/useFieldValue";

/** Filters live in the URL but the loader ignores them: a filter change needs no server round trip. */
export const shouldRevalidate: ShouldRevalidateFunction = ({ currentUrl, nextUrl, formMethod, defaultShouldRevalidate }) =>
  !formMethod && currentUrl.pathname === nextUrl.pathname ? false : defaultShouldRevalidate;

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shop = await shopWithWidgets(session.shop);
  const entries = libraryEntries();
  const inUse: Record<string, number> = {};
  for (const widget of shop.widgets) inUse[widget.type] = (inUse[widget.type] ?? 0) + 1;
  return {
    entries,
    inUse,
    saved: shop.saved.map((row) => row.sectionId),
    summary: SUMMARY,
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
    const existing = await prisma.savedSection.findUnique({
      where: { shopId_sectionId: { shopId: shop.id, sectionId } },
    });
    if (existing) await prisma.savedSection.delete({ where: { id: existing.id } });
    else
      await prisma.savedSection.create({
        data: { shopId: shop.id, sectionId },
      });
    return { ok: true, saved: !existing };
  }
  return { ok: false };
};

type Sort = "trending" | "lift" | "wins";


export default function Library() {
  const { entries, inUse, saved, summary } = useLoaderData<typeof loader>();
  const [params, setParams] = useSearchParams();
  const fetcher = useFetcher<typeof action>();
  const [query, setQuery] = useState("");
  // Desktop: the section alone. Mobile: the whole demo page in a phone. Remembered per browser.
  const [view, setView] = useState<"desktop" | "mobile">("desktop");
  useEffect(() => {
    try {
      if (localStorage.getItem("elx:library-view") === "mobile") setView("mobile");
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
  const page = params.get("page");
  const onlySaved = params.get("saved") === "1";
  const sort = (params.get("sort") as Sort) || "trending";

  // Optimistic: the heart flips before the server answers.
  const pendingId = fetcher.formData?.get("sectionId");
  const savedSet = new Set(saved);
  if (pendingId) {
    if (savedSet.has(String(pendingId))) savedSet.delete(String(pendingId));
    else savedSet.add(String(pendingId));
  }

  const set = (key: string, value: string | null) => {
    const next = new URLSearchParams(params);
    if (value === null || next.get(key) === value) next.delete(key);
    else next.set(key, value);
    setParams(next, { replace: true, preventScrollReset: true });
  };

  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const list = entries.filter(
      (entry) =>
        (!goal || entry.goal === goal) &&
        (!page || entry.page === page) &&
        (!onlySaved || savedSet.has(entry.id)) &&
        (!needle || `${entry.name} ${entry.tagline} ${entry.pitch} ${entry.principle}`.toLowerCase().includes(needle)),
    );
    return [...list].sort((a, b) =>
      sort === "lift"
        ? (b.proof.medianLift ?? 0) - (a.proof.medianLift ?? 0)
        : sort === "wins"
          ? b.proof.wins - a.proof.wins
          : b.trendScore - a.trendScore,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entries, goal, page, onlySaved, query, sort, saved, pendingId]);

  const clearFilters = () => {
    setQuery("");
    const next = new URLSearchParams(params);
    ["goal", "page", "saved"].forEach((key) => next.delete(key));
    setParams(next, { replace: true, preventScrollReset: true });
  };

  const searchRef = useFieldValue<HTMLElementTagNameMap["s-search-field"]>("input", query, setQuery);
  const goalRef = useFieldValue<HTMLElementTagNameMap["s-select"]>("change", goal ?? "", (value) =>
    set("goal", value || null),
  );
  const pageRef = useFieldValue<HTMLElementTagNameMap["s-select"]>("change", page ?? "", (value) =>
    set("page", value || null),
  );
  const sortRef = useFieldValue<HTMLElementTagNameMap["s-select"]>("change", sort, (value) =>
    set("sort", value === "trending" ? null : value),
  );

  const countBy = (key: "goal" | "page", value: string) => entries.filter((entry) => entry[key] === value).length;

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
                gridTemplateColumns="@container (inline-size <= 640px) 1fr, 2fr 1fr 1fr 1fr"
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
                <s-select label="Goal" labelAccessibilityVisibility="exclusive" value={goal ?? ""} ref={goalRef}>
                  <s-option value={ALL}>All goals ({entries.length})</s-option>
                  {GOALS.map((item) => (
                    <s-option key={item} value={item}>
                      {`${item} (${countBy("goal", item)})`}
                    </s-option>
                  ))}
                </s-select>
                <s-select label="Page" labelAccessibilityVisibility="exclusive" value={page ?? ""} ref={pageRef}>
                  <s-option value={ALL}>All pages</s-option>
                  {PAGES.map((item) => (
                    <s-option key={item} value={item}>
                      {`${item} (${countBy("page", item)})`}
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
            <s-stack direction="inline" gap="small-200" alignItems="center" justifyContent="space-between">
              <s-stack direction="inline" gap="small-200" alignItems="center">
                <s-text color="subdued">
                  Showing <s-text type="strong">{shown.length}</s-text> of {entries.length} sections
                </s-text>
                {(goal || page || onlySaved || query) && (
                  <s-button variant="tertiary" icon="x" onClick={clearFilters}>
                    Clear filters
                  </s-button>
                )}
              </s-stack>
              <s-stack direction="inline" gap="small-200" alignItems="center">
                <s-press-button
                  icon="heart"
                  pressed={onlySaved}
                  onClick={() => set("saved", "1")}
                  accessibilityLabel={`Saved sections only (${saved.length})`}
                >
                  Saved ({saved.length})
                </s-press-button>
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
          <div className={`pv-grid${view === "desktop" ? " pv-grid--desk" : ""}`}>
            {shown.map((entry, index) => (
              <SectionCard
                key={entry.id}
                entry={entry}
                thumb={null}
                index={index}
                inUse={inUse[entry.id] ?? 0}
                device={view}
                saved={savedSet.has(entry.id)}
                onToggleSave={() => fetcher.submit({ intent: "toggle-save", sectionId: entry.id }, { method: "post" })}
              />
            ))}
          </div>
        ) : (
          <s-section accessibilityLabel="No results">
            <s-stack gap="base" alignItems="center" padding="large">
              <s-icon type="search" color="subdued" />
              <s-heading>No sections match these filters</s-heading>
              <s-text color="subdued">Try another goal or page, or a shorter search.</s-text>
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
