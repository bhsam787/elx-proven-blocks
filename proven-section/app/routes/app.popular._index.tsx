import { useEffect, useMemo, useState } from "react";
import type { ActionFunctionArgs, LoaderFunctionArgs, ShouldRevalidateFunction } from "react-router";
import { useLoaderData, useSearchParams } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { shopWithWidgets } from "../services/shop-data.server";
import {
  LEVEL_LABEL,
  LEVEL_NOTE,
  popularEntries,
  type EvidenceLevel,
} from "../sections/research";
import { GOALS, goalLabel } from "../sections/catalog";
import { FIT_PAGES, fitPageParam, pagesOf } from "../sections/pages";
import { loadProof } from "../services/store-proof.server";
import { matchSection, searchTerms, sectionSearchFields } from "../sections/search";
import { LevelChip, SectionCard } from "../sections/ui";
import { useSavedSections } from "../sections/useSaved";
import {
  BAR_ICONS,
  GOAL_LOOK,
  SegmentBar,
  type BarItem,
} from "../components/SegmentBar";
import { SearchField, SelectField } from "../sections/popular-ui";
import { PageHero } from "../components/PageHero";

/** Filters live in the URL but the loader ignores them: a filter change needs no server round trip. */
export const shouldRevalidate: ShouldRevalidateFunction = ({ currentUrl, nextUrl, formMethod, defaultShouldRevalidate }) =>
  !formMethod && currentUrl.pathname === nextUrl.pathname ? false : defaultShouldRevalidate;

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const [shop, proven] = await Promise.all([shopWithWidgets(session.shop), loadProof()]);
  const entries = popularEntries().map((entry) => ({ ...entry, storeWins: proven.proofFor(entry.id).storeWins }));
  const inUse: Record<string, number> = {};
  for (const widget of shop.widgets)
    inUse[widget.type] = (inUse[widget.type] ?? 0) + 1;
  const ids = new Set(entries.map((entry) => entry.id));
  return {
    entries,
    inUse,
    saved: shop.saved.map((row) => row.sectionId).filter((id) => ids.has(id)),
    winningTests: proven.summary.winningTests,
    stores: proven.summary.stores,
  };
};

// Same as the library: the heart saves a section for later.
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

type Sort = "popular" | "evidence";

const LEVELS: EvidenceLevel[] = ["research", "insight", "popular"];
const LEVEL_RANK: Record<EvidenceLevel, number> = {
  research: 0,
  insight: 1,
  popular: 2,
};

/** "79,000+" → 79000; words like "Many" sort last. */
function adds(stat: string) {
  return /^[\d,]+\+?$/.test(stat) ? Number(stat.replace(/[^\d]/g, "")) : 0;
}

export default function PopularSections() {
  const { entries, inUse, saved, winningTests, stores } =
    useLoaderData<typeof loader>();
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState("");
  // Desktop / Mobile previews, shared with the library (one remembered choice).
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
  const page = fitPageParam(params.get("page"));
  const level = params.get("level") as EvidenceLevel | null;
  const onlySaved = params.get("saved") === "1";
  const sort = (params.get("sort") as Sort) || "popular";

  // The heart flips at once; the server catches up (BUG-005).
  const { savedSet, toggle: toggleSave } = useSavedSections(saved);

  /** Sets a filter to exactly this value (selects), unlike `set`, which toggles. */
  const setOnly = (key: string, value: string | null) => {
    const next = new URLSearchParams(params);
    if (value === null) next.delete(key);
    else next.set(key, value);
    setParams(next, { replace: true, preventScrollReset: true });
  };

  const set = (key: string, value: string | null) => {
    const next = new URLSearchParams(params);
    if (value === null || next.get(key) === value) next.delete(key);
    else next.set(key, value);
    setParams(next, { replace: true, preventScrollReset: true });
  };

  const terms = useMemo(() => searchTerms(query), [query]);
  const shown = useMemo(() => {
    const list = entries.filter(
      (entry) =>
        (!goal || entry.goal === goal) &&
        (!page || pagesOf(entry).includes(page)) &&
        (!level || entry.research.level === level) &&
        (!onlySaved || savedSet.has(entry.id)) &&
        Boolean(matchSection(sectionSearchFields(entry), terms)),
    );
    const byAdds = (a: (typeof list)[number], b: (typeof list)[number]) =>
      adds(b.research.popularity.stat) - adds(a.research.popularity.stat);
    return [...list].sort((a, b) =>
      sort === "evidence"
        ? LEVEL_RANK[a.research.level] - LEVEL_RANK[b.research.level] ||
          byAdds(a, b)
        : byAdds(a, b) ||
          LEVEL_RANK[a.research.level] - LEVEL_RANK[b.research.level],
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entries, goal, page, level, onlySaved, terms, sort, savedSet]);

  const countBy = (key: "goal" | "page", value: string) =>
    entries.filter((entry) => entry[key] === value).length;
  const countLevel = (value: EvidenceLevel) =>
    entries.filter((entry) => entry.research.level === value).length;

  /** Goal bar: one item at a time; a goal clears Saved and the other way round (same as the library). */
  const browse = (key: "goal" | "saved", value: string | null) => {
    const next = new URLSearchParams(params);
    ["goal", "saved"].forEach((name) => next.delete(name));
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
      active: !goal && !onlySaved,
      onPick: () => browse("goal", null),
    },
    ...GOALS.filter((item) => countBy("goal", item) > 0).map((item) => {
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
    {
      key: "list:saved",
      label: "Saved",
      count: savedSet.size,
      color: "#303030",
      path: BAR_ICONS.saved,
      active: onlySaved,
      onPick: () => browse("saved", "1"),
    },
  ];
  const heading = goal
    ? goalLabel(goal)
    : onlySaved
      ? "Saved"
      : level
        ? LEVEL_LABEL[level]
        : "All sections";

  return (
    <s-page heading="Popular sections" inlineSize="large">
      <s-link slot="breadcrumb-actions" href="/app">
        Home
      </s-link>
      <s-stack gap="base">
        <PageHero
          id="pv-popular-title"
          eyebrow="Popular sections"
          title={
            <>
              The sections everyone adds. <em>Built smarter.</em>
            </>
          }
          lead={`${entries.length} merchant favourites from the biggest Shopify section stores, rebuilt with research-minded defaults, deep customization and honest labels about the evidence.`}
          lines={[
            {
              text: "These are the sections merchants add most. I rebuilt each one the way research says it works best!",
              pose: "celebrate",
            },
            {
              text: "Look for “Backed by research”: those come with independent studies, sources linked.",
              pose: "point",
            },
            {
              text: stores
                ? `${winningTests} winning A/B tests are behind this app, almost all of them in the Section library. These are the popular extras.`
                : `Our ${winningTests} winning A/B tests live in the Section library. These are the popular extras.`,
              pose: "radar",
            },
            {
              text: "Every section here has its own settings, Design tab and custom CSS, just like the proven ones.",
              pose: "love",
            },
          ]}
        />

        <s-section heading="How we label the evidence" padding="base">
          <s-query-container>
            <s-grid
              gridTemplateColumns="@container (inline-size <= 640px) 1fr, 1fr 1fr 1fr"
              gap="base"
            >
              {LEVELS.map((item) => (
                <s-clickable
                  key={item}
                  onClick={() => set("level", item)}
                  border="base"
                  borderRadius="base"
                  padding="base"
                  background={level === item ? "subdued" : "base"}
                  accessibilityLabel={`${LEVEL_LABEL[item]}: ${level === item ? "showing only these, click to show all" : "show only these"}`}
                >
                  <s-stack gap="small-200">
                    <s-stack
                      direction="inline"
                      gap="small-200"
                      alignItems="center"
                      justifyContent="space-between"
                    >
                      <LevelChip level={item} />
                      {level === item && (
                        <s-icon type="check" color="subdued" size="small" />
                      )}
                    </s-stack>
                    <s-text>{LEVEL_NOTE[item]}</s-text>
                    <s-text color="subdued">{countLevel(item)} sections</s-text>
                  </s-stack>
                </s-clickable>
              ))}
            </s-grid>
          </s-query-container>
          <s-box paddingBlockStart="base">
            <s-grid
              gridTemplateColumns="auto 1fr"
              gap="small-200"
              alignItems="center"
            >
              <s-icon type="shield-check-mark" color="subdued" size="small" />
              <s-text color="subdued">
                Research here is public and linked. It’s never added to our own
                A/B test results.
              </s-text>
            </s-grid>
          </s-box>
        </s-section>

        <s-section padding="base" accessibilityLabel="Filter sections">
          <s-stack gap="base">
            <s-query-container>
              <s-grid
                gridTemplateColumns="@container (inline-size <= 760px) 1fr, 2fr 1fr 1fr 1fr"
                gap="small-200"
                alignItems="end"
              >
                <SearchField value={query} onValue={setQuery} />
                <SelectField
                  label="Page"
                  value={page ?? ""}
                  onValue={(value) => setOnly("page", value || null)}
                  options={[
                    { value: "", label: `All pages (${entries.length})` },
                    ...FIT_PAGES.map((item) => ({
                      id: item.id,
                      label: item.label,
                      count: entries.filter((entry) =>
                        pagesOf(entry).includes(item.id),
                      ).length,
                    }))
                      .filter((item) => item.count > 0)
                      .map((item) => ({
                        value: item.id,
                        label: `${item.label} (${item.count})`,
                      })),
                  ]}
                />
                <SelectField
                  label="Evidence"
                  value={level ?? ""}
                  onValue={(value) => setOnly("level", value || null)}
                  options={[
                    { value: "", label: "All evidence" },
                    ...LEVELS.map((item) => ({
                      value: item,
                      label: `${LEVEL_LABEL[item]} (${countLevel(item)})`,
                    })),
                  ]}
                />
                <SelectField
                  label="Sort"
                  value={sort}
                  onValue={(value) =>
                    setOnly("sort", value === "popular" ? null : value)
                  }
                  options={[
                    { value: "popular", label: "Sort: Most popular" },
                    { value: "evidence", label: "Sort: Strongest evidence" },
                  ]}
                />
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
                {(goal || page || level || onlySaved || query) && (
                  <s-button
                    variant="tertiary"
                    icon="x"
                    onClick={() => {
                      setQuery("");
                      const next = new URLSearchParams(params);
                      ["goal", "page", "level", "saved"].forEach((key) =>
                        next.delete(key),
                      );
                      setParams(next, {
                        replace: true,
                        preventScrollReset: true,
                      });
                    }}
                  >
                    Clear filters
                  </s-button>
                )}
              </s-stack>
              <s-button-group gap="none" accessibilityLabel="Preview on">
                {(["desktop", "mobile"] as const).map((item) => (
                  <s-press-button
                    key={item}
                    slot="secondary-actions"
                    icon={item === "desktop" ? "desktop" : "mobile"}
                    pressed={view === item || undefined}
                    onClick={() => chooseView(item)}
                  >
                    {item === "desktop" ? "Desktop" : "Mobile"}
                  </s-press-button>
                ))}
              </s-button-group>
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
            <s-stack gap="base" alignItems="center" paddingBlock="large">
              <s-icon type="search" color="subdued" />
              <s-text type="strong">No sections match these filters</s-text>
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
