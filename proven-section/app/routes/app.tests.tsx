import { useMemo, useState } from "react";
import type { LoaderFunctionArgs, ShouldRevalidateFunction } from "react-router";
import { useLoaderData, useSearchParams } from "react-router";
import { authenticate } from "../shopify.server";
import { loadProof } from "../services/store-proof.server";
import { STORE_LABEL } from "../sections/storeProof";
import { SECTIONS, isPopular } from "../sections/catalog";
import { pct } from "../sections/proof";
import { PageHero } from "../components/PageHero";
import { Pager } from "../components/Pager";
import { ALL, useFieldValue } from "../components/useFieldValue";
import { scrollToEl } from "../utils/scroll";

/** The section filter lives in the URL, but the loader ignores it: no need to load all tests again. */
export const shouldRevalidate: ShouldRevalidateFunction = ({ currentUrl, nextUrl, defaultShouldRevalidate }) =>
  currentUrl.pathname === nextUrl.pathname ? false : defaultShouldRevalidate;

/** Every winning test behind the library, anonymized: search and filter. */
export const loader = async ({ request }: LoaderFunctionArgs) => {
  await authenticate.admin(request);
  const proven = await loadProof();
  const { tests } = proven;
  // Popular sections have no tests of ours: listed once a store has won with one.
  const tested = new Set(proven.summary.stores ? tests.flatMap((test) => test.s) : []);
  return {
    tests,
    sections: SECTIONS.filter((section) => !isPopular(section) || tested.has(section.id)).map((section) => ({
      id: section.id,
      name: section.name,
    })),
    summary: proven.summary,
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
  const reset =
    <T,>(set: (value: T) => void) =>
    (value: T) => {
      set(value);
      setCurrent(1);
    };

  const searchRef = useFieldValue<HTMLElementTagNameMap["s-search-field"]>("input", query, reset(setQuery));
  const industryRef = useFieldValue<HTMLElementTagNameMap["s-select"]>("change", industry, reset(setIndustry));
  const pageRef = useFieldValue<HTMLElementTagNameMap["s-select"]>("change", page, reset(setPage));
  const sortRef = useFieldValue<HTMLElementTagNameMap["s-select"]>("change", sort, (value) =>
    reset(setSort)(value as "lift" | "new"),
  );
  const sectionRef = useFieldValue<HTMLElementTagNameMap["s-select"]>("change", section, (value) => {
    reset(setSection)(value);
    const next = new URLSearchParams(params);
    if (value) next.set("section", value);
    else next.delete("section");
    setParams(next, { replace: true, preventScrollReset: true });
  });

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

  const measured = list
    .filter((test) => test.l !== null && test.l > 0)
    .map((test) => test.l as number)
    .sort((a, b) => a - b);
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
      <s-stack gap="base">
        <PageHero
          id="pv-tests-title"
          eyebrow={summary.stores ? "The test log" : "Our test log"}
          title={
            <>
              {summary.winningTests} experiments that <em>beat the original</em>
            </>
          }
          lead={`Every winning A/B test behind the ${summary.stores ? "app" : "library"}, from ${summary.brands} brands${summary.stores ? ": our own tests and those of stores using this app" : ""}. Brand names stay private: tests are shown by industry.`}
          lines={[
            {
              text: `I dug through ${summary.winningTests} winning tests so you don't have to!`,
              pose: "celebrate",
            },
            {
              text: "Search a topic like shipping or reviews to see what won.",
              pose: "radar",
            },
            {
              text: "Every test here was a real experiment on a real store.",
              pose: "moonwalk",
            },
          ]}
        />

        <s-section accessibilityLabel="Filter tests">
          <s-stack gap="base">
            <s-query-container>
              <s-grid
                gridTemplateColumns="@container (inline-size <= 720px) 1fr, 2fr 1fr 1fr 1fr 1fr"
                gap="small-200"
                alignItems="end"
              >
                <s-search-field
                  label="Search tests"
                  labelAccessibilityVisibility="exclusive"
                  placeholder="Search tests, e.g. shipping, reviews, bundle"
                  value={query}
                  ref={searchRef}
                />
                <s-select
                  label="Industry"
                  labelAccessibilityVisibility="exclusive"
                  icon="globe"
                  value={industry}
                  ref={industryRef}
                >
                  <s-option value={ALL}>All industries</s-option>
                  {industries.map((item) => (
                    <s-option key={item} value={item}>
                      {item}
                    </s-option>
                  ))}
                </s-select>
                <s-select
                  label="Section"
                  labelAccessibilityVisibility="exclusive"
                  icon="layout-section"
                  value={section}
                  ref={sectionRef}
                >
                  <s-option value={ALL}>All sections</s-option>
                  {sections.map((item) => (
                    <s-option key={item.id} value={item.id}>
                      {item.name}
                    </s-option>
                  ))}
                </s-select>
                <s-select label="Page" labelAccessibilityVisibility="exclusive" icon="page" value={page} ref={pageRef}>
                  <s-option value={ALL}>All pages</s-option>
                  {pages.map((item) => (
                    <s-option key={item} value={item}>
                      {`${item} (${pageCounts[item] ?? 0})`}
                    </s-option>
                  ))}
                </s-select>
                <s-select
                  label="Sort tests"
                  labelAccessibilityVisibility="exclusive"
                  icon="sort"
                  value={sort}
                  ref={sortRef}
                >
                  <s-option value="lift">Biggest lift</s-option>
                  <s-option value="new">Newest</s-option>
                </s-select>
              </s-grid>
            </s-query-container>
            <s-stack direction="inline" gap="small-200" alignItems="center" justifyContent="space-between">
              <s-stack direction="inline" gap="small-200" alignItems="center">
                <s-text color="subdued">
                  <s-text type="strong">{list.length.toLocaleString("en-US")}</s-text> of{" "}
                  {all.length.toLocaleString("en-US")} tests · <s-text type="strong">{pct(median)}</s-text> typical
                  revenue lift · <s-text type="strong">{new Set(list.flatMap((test) => (test.i === STORE_LABEL ? [] : [test.i]))).size}</s-text> industries
                </s-text>
                {(query || industry || page || section || fullOnly) && (
                  <s-button
                    variant="tertiary"
                    icon="x"
                    onClick={() => {
                      setQuery("");
                      setIndustry("");
                      setPage("");
                      setSection("");
                      setFullOnly(false);
                      setCurrent(1);
                      const next = new URLSearchParams(params);
                      next.delete("section");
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
              <span className="pv-badgewrap" title="Hide tests that won for one device or audience only">
                <s-press-button icon="reward" pressed={fullOnly} onClick={() => reset(setFullOnly)(!fullOnly)}>
                  Full winners only
                </s-press-button>
              </span>
            </s-stack>
          </s-stack>
        </s-section>

        <s-section padding="none" accessibilityLabel="Winning tests" id="pv-tests-list">
          {list.length ? (
            <s-table>
              <s-table-header-row>
                <s-table-header listSlot="primary">Test</s-table-header>
                <s-table-header listSlot="labeled">Industry</s-table-header>
                <s-table-header listSlot="labeled">Page</s-table-header>
                <s-table-header listSlot="secondary" format="numeric">
                  Lift
                </s-table-header>
              </s-table-header-row>
              <s-table-body>
                {list.slice(start, start + PAGE_SIZE).map((test, index) => (
                  <s-table-row key={`${test.t}-${index}`}>
                    <s-table-cell>
                      <s-stack gap="small-300">
                        <span className="pv-ttitle">
                          <s-text type="strong">{test.t}</s-text>
                        </span>
                        <s-stack direction="inline" gap="small-200" alignItems="center">
                          <s-text color="subdued">
                            {test.d}
                            {test.y ? ` · ${test.y}` : ""}
                            {!test.w && " · segment winner"}
                          </s-text>
                          {test.s.slice(0, 2).map((id) => (
                            <s-link key={id} href={`/app/library/${id}`}>
                              {names[id]}
                            </s-link>
                          ))}
                        </s-stack>
                      </s-stack>
                    </s-table-cell>
                    <s-table-cell>{test.i}</s-table-cell>
                    <s-table-cell>{test.p}</s-table-cell>
                    <s-table-cell>
                      {test.l !== null ? (
                        <s-badge tone={test.l < 0 ? "critical" : "success"}>{pct(test.l)}</s-badge>
                      ) : (
                        <s-text color="subdued">–</s-text>
                      )}
                    </s-table-cell>
                  </s-table-row>
                ))}
              </s-table-body>
            </s-table>
          ) : (
            <s-box padding="large">
              <s-stack gap="small-200" alignItems="center">
                <s-icon type="search" color="subdued" />
                <s-text color="subdued">No tests match these filters</s-text>
              </s-stack>
            </s-box>
          )}
        </s-section>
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
              scrollToEl(document.getElementById("pv-tests-list"));
            }}
          />
        )}
        <s-text color="subdued">
          Lift is the change in revenue per visitor measured in the test (where it was measured). Segment winners won
          for one device or audience only. Results on your store will vary.
        </s-text>
      </s-stack>
    </s-page>
  );
}
