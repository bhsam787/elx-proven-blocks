import { useEffect, useMemo, useState } from "react";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { useFetcher, useLoaderData, useSearchParams } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { shopWithWidgets } from "../services/shop-data.server";
import { sectionPreview, showcaseContext, thumbStage } from "../services/preview.server";
import { libraryEntries, SUMMARY } from "../sections/proof";
import { GOALS, PAGES } from "../sections/catalog";
import { SectionCard } from "../sections/ui";
import { Icon } from "../components/Icon";
import { PageHero } from "../components/PageHero";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shop = await shopWithWidgets(session.shop);
  const context = showcaseContext();
  const entries = libraryEntries();
  const thumbs = Object.fromEntries(
    await Promise.all(
      entries.map(async (entry) => [
        entry.id,
        await sectionPreview(entry.id, context, { stage: thumbStage(), highlight: false, interactive: true }),
      ]),
    ),
  );
  const inUse: Record<string, number> = {};
  for (const widget of shop.widgets) inUse[widget.type] = (inUse[widget.type] ?? 0) + 1;
  return {
    entries,
    thumbs,
    inUse,
    saved: shop.saved.map((row) => row.sectionId),
    summary: SUMMARY,
  };
};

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

type Sort = "trending" | "lift" | "wins";

const GOAL_ICON: Record<string, string> = {
  "Build trust": "shield",
  "Remove doubt": "check-circle",
  "Create urgency": "clock",
  "Raise order value": "trend",
  "Help shoppers find": "search",
};

export default function Library() {
  const { entries, thumbs, inUse, saved, summary } = useLoaderData<typeof loader>();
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
        (!needle ||
          `${entry.name} ${entry.tagline} ${entry.pitch} ${entry.principle}`
            .toLowerCase()
            .includes(needle)),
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

  const countBy = (key: "goal" | "page", value: string) =>
    entries.filter((entry) => entry[key] === value).length;

  return (
    <s-page heading="Section library" inlineSize="large">
      <s-link slot="breadcrumb-actions" href="/app">
        Home
      </s-link>
      <div className="pv-stack">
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
            { text: "Every section here beat the original in a real A/B test!", pose: "celebrate" },
            { text: "Pick a goal below and I'll show you the sections that win for it.", pose: "point" },
            { text: "Tap the heart to save a section for later.", pose: "love" },
            { text: "Not sure? Sort by Most tests won to start with the safest bets.", pose: "radar" },
          ]}
        />

        <div className="pv-lf">
          <div className="pv-lf__top">
            <label className="pv-lf__search">
              <Icon name="search" size={17} />
              <input
                type="search"
                placeholder="Search sections, e.g. reviews, shipping, bundle"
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
                  onChange={(event) => set("sort", event.target.value === "trending" ? null : event.target.value)}
                  aria-label="Sort sections"
                >
                  <option value="trending">Trending</option>
                  <option value="lift">Biggest lift</option>
                  <option value="wins">Most tests won</option>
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
            <button
              type="button"
              className={`pv-lf__goal${!goal ? " is-on" : ""}`}
              onClick={() => set("goal", null)}
              aria-pressed={!goal}
            >
              <span className="pv-lf__gicon">
                <Icon name="layers" size={16} />
              </span>
              <span className="pv-lf__gtext">
                <strong>All goals</strong>
                <small>{entries.length} sections</small>
              </span>
            </button>
            {GOALS.map((item) => (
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
                {PAGES.map((item) => (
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
          </div>
        </div>

        <div className="pv-lf-result">
          <span>
            Showing <strong>{shown.length}</strong> of {entries.length} sections
          </span>
          {(goal || page || onlySaved || query) && (
            <button
              type="button"
              className="pv-lf-result__clear"
              onClick={() => {
                setQuery("");
                const next = new URLSearchParams(params);
                ["goal", "page", "saved"].forEach((key) => next.delete(key));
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
                thumb={thumbs[entry.id] ?? null}
                index={index}
                inUse={inUse[entry.id] ?? 0}
                device={view}
                saved={savedSet.has(entry.id)}
                onToggleSave={() =>
                  fetcher.submit({ intent: "toggle-save", sectionId: entry.id }, { method: "post" })
                }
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
