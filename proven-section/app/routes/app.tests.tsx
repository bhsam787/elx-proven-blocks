import { useMemo, useState } from "react";
import type { LoaderFunctionArgs } from "react-router";
import { Link, useLoaderData, useSearchParams } from "react-router";
import { authenticate } from "../shopify.server";
import tests from "../data/tests.json";
import { SECTIONS, isPopular } from "../sections/catalog";
import { pct, SUMMARY } from "../sections/proof";
import { Icon } from "../components/Icon";
import { PageHero } from "../components/PageHero";
import { Pager } from "../components/Pager";

interface Test {
  t: string;
  i: string;
  l: number | null;
  d: string;
  p: string;
  y: number | null;
  w: boolean;
  s: string[];
}

/** Every winning test behind the library, anonymized: search and filter. */
export const loader = async ({ request }: LoaderFunctionArgs) => {
  await authenticate.admin(request);
  return {
    tests: tests as Test[],
    sections: SECTIONS.filter((section) => !isPopular(section)).map((section) => ({ id: section.id, name: section.name })),
    summary: SUMMARY,
  };
};

const PAGE_SIZE = 20;


export default function Tests() {
  const { tests: all, sections, summary } = useLoaderData<typeof loader>();
  const [query, setQuery] = useState("");
  const [industry, setIndustry] = useState("");
  const [page, setPage] = useState("");
  const [params, setParams] = useSearchParams();
  const [section, setSection] = useState(params.get("section") ?? "");
  const [fullOnly, setFullOnly] = useState(false);
  const [sort, setSort] = useState<"lift" | "new">("lift");
  const [current, setCurrent] = useState(1);
  // Any filter change starts again on page 1.
  const reset = <T,>(set: (value: T) => void) => (value: T) => {
    set(value);
    setCurrent(1);
  };

  const industries = useMemo(() => [...new Set(all.map((test) => test.i))].sort(), [all]);
  const pages = useMemo(() => [...new Set(all.map((test) => test.p))], [all]);
  const names = useMemo(() => Object.fromEntries(sections.map((item) => [item.id, item.name])), [sections]);

  const list = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return all
      .filter(
        (test) =>
          (!needle || test.t.toLowerCase().includes(needle)) &&
          (!industry || test.i === industry) &&
          (!page || test.p === page) &&
          (!section || test.s.includes(section)) &&
          (!fullOnly || test.w),
      )
      .sort((a, b) => (sort === "lift" ? (b.l ?? -1) - (a.l ?? -1) : (b.y ?? 0) - (a.y ?? 0)));
  }, [all, query, industry, page, section, fullOnly, sort]);

  const measured = list.filter((test) => test.l !== null && test.l > 0).map((test) => test.l as number).sort((a, b) => a - b);
  const totalPages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
  const safePage = Math.min(current, totalPages);
  const start = (safePage - 1) * PAGE_SIZE;
  const pageCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const test of all) counts[test.p] = (counts[test.p] ?? 0) + 1;
    return counts;
  }, [all]);
  const median = measured.length ? measured[Math.floor(measured.length / 2)] : null;

  return (
    <s-page heading="Winning tests">
      <s-link slot="breadcrumb-actions" href="/app">
        Home
      </s-link>
      <div className="pv-stack">
        <PageHero
          id="pv-tests-title"
          eyebrow="Our test log"
          title={
            <>
              {summary.winningTests} experiments that <em>beat the original</em>
            </>
          }
          lead={`Every winning A/B test behind the library, from ${summary.brands} brands. Brand names stay private: tests are shown by industry.`}
          lines={[
            { text: `I dug through ${summary.winningTests} winning tests so you don't have to!`, pose: "celebrate" },
            { text: "Search a topic like shipping or reviews to see what won.", pose: "radar" },
            { text: "Every test here was a real experiment on a real store.", pose: "moonwalk" },
          ]}
        />

        <div className="pv-lf">
          <div className="pv-lf__top">
            <label className="pv-lf__search">
              <Icon name="search" size={17} />
              <input
                type="search"
                placeholder="Search tests, e.g. shipping, reviews, bundle"
                value={query}
                onChange={(event) => reset(setQuery)(event.target.value)}
                aria-label="Search tests"
              />
              {query && (
                <button type="button" className="pv-lf__clear" onClick={() => reset(setQuery)("")} aria-label="Clear search">
                  <Icon name="x" size={14} />
                </button>
              )}
            </label>
            <div className="pv-lf__tools">
              <label className="pv-lf__sort">
                <Icon name="globe" size={15} />
                <select value={industry} onChange={(event) => reset(setIndustry)(event.target.value)} aria-label="Industry">
                  <option value="">All industries</option>
                  {industries.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </label>
              <label className="pv-lf__sort">
                <Icon name="layers" size={15} />
                <select
                  value={section}
                  onChange={(event) => {
                    reset(setSection)(event.target.value);
                    const next = new URLSearchParams(params);
                    if (event.target.value) next.set("section", event.target.value);
                    else next.delete("section");
                    setParams(next, { replace: true, preventScrollReset: true });
                  }}
                  aria-label="Section"
                >
                  <option value="">All sections</option>
                  {sections.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="pv-lf__sort">
                <span>Sort</span>
                <select value={sort} onChange={(event) => reset(setSort)(event.target.value as "lift" | "new")} aria-label="Sort">
                  <option value="lift">Biggest lift</option>
                  <option value="new">Newest</option>
                </select>
              </label>
              <button
                type="button"
                className={`pv-lf__saved${fullOnly ? " is-on" : ""}`}
                onClick={() => reset(setFullOnly)(!fullOnly)}
                aria-pressed={fullOnly}
                title="Hide tests that won for one device or audience only"
              >
                <Icon name="trophy" size={15} />
                Full winners only
              </button>
            </div>
          </div>
          <div className="pv-lf__bottom">
            <div className="pv-lf__group">
              <span className="pv-lf__label">Page</span>
              <div className="pv-seg pv-seg--scroll" role="group" aria-label="Filter by page">
                <button type="button" className={!page ? "is-on" : ""} onClick={() => reset(setPage)("")} aria-pressed={!page}>
                  All
                </button>
                {pages.map((item) => (
                  <button
                    key={item}
                    type="button"
                    className={page === item ? "is-on" : ""}
                    onClick={() => reset(setPage)(page === item ? "" : item)}
                    aria-pressed={page === item}
                  >
                    {item}
                    <span className="pv-seg__count">{pageCounts[item] ?? 0}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="pv-lf-result">
          <span>
            <strong>{list.length.toLocaleString("en-US")}</strong> of {all.length.toLocaleString("en-US")} tests
          </span>
          <span className="pv-tres__dot" aria-hidden="true">·</span>
          <span>
            <strong className="pv-tres__lift">{pct(median)}</strong> typical revenue lift
          </span>
          <span className="pv-tres__dot" aria-hidden="true">·</span>
          <span>
            <strong>{new Set(list.map((test) => test.i)).size}</strong> industries
          </span>
          {(query || industry || page || section || fullOnly) && (
            <button
              type="button"
              className="pv-lf-result__clear"
              onClick={() => {
                setQuery("");
                setIndustry("");
                setPage("");
                setSection("");
                setFullOnly(false);
                setCurrent(1);
                const next = new URLSearchParams(params);
                next.delete("section");
                setParams(next, { replace: true, preventScrollReset: true });
              }}
            >
              <Icon name="x" size={12} /> Clear filters
            </button>
          )}
        </div>

        <div className="pv-board" id="pv-tests-list">
          <div className="pv-tests-row pv-board__row--head">
            <span>Test</span>
            <span>Industry</span>
            <span>Page</span>
            <span>Lift</span>
          </div>
          {list.slice(start, start + PAGE_SIZE).map((test, index) => (
            <div key={`${test.t}-${index}`} className="pv-tests-row">
              <span className="pv-tests-row__title">
                {test.t}
                <span className="pv-tests-row__meta">
                  {test.d}
                  {test.y ? ` · ${test.y}` : ""}
                  {!test.w && " · segment winner"}
                  {test.s.slice(0, 2).map((id) => (
                    <Link key={id} to={`/app/library/${id}`} className="pv-chip" style={{ marginLeft: 6, textDecoration: "none" }}>
                      {names[id]}
                    </Link>
                  ))}
                </span>
              </span>
              <span className="pv-tests-row__muted">{test.i}</span>
              <span className="pv-tests-row__muted">{test.p}</span>
              <span>{test.l !== null ? <span className={`pv-test__lift${test.l < 0 ? " is-neg" : ""}`}>{pct(test.l)}</span> : <span className="pv-tests-row__muted">–</span>}</span>
            </div>
          ))}
          {list.length === 0 && (
            <div className="pv-empty" style={{ border: 0 }}>
              <Icon name="search" size={24} />
              No tests match these filters
            </div>
          )}
        </div>
        {totalPages > 1 && (
          <Pager
            page={safePage}
            pages={totalPages}
            total={list.length}
            start={start}
            shown={Math.min(PAGE_SIZE, list.length - start)}
            noun="tests"
            onPage={(n) => {
              setCurrent(n);
              document.getElementById("pv-tests-list")?.scrollIntoView({ behavior: "smooth", block: "start" });
            }}
          />
        )}
        <s-text color="subdued">
          Lift is the change in revenue per visitor measured in the test (where it was measured). Segment winners won for
          one device or audience only. Results on your store will vary.
        </s-text>
      </div>
    </s-page>
  );
}
