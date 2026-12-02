import type { ReactNode } from "react";
import { Link } from "react-router";

/** Page numbers to show: first, last and the ones around the current page; null is a gap. */
export function pageList(page: number, pages: number) {
  const keep = new Set([1, pages, page - 1, page, page + 1]);
  const list: (number | null)[] = [];
  for (let n = 1; n <= pages; n++) {
    if (!keep.has(n)) continue;
    if (list.length && (list[list.length - 1] as number) < n - 1) list.push(null);
    list.push(n);
  }
  return list;
}

/** "1–10 of 42 sections ‹ Prev 1 2 3 … Next ›". Links with `hrefFor`, buttons with `onPage`. */
export function Pager({
  page,
  pages,
  total,
  start,
  shown,
  hrefFor,
  onPage,
  noun = "sections",
}: {
  page: number;
  pages: number;
  total: number;
  start: number;
  shown: number;
  hrefFor?: (page: number) => string;
  onPage?: (page: number) => void;
  noun?: string;
}) {
  const go = (n: number, className: string, children: ReactNode, label?: string, current?: boolean) =>
    onPage ? (
      <button
        key={`${label ?? ""}${n}`}
        type="button"
        className={className}
        aria-label={label}
        aria-current={current ? "page" : undefined}
        onClick={() => onPage(n)}
      >
        {children}
      </button>
    ) : (
      <Link
        key={`${label ?? ""}${n}`}
        to={hrefFor ? hrefFor(n) : `?page=${n}`}
        className={className}
        aria-label={label}
        aria-current={current ? "page" : undefined}
        preventScrollReset
      >
        {children}
      </Link>
    );
  return (
    <nav className="pv-pager" aria-label="Pages">
      <span className="pv-pager__info">
        {start + 1}–{start + shown} of {total.toLocaleString("en-US")} {noun}
      </span>
      <div className="pv-pager__nav">
        {page > 1 ? (
          go(page - 1, "pv-pager__btn", "‹ Prev", "Previous page")
        ) : (
          <span className="pv-pager__btn is-off" aria-hidden="true">
            ‹ Prev
          </span>
        )}
        {pageList(page, pages).map((n, i) =>
          n === null ? (
            <span key={`gap-${i}`} className="pv-pager__gap">
              …
            </span>
          ) : (
            go(n, `pv-pager__btn pv-pager__num${n === page ? " is-on" : ""}`, n, undefined, n === page)
          ),
        )}
        {page < pages ? (
          go(page + 1, "pv-pager__btn", "Next ›", "Next page")
        ) : (
          <span className="pv-pager__btn is-off" aria-hidden="true">
            Next ›
          </span>
        )}
      </div>
    </nav>
  );
}
