import { useNavigate } from "react-router";

/**
 * Polaris-style pagination: "1–10 of 42 sections" on the left, "Page 2 of 5"
 * plus previous/next icon buttons on the right. Navigates to `hrefFor(n)`
 * (default `?page=n`, scroll position kept) or calls `onPage(n)`.
 */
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
  const navigate = useNavigate();
  const go = (n: number) => {
    if (n < 1 || n > pages) return;
    if (onPage) onPage(n);
    else navigate(hrefFor ? hrefFor(n) : `?page=${n}`, { preventScrollReset: true });
  };
  return (
    <nav aria-label="Pages" className="pm-pager">
      <s-stack direction="inline" gap="base" alignItems="center" justifyContent="space-between">
        <s-text color="subdued">
          {start + 1}–{start + shown} of {total.toLocaleString("en-US")} {noun}
        </s-text>
        <s-stack direction="inline" gap="small-200" alignItems="center">
          <s-text color="subdued">
            Page {page} of {pages}
          </s-text>
          <s-button-group gap="none" accessibilityLabel="Pagination">
            <s-button
              slot="secondary-actions"
              icon="chevron-left"
              accessibilityLabel="Previous page"
              disabled={page <= 1 || undefined}
              onClick={() => go(page - 1)}
            />
            <s-button
              slot="secondary-actions"
              icon="chevron-right"
              accessibilityLabel="Next page"
              disabled={page >= pages || undefined}
              onClick={() => go(page + 1)}
            />
          </s-button-group>
        </s-stack>
      </s-stack>
    </nav>
  );
}
