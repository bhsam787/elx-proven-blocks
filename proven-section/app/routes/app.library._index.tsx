import { useEffect, useMemo, useState } from "react";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { useFetcher, useLoaderData, useSearchParams } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { shopWithWidgets } from "../services/shop-data.server";
import { SAMPLE_STORE_LIST, sectionPreview, showcaseContext, storeParam, thumbStage } from "../services/preview.server";
import { libraryEntries, SUMMARY } from "../sections/proof";
import { GOALS, PAGES } from "../sections/catalog";
import { SectionCard } from "../sections/ui";
import { Icon } from "../components/Icon";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shop = await shopWithWidgets(session.shop);
  const sampleStore = storeParam(new URL(request.url).searchParams.get("store"));
  const context = showcaseContext(sampleStore);
  const entries = libraryEntries();
  const thumbs = Object.fromEntries(
    await Promise.all(
      entries.map(async (entry) => [
        entry.id,
        await sectionPreview(entry.id, context, { stage: thumbStage(entry.id), highlight: false }),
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
    sampleStore,
    stores: SAMPLE_STORE_LIST,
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

export default function Library() {
  const { entries, thumbs, inUse, saved, summary, sampleStore, stores } = useLoaderData<typeof loader>();
  const [params, setParams] = useSearchParams();
  const fetcher = useFetcher<typeof action>();
  const [query, setQuery] = useState("");
  // The store type picked on Home is remembered: start the previews there.
  useEffect(() => {
    if (params.get("store")) return;
    try {
      const remembered = localStorage.getItem("elx-proven:store");
      if (remembered && remembered !== "fashion") {
        const next = new URLSearchParams(params);
        next.set("store", remembered);
        setParams(next, { replace: true, preventScrollReset: true });
      }
    } catch {
      // No storage: Fashion it is.
    }
    // Only on the first visit to the page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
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
        <div className="pv-head">
          <div>
            <h2 className="pv-head__title">
              {entries.length} sections, <span className="pv-serif">each one a proven winner</span>
            </h2>
            <p className="pv-head__sub">
              Built from {summary.winningTests} winning A/B tests. Open any section to see the tests behind it,
              then make it yours.
            </p>
          </div>
        </div>

        <div className="pv-filters">
          <div className="pv-filters__row">
            <input
              className="pv-search"
              type="search"
              placeholder="Search sections, e.g. reviews, shipping"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              aria-label="Search sections"
            />
            <select
              className="pv-select"
              value={sort}
              onChange={(event) => set("sort", event.target.value === "trending" ? null : event.target.value)}
              aria-label="Sort sections"
            >
              <option value="trending">Sort: Trending</option>
              <option value="lift">Sort: Biggest lift</option>
              <option value="wins">Sort: Most tests won</option>
            </select>
            <button
              type="button"
              className={`pv-pill${onlySaved ? " is-on" : ""}`}
              onClick={() => set("saved", "1")}
            >
              <Icon name="heart" size={13} style={{ verticalAlign: "-2px", marginRight: 4 }} />
              Saved<span className="pv-pill__count">{saved.length}</span>
            </button>
          </div>
          <div className="pv-filters__row">
            <span className="pv-filters__label">Preview</span>
            {stores.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`pv-pill${sampleStore === item.id ? " is-on" : ""}`}
                onClick={() => {
                  const next = new URLSearchParams(params);
                  if (item.id === "fashion") next.delete("store");
                  else next.set("store", item.id);
                  try {
                    localStorage.setItem("elx-proven:store", item.id);
                  } catch {
                    // Not remembered.
                  }
                  setParams(next, { preventScrollReset: true });
                }}
              >
                {item.label} store
              </button>
            ))}
          </div>
          <div className="pv-filters__row">
            <span className="pv-filters__label">Goal</span>
            <button type="button" className={`pv-pill${!goal ? " is-on" : ""}`} onClick={() => set("goal", null)}>
              All
            </button>
            {GOALS.map((item) => (
              <button
                key={item}
                type="button"
                className={`pv-pill${goal === item ? " is-on" : ""}`}
                onClick={() => set("goal", item)}
              >
                {item}
                <span className="pv-pill__count">{countBy("goal", item)}</span>
              </button>
            ))}
          </div>
          <div className="pv-filters__row">
            <span className="pv-filters__label">Page</span>
            <button type="button" className={`pv-pill${!page ? " is-on" : ""}`} onClick={() => set("page", null)}>
              All
            </button>
            {PAGES.map((item) => (
              <button
                key={item}
                type="button"
                className={`pv-pill${page === item ? " is-on" : ""}`}
                onClick={() => set("page", item)}
              >
                {item}
                <span className="pv-pill__count">{countBy("page", item)}</span>
              </button>
            ))}
          </div>
        </div>

        {shown.length ? (
          <div className="pv-grid">
            {shown.map((entry, index) => (
              <SectionCard
                key={entry.id}
                entry={entry}
                thumb={thumbs[entry.id] ?? null}
                index={index}
                inUse={inUse[entry.id] ?? 0}
                saved={savedSet.has(entry.id)}
                query={sampleStore === "fashion" ? "" : `?store=${sampleStore}`}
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
            <button
              type="button"
              className="pv-btn pv-btn--sm"
              onClick={() => {
                setQuery("");
                setParams(new URLSearchParams(), { replace: true });
              }}
            >
              Clear filters
            </button>
          </div>
        )}
      </div>
    </s-page>
  );
}
