import { useEffect, useMemo, useState } from "react";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { useFetcher, useLoaderData, useSearchParams } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { shopWithWidgets } from "../services/shop-data.server";
import { LEVEL_LABEL, LEVEL_NOTE, popularEntries, type EvidenceLevel } from "../sections/research";
import { GOALS, PAGES } from "../sections/catalog";
import { SUMMARY } from "../sections/proof";
import { LevelChip, SectionCard } from "../sections/ui";
import { Icon } from "../components/Icon";
import { PageHero } from "../components/PageHero";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shop = await shopWithWidgets(session.shop);
  const entries = popularEntries();
  const inUse: Record<string, number> = {};
  for (const widget of shop.widgets) inUse[widget.type] = (inUse[widget.type] ?? 0) + 1;
  const ids = new Set(entries.map((entry) => entry.id));
  return {
    entries,
    inUse,
    saved: shop.saved.map((row) => row.sectionId).filter((id) => ids.has(id)),
    winningTests: SUMMARY.winningTests,
  };
};

// Same as the library: the heart saves a section for later.
export const action = async ({ request }: ActionFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const form = await request.formData();
  const sectionId = String(form.get("sectionId") ?? "");
  const shop = await prisma.shop.findUniqueOrThrow({ where: { shop: session.shop } });
  if (form.get("intent") === "toggle-save" && sectionId) {
    const existing = await prisma.savedSection.findUnique({
      where: { shopId_sectionId: { shopId: shop.id, sectionId } },
    });
    if (existing) await prisma.savedSection.delete({ where: { id: existing.id } });
    else await prisma.savedSection.create({ data: { shopId: shop.id, sectionId } });
    return { ok: true, saved: !existing };
  }
  return { ok: false };
};

type Sort = "popular" | "evidence";

const LEVELS: EvidenceLevel[] = ["research", "insight", "popular"];
const LEVEL_RANK: Record<EvidenceLevel, number> = { research: 0, insight: 1, popular: 2 };

const GOAL_ICON: Record<string, string> = {
  "Build trust": "shield",
  "Remove doubt": "check-circle",
  "Create urgency": "clock",
  "Raise order value": "trend",
  "Help shoppers find": "search",
};

/** "79,000+" → 79000; words like "Many" sort last. */
function adds(stat: string) {
  return /^[\d,]+\+?$/.test(stat) ? Number(stat.replace(/[^\d]/g, "")) : 0;
}

export default function PopularSections() {
  const { entries, inUse, saved, winningTests } = useLoaderData<typeof loader>();
  const [params, setParams] = useSearchParams();
  const fetcher = useFetcher<typeof action>();
  const [query, setQuery] = useState("");
  // Desktop / Mobile previews, shared with the library (one remembered choice).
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
  const level = params.get("level") as EvidenceLevel | null;
  const onlySaved = params.get("saved") === "1";
  const sort = (params.get("sort") as Sort) || "popular";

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
        (!level || entry.research.level === level) &&
        (!onlySaved || savedSet.has(entry.id)) &&
        (!needle ||
          `${entry.name} ${entry.tagline} ${entry.pitch} ${entry.research.hook}`.toLowerCase().includes(needle)),
    );
    const byAdds = (a: (typeof list)[number], b: (typeof list)[number]) =>
      adds(b.research.popularity.stat) - adds(a.research.popularity.stat);
    return [...list].sort((a, b) =>
      sort === "evidence"
        ? LEVEL_RANK[a.research.level] - LEVEL_RANK[b.research.level] || byAdds(a, b)
        : byAdds(a, b) || LEVEL_RANK[a.research.level] - LEVEL_RANK[b.research.level],
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entries, goal, page, level, onlySaved, query, sort, saved, pendingId]);

  const countBy = (key: "goal" | "page", value: string) => entries.filter((entry) => entry[key] === value).length;
  const countLevel = (value: EvidenceLevel) => entries.filter((entry) => entry.research.level === value).length;

  return (
    <s-page heading="Popular sections" inlineSize="large">
      <s-link slot="breadcrumb-actions" href="/app">
        Home
      </s-link>
      <div className="pv-stack">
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
            { text: "These are the sections merchants add most. I rebuilt each one the way research says it works best!", pose: "celebrate" },
            { text: "Look for “Backed by research”: those come with independent studies, sources linked.", pose: "point" },
            { text: `Our ${winningTests} winning A/B tests live in the Section library. These are the popular extras.`, pose: "radar" },
            { text: "Every section here has its own settings, Design tab and custom CSS, just like the proven ones.", pose: "love" },
          ]}
        />

        <div className="pv-plegend">
          {LEVELS.map((item) => (
            <button
              key={item}
              type="button"
              className={`pv-plegend__item${level === item ? " is-on" : ""}`}
              onClick={() => set("level", item)}
              aria-pressed={level === item}
            >
              <LevelChip level={item} />
              <span>{LEVEL_NOTE[item]}</span>
              <small>{countLevel(item)} sections</small>
            </button>
          ))}
          <p className="pv-plegend__foot">
            <Icon name="shield" size={14} /> Research here is public and linked. It’s never added to our own A/B test results.
          </p>
        </div>

        <div className="pv-lf">
          <div className="pv-lf__top">
            <label className="pv-lf__search">
              <Icon name="search" size={17} />
              <input
                type="search"
                placeholder="Search sections, e.g. FAQ, video, slideshow"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                aria-label="Search sections"
              />
              {query && (
                <button type="button" className="pv-lf__clear" onClick={() => setQuery("")} aria-label="Clear search">
                  <Icon name="x" size={14} />
                </button>
              )}
            </label>
            <div className="pv-lf__tools">
              <div className="pv-seg pv-seg--sm" role="group" aria-label="Preview on">
                {(["desktop", "mobile"] as const).map((item) => (
                  <button
                    key={item}
                    type="button"
                    className={view === item ? "is-on" : undefined}
                    aria-pressed={view === item}
                    onClick={() => chooseView(item)}
                  >
                    <Icon name={item === "desktop" ? "desktop" : "phone"} size={15} />
                    {item === "desktop" ? "Desktop" : "Mobile"}
                  </button>
                ))}
              </div>
              <label className="pv-lf__sort">
                <span>Sort</span>
                <select
                  value={sort}
                  onChange={(event) => set("sort", event.target.value === "popular" ? null : event.target.value)}
                  aria-label="Sort sections"
                >
                  <option value="popular">Most popular</option>
                  <option value="evidence">Strongest evidence</option>
                </select>
              </label>
              <button
                type="button"
                className={`pv-lf__saved${onlySaved ? " is-on" : ""}`}
                onClick={() => set("saved", "1")}
                aria-pressed={onlySaved}
              >
                <Icon name="heart" size={15} />
                Saved
                <span className="pv-lf__badge">{saved.length}</span>
              </button>
            </div>
          </div>

          <div className="pv-lf__goals" role="group" aria-label="Filter by goal">
            <button type="button" className={`pv-lf__goal${!goal ? " is-on" : ""}`} onClick={() => set("goal", null)} aria-pressed={!goal}>
              <span className="pv-lf__gicon">
                <Icon name="layers" size={16} />
              </span>
              <span className="pv-lf__gtext">
                <strong>All goals</strong>
                <small>{entries.length} sections</small>
              </span>
            </button>
            {GOALS.filter((item) => countBy("goal", item) > 0).map((item) => (
              <button
                key={item}
                type="button"
                className={`pv-lf__goal${goal === item ? " is-on" : ""}`}
                onClick={() => set("goal", item)}
                aria-pressed={goal === item}
              >
                <span className="pv-lf__gicon">
                  <Icon name={GOAL_ICON[item] ?? "sparkle"} size={16} />
                </span>
                <span className="pv-lf__gtext">
                  <strong>{item}</strong>
                  <small>{countBy("goal", item)} sections</small>
                </span>
              </button>
            ))}
          </div>

          <div className="pv-lf__bottom">
            <div className="pv-lf__group">
              <span className="pv-lf__label">Page</span>
              <div className="pv-seg" role="group" aria-label="Filter by page">
                <button type="button" className={!page ? "is-on" : ""} onClick={() => set("page", null)} aria-pressed={!page}>
                  All
                </button>
                {PAGES.filter((item) => countBy("page", item) > 0).map((item) => (
                  <button
                    key={item}
                    type="button"
                    className={page === item ? "is-on" : ""}
                    onClick={() => set("page", item)}
                    aria-pressed={page === item}
                  >
                    {item}
                    <span className="pv-seg__count">{countBy("page", item)}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="pv-lf__group">
              <span className="pv-lf__label">Evidence</span>
              <div className="pv-seg" role="group" aria-label="Filter by evidence">
                <button type="button" className={!level ? "is-on" : ""} onClick={() => set("level", null)} aria-pressed={!level}>
                  All
                </button>
                {LEVELS.map((item) => (
                  <button
                    key={item}
                    type="button"
                    className={level === item ? "is-on" : ""}
                    onClick={() => set("level", item)}
                    aria-pressed={level === item}
                  >
                    {LEVEL_LABEL[item]}
                    <span className="pv-seg__count">{countLevel(item)}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="pv-lf-result">
          <span>
            Showing <strong>{shown.length}</strong> of {entries.length} sections
          </span>
          {(goal || page || level || onlySaved || query) && (
            <button
              type="button"
              className="pv-lf-result__clear"
              onClick={() => {
                setQuery("");
                const next = new URLSearchParams(params);
                ["goal", "page", "level", "saved"].forEach((key) => next.delete(key));
                setParams(next, { replace: true, preventScrollReset: true });
              }}
            >
              <Icon name="x" size={12} /> Clear filters
            </button>
          )}
        </div>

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
          <div className="pv-empty">
            <Icon name="search" size={26} />
            <strong>No sections match these filters</strong>
            <s-button
              onClick={() => {
                setQuery("");
                setParams(new URLSearchParams(), { replace: true });
              }}
            >
              Clear filters
            </s-button>
          </div>
        )}
      </div>
    </s-page>
  );
}
