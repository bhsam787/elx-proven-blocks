import { useMemo, useState } from "react";
import type { LoaderFunctionArgs } from "react-router";
import { Link, useLoaderData, useSearchParams } from "react-router";
import { authenticate } from "../shopify.server";
import tests from "../data/tests.json";
import { SECTIONS } from "../sections/catalog";
import { pct, SUMMARY } from "../sections/proof";
import { Icon } from "../components/Icon";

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
    sections: SECTIONS.map((section) => ({ id: section.id, name: section.name })),
    summary: SUMMARY,
  };
};

const PAGE_SIZE = 40;

export default function Tests() {
  const { tests: all, sections, summary } = useLoaderData<typeof loader>();
  const [query, setQuery] = useState("");
  const [industry, setIndustry] = useState("");
  const [page, setPage] = useState("");
  const [params] = useSearchParams();
  const [section, setSection] = useState(params.get("section") ?? "");
  const [fullOnly, setFullOnly] = useState(false);
  const [sort, setSort] = useState<"lift" | "new">("lift");
  const [shown, setShown] = useState(PAGE_SIZE);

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
  const median = measured.length ? measured[Math.floor(measured.length / 2)] : null;

  return (
    <s-page heading="Winning tests" inlineSize="large">
      <s-link slot="breadcrumb-actions" href="/app">
        Home
      </s-link>
      <div className="pv-stack">
        <div className="pv-head">
          <div>
            <h2 className="pv-head__title">
              {summary.winningTests} experiments that <span className="pv-serif">beat the original</span>
            </h2>
            <p className="pv-head__sub">
              Every winning A/B test behind the library, from {summary.brands} brands. Brand names stay private:
              tests are shown by industry.
            </p>
          </div>
        </div>

        <div className="pv-filters">
          <div className="pv-filters__row">
            <input
              className="pv-search"
              type="search"
              placeholder="Search tests, e.g. shipping, reviews, bundle"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setShown(PAGE_SIZE);
              }}
              aria-label="Search tests"
            />
            <select className="pv-select" value={industry} onChange={(event) => setIndustry(event.target.value)} aria-label="Industry">
              <option value="">All industries</option>
              {industries.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
            <select className="pv-select" value={section} onChange={(event) => setSection(event.target.value)} aria-label="Section">
              <option value="">All sections</option>
              {sections.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
            <select className="pv-select" value={sort} onChange={(event) => setSort(event.target.value as "lift" | "new")} aria-label="Sort">
              <option value="lift">Sort: Biggest lift</option>
              <option value="new">Sort: Newest</option>
            </select>
          </div>
          <div className="pv-filters__row">
            <span className="pv-filters__label">Page</span>
            <button type="button" className={`pv-pill${!page ? " is-on" : ""}`} onClick={() => setPage("")}>
              All
            </button>
            {pages.map((item) => (
              <button key={item} type="button" className={`pv-pill${page === item ? " is-on" : ""}`} onClick={() => setPage(page === item ? "" : item)}>
                {item}
              </button>
            ))}
            <label className="pv-switch" style={{ marginLeft: "auto" }}>
              <input type="checkbox" checked={fullOnly} onChange={(event) => setFullOnly(event.target.checked)} />
              <span className="pv-switch__track" aria-hidden="true" />
              <span className="pv-switch__label">Full winners only</span>
            </label>
          </div>
        </div>

        <div className="pv-tstats">
          <span>
            <b>{list.length}</b> tests
          </span>
          <span>
            <b className="is-green">{pct(median)}</b> typical revenue lift
          </span>
          <span>
            <b>{new Set(list.map((test) => test.i)).size}</b> industries
          </span>
        </div>

        <div className="pv-board">
          <div className="pv-tests-row pv-board__row--head">
            <span>Test</span>
            <span>Industry</span>
            <span>Page</span>
            <span>Lift</span>
          </div>
          {list.slice(0, shown).map((test, index) => (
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
        {shown < list.length && (
          <div style={{ display: "flex", justifyContent: "center" }}>
            <button type="button" className="pv-btn" onClick={() => setShown(shown + PAGE_SIZE)}>
              Show more ({list.length - shown} left)
            </button>
          </div>
        )}
        <s-text color="subdued">
          Lift is the change in revenue per visitor measured in the test (where it was measured). Segment winners won for
          one device or audience only. Results on your store will vary.
        </s-text>
      </div>
    </s-page>
  );
}
