import { useCallback, useEffect, useRef, useState } from "react";
import { pickCollections, pickProducts } from "../bundles/lib";
import { timeAgo } from "../utils/time";
import { Pager } from "../components/Pager";
import { PolarisField, PolarisSelect, Segmented } from "./polaris";
import type { SettingDef } from "./settingDefs";
import {
  fieldName,
  namesOf,
  pickedIn,
  plural,
  repeatedRows,
  targetLabel,
  allRules,
  untranslated,
  withoutPicked,
  type ContentRow,
  type ContentScopes,
  type ContentTarget,
} from "./productContent";

/** Calls the Product content endpoint (app/routes/app.api.product-content.tsx). Never throws: a lost connection is `ok: false`. */
export async function contentApi<T = Record<string, unknown>>(
  body: Record<string, unknown>,
): Promise<Partial<T> & { ok: boolean; error?: string; publishError?: string }> {
  try {
    const response = await fetch("/app/api/product-content", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return await response.json();
  } catch {
    return { ok: false, error: "Couldn't reach the app. Check your connection and try again." } as Partial<T> & { ok: boolean; error: string };
  }
}

const MODAL_ID = "product-content-editor";
const PER_PAGE = 10;
interface CheckResult {
  productId: string;
  title: string;
  /** The row this product shows; null = the section's own content. */
  winner: string | null;
  /** Lower rows that match too, so they don't apply. */
  alsoMatches: string[];
  /** Matching rows without changes yet (they do nothing). */
  empty: string[];
}
type Modal = HTMLElement & {
  src?: string;
  show?: () => Promise<void>;
  hide?: () => Promise<void>;
};

/**
 * Editor tab "Custom data": different content of this section on some product pages
 * and / or collection pages (`scopes`, whichever make sense for the section).
 * Picked products always win; among rules the top one wins. Everything else uses
 * the section's own content.
 */
export function ProductContentPanel({
  widgetId,
  defs,
  scopes,
  type,
  locales,
  onCount,
  /** Saves unsaved section changes first (rows build on the saved section), then runs `then`. */
  beforeOpen,
}: {
  widgetId: string;
  defs: SettingDef[];
  scopes: ContentScopes;
  type: string;
  /** The store's other languages. */
  locales: { locale: string; name: string }[];
  /** Tells the editor how many rows there are. */
  onCount: (count: number) => void;
  beforeOpen: (then: () => void) => void;
}) {
  const [rows, setRows] = useState<ContentRow[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [picked, setPicked] = useState<{
    kind: "products" | "collections";
    ids: string[];
    titles: string[];
  } | null>(null);
  const [check, setCheck] = useState<CheckResult | null>(null);
  const labelOf = useCallback((id: string) => fieldName(defs, id), [defs]);

  const load = useCallback(async () => {
    const result = await contentApi<{ rows: ContentRow[] }>({
      intent: "list",
      widgetId,
    });
    if (result.ok && result.rows) setRows(result.rows);
    else shopify.toast.show(result.error ?? "Couldn't load the list.", { isError: true });
  }, [widgetId]);
  useEffect(() => {
    void load();
  }, [load]);
  const rowCount = rows?.length;
  useEffect(() => {
    if (rowCount !== undefined) onCount(rowCount);
  }, [rowCount, onCount]);

  const toastResult = (
    result: { ok: boolean; error?: string; publishError?: string },
    done: string,
  ) => {
    if (!result.ok)
      shopify.toast.show(result.error ?? "Something went wrong.", {
        isError: true,
      });
    else if (result.publishError)
      shopify.toast.show(result.publishError, {
        isError: true,
        duration: 8000,
      });
    else shopify.toast.show(done);
  };

  /** Opens the row editor (its own page in a max modal). */
  const open = (id: string, query = new URLSearchParams()) =>
    beforeOpen(() => {
      const modal = document.getElementById(MODAL_ID) as Modal | null;
      if (!modal) return;
      query.set("v", String(Date.now()));
      modal.src = `/app/product-content/${widgetId}/${id}?${query}`;
      if (modal.show) void modal.show();
      else void shopify.modal.show(MODAL_ID);
    });
  useEffect(() => {
    const modal = document.getElementById(MODAL_ID) as Modal | null;
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (event.data?.type === "elx:pc-done") {
        void modal?.hide?.();
        if (event.data.message)
          shopify.toast.show(
            event.data.message,
            event.data.isError ? { isError: true, duration: 8000 } : undefined,
          );
      }
    };
    const onHide = () => void load();
    window.addEventListener("message", onMessage);
    modal?.addEventListener("hide", onHide);
    return () => {
      window.removeEventListener("message", onMessage);
      modal?.removeEventListener("hide", onHide);
    };
  }, [load]);

  /** Opens the editor on a new row. Nothing is stored until the merchant saves it there. */
  const draft = (
    kind: ContentTarget["kind"],
    ids: string[] = [],
    { from, each }: { from?: string; each?: boolean } = {},
  ) => {
    setPicked(null);
    const query = new URLSearchParams({ kind });
    if (ids.length) query.set("ids", ids.join(","));
    if (from) query.set("from", from);
    if (each) query.set("each", "1");
    open("new", query);
  };

  /** Leaves out what already has a row: one product (or collection) can't have two. */
  const fresh = (kind: "products" | "collections", items: { id: string; title: string }[]) => {
    const taken = pickedIn(rows ?? [], kind);
    const labels = Object.fromEntries(items.map((item) => [item.id, item.title]));
    const all: ContentTarget = kind === "products" ? { kind, productIds: items.map((item) => item.id), labels } : { kind, collectionIds: items.map((item) => item.id), labels };
    const { dropped } = withoutPicked(all, taken);
    return {
      ids: items.map((item) => item.id).filter((id) => !taken.has(id)),
      dropped,
      names: namesOf(dropped, labels, kind === "products" ? "Product" : "Collection"),
      /** The row the first left-out one is in. */
      row: taken.get(dropped[0]),
    };
  };
  const addPicked = (kind: "products" | "collections", items: { id: string; title: string }[]) => {
    const { ids, dropped, names, row } = fresh(kind, items);
    if (dropped.length)
      shopify.toast.show(
        ids.length
          ? `${names} already in the list, so left out`
          : dropped.length === 1
            ? `${names} is already in the list. Here is its content.`
            : `${names} are already in the list`,
        { duration: 6000 },
      );
    if (!ids.length) {
      if (dropped.length === 1 && row) open(row);
      return;
    }
    if (ids.length === 1) draft(kind, ids);
    else setPicked({ kind, ids, titles: items.filter((item) => ids.includes(item.id)).map((item) => item.title) });
  };
  const addProducts = async () => {
    const products = await pickProducts([], true);
    if (products?.length) addPicked("products", products);
  };
  const addCollections = async () => {
    const collections = await pickCollections([]);
    if (collections?.length) addPicked("collections", collections);
  };
  /** A copy opens as a new row too. For a picked row it is for other products (or collections): asks which. */
  const copyTo = async (row: ContentRow) => {
    if (row.target.kind === "rule") return;
    const { kind } = row.target;
    const items = kind === "products" ? await pickProducts([], true) : await pickCollections([]);
    if (!items?.length) return;
    const { ids, dropped, names } = fresh(kind, items);
    if (!ids.length)
      return shopify.toast.show(`${names} already ${dropped.length === 1 ? "has a row" : "have rows"} in the list. Pick others.`, { isError: true });
    if (dropped.length) shopify.toast.show(`${names} already in the list, so left out`, { duration: 6000 });
    draft(kind, ids, { from: row.id });
  };

  // Deleting asks first: a row can't be brought back.
  const [deleting, setDeleting] = useState<ContentRow | null>(null);
  const deleteModal = useRef<HTMLElementTagNameMap["s-modal"]>(null);
  const remove = async () => {
    if (!deleting) return;
    setBusy(true);
    const result = await contentApi<{ rows: ContentRow[] }>({ intent: "delete", widgetId, id: deleting.id });
    setBusy(false);
    if (result.ok && result.rows) setRows(result.rows);
    toastResult(result, "Deleted: those pages show the section's own content again");
    deleteModal.current?.hideOverlay();
  };

  const rules = (rows ?? []).filter((row) => row.target.kind === "rule");
  const repeated = repeatedRows(rows ?? []);
  const nameOf = (row: ContentRow) => targetLabel(row.target);
  // 10 rows a page; search (products, collections, tags, changed fields), a kind filter and a sort.
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState("");
  const [show, setShow] = useState<"all" | "products" | "collections" | "rule" | "empty">(
    "all",
  );
  const [sort, setSort] = useState<"priority" | "updated" | "name">("priority");
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const searchText = (row: ContentRow) =>
    [
      targetLabel(row.target),
      row.target.kind !== "rule"
        ? Object.values(row.target.labels ?? {}).join(" ")
        : allRules(row.target)
            .map((rule) => `${rule.label ?? ""} ${rule.value}`)
            .join(" "),
      Object.keys(row.content).map(labelOf).join(" "),
    ]
      .join(" ")
      .toLowerCase();
  const found = (rows ?? [])
    .filter((row) =>
      show === "all"
        ? true
        : show === "empty"
          ? !Object.keys(row.content).length
          : row.target.kind === show,
    )
    .filter(
      (row) =>
        !words.length || words.every((word) => searchText(row).includes(word)),
    )
    .sort((a, b) =>
      sort === "updated"
        ? b.updatedAt.localeCompare(a.updatedAt)
        : sort === "name"
          ? nameOf(a).localeCompare(nameOf(b))
          : 0,
    );
  const counts = {
    all: rows?.length ?? 0,
    products: (rows ?? []).filter((row) => row.target.kind === "products")
      .length,
    collections: (rows ?? []).filter((row) => row.target.kind === "collections").length,
    rule: rules.length,
    empty: (rows ?? []).filter((row) => !Object.keys(row.content).length)
      .length,
  };
  const filtered = words.length > 0 || show !== "all";
  const clear = () => {
    setQuery("");
    setShow("all");
    setPage(1);
  };
  const pages = Math.max(1, Math.ceil(found.length / PER_PAGE));
  const current = Math.min(page, pages);
  const start = (current - 1) * PER_PAGE;
  const shownRows = found.slice(start, start + PER_PAGE);
  const move = async (id: string, by: -1 | 1) => {
    const order = rules.map((row) => row.id);
    const from = order.indexOf(id);
    const to = from + by;
    if (from < 0 || to < 0 || to >= order.length) return;
    order.splice(to, 0, order.splice(from, 1)[0]);
    setBusy(true);
    const result = await contentApi<{ rows: ContentRow[] }>({
      intent: "reorder",
      widgetId,
      ids: order,
    });
    setBusy(false);
    if (result.ok && result.rows) setRows(result.rows);
    toastResult(result, "Order saved");
  };

  const checkOne = async () => {
    const products = await pickProducts([], false);
    if (!products?.[0]) return;
    const result = await contentApi<{ result: CheckResult }>({
      intent: "check",
      widgetId,
      productId: products[0].id,
    });
    if (result.ok && result.result) setCheck(result.result);
    else shopify.toast.show(result.error ?? "Something went wrong.", { isError: true });
  };

  const changes = (row: ContentRow) => Object.keys(row.content);
  const where = scopes.product && scopes.collection ? "product or collection" : scopes.product ? "product" : "collection";

  return (
    <div className="pvpc">
      <s-section heading={`Different content per ${where}`}>
        <s-paragraph color="subdued">
          {scopes.product && scopes.collection
            ? "The Content tab is what every page shows. Here you can change it for some products or collection pages, e.g. other text for bags than for shoes."
            : scopes.product
            ? "The Content tab is what every page shows. Here you can change it for some products, e.g. other text for bags than for shoes."
            : "The Content tab is what every page shows. Here you can change it for some collections, e.g. another heading and photo for Sale than for New in."}
        </s-paragraph>
        <s-stack direction="inline" gap="small-200">
          {scopes.product && (
            <s-button
              variant="primary"
              icon="product-add"
              onClick={addProducts}
              disabled={busy || undefined}
            >
              Add products
            </s-button>
          )}
          {scopes.collection && (
            <s-button
              variant={scopes.product ? undefined : "primary"}
              icon="collection"
              onClick={addCollections}
              disabled={busy || undefined}
            >
              {scopes.product ? "Add collection pages" : "Add collections"}
            </s-button>
          )}
          {/* One product rule per section: its groups cover every and / or mix. */}
          {scopes.product && (
            <s-button
              icon="filter"
              onClick={() => (rules.length ? open(rules[0].id) : draft("rule"))}
              disabled={busy || undefined}
            >
              {rules.length ? "Edit the product rule" : "Add a product rule"}
            </s-button>
          )}
        </s-stack>

        {rules.length > 1 && (
          <s-banner tone="warning" heading={`This section has ${rules.length} product rules`}>
            <s-paragraph>
              A section now has one product rule. These still work (the top one wins), but no more can be added. Move their conditions into groups of the first rule, then delete the others.
            </s-paragraph>
          </s-banner>
        )}

        {picked && (
          <div className="pvpc-pick" role="group" aria-label="How should the picked items get their content?">
            <div className="pvpc-pick__head">
              <div>
                <strong>{plural(picked.ids.length, picked.kind === "products" ? "product" : "collection")} picked</strong>
                <span className="pvpc-pick__names" title={picked.titles.join(", ")}>
                  {picked.titles.slice(0, 2).join(", ")}
                  {picked.titles.length > 2 ? ` and ${picked.titles.length - 2} more` : ""}
                </span>
              </div>
              <button type="button" className="pvpc-pick__x" aria-label="Cancel" onClick={() => setPicked(null)}>
                ×
              </button>
            </div>
            <p className="pvpc-pick__ask">How should they get their content?</p>
            <div className="pvpc-pick__tiles">
              <button type="button" className="pvpc-pick__tile" disabled={busy} onClick={() => draft(picked.kind, picked.ids)}>
                <svg viewBox="0 0 64 40" aria-hidden="true">
                  <rect x="4" y="8" width="20" height="24" rx="3" className="is-on" />
                  <path d="M24 20h10M34 20l6-10h8M34 20h14M34 20l6 10h8" fill="none" />
                  <circle cx="52" cy="10" r="3" /><circle cx="52" cy="20" r="3" /><circle cx="52" cy="30" r="3" />
                </svg>
                <span className="pvpc-pick__title">Same content for all</span>
                <span className="pvpc-pick__text">One version, edited once, shown on all {picked.ids.length}.</span>
              </button>
              <button type="button" className="pvpc-pick__tile" disabled={busy} onClick={() => draft(picked.kind, picked.ids, { each: true })}>
                <svg viewBox="0 0 64 40" aria-hidden="true">
                  <rect x="6" y="6" width="14" height="28" rx="3" className="is-on" />
                  <rect x="25" y="6" width="14" height="28" rx="3" className="is-on" />
                  <rect x="44" y="6" width="14" height="28" rx="3" className="is-on" />
                </svg>
                <span className="pvpc-pick__title">Separate content for each</span>
                <span className="pvpc-pick__text">{picked.ids.length} versions, one per {picked.kind === "products" ? "product" : "collection"}, edited one by one.</span>
              </button>
            </div>
          </div>
        )}

        {check && (
          <CheckCard
            check={check}
            rows={rows ?? []}
            onEdit={open}
            onAdd={() => {
              setCheck(null);
              draft("products", [check.productId]);
            }}
            onClose={() => setCheck(null)}
          />
        )}
      </s-section>

      {rows === null ? (
        <s-section>
          <s-spinner accessibilityLabel="Loading" />
        </s-section>
      ) : rows.length === 0 ? (
        <s-section>
          <div className="pvpc__empty">
            <s-icon type={scopes.product ? "product" : "collection"} />
            <s-heading>Every {where} shows the same content</s-heading>
            <s-paragraph color="subdued">
              {scopes.product
                ? "Add products, or a rule like “Collection is Bags” or “Product tag is vegan”, then change the text, photos or list items they show."
                : "Add collections, then change the text, photos or links their pages show."}
            </s-paragraph>
          </div>
        </s-section>
      ) : (
        <s-section padding="none">
          <div className="pvpc__tools">
            <div className="pvpc__search">
              <PolarisField
                label="Search rows"
                hideLabel
                placeholder={scopes.product ? "Search products, collections, tags, fields…" : "Search collections, fields…"}
                value={query}
                onValue={(next) => {
                  setQuery(next);
                  setPage(1);
                }}
              />
            </div>
            <PolarisSelect
              label="Sort"
              hideLabel
              value={sort}
              options={[
                { value: "priority", label: "Sort: Priority" },
                { value: "updated", label: "Sort: Last updated" },
                { value: "name", label: "Sort: Name A–Z" },
              ]}
              onValue={(next) => setSort(next as typeof sort)}
            />
          </div>
          <div className="pvpc__filters">
            <Segmented
              label="Show"
              value={show}
              onValue={(next) => {
                setShow(next as typeof show);
                setPage(1);
              }}
              options={[
                { value: "all", label: `All ${counts.all}` },
                ...(scopes.product
                  ? [{ value: "products", icon: "product", label: `Products ${counts.products}` }]
                  : []),
                ...(scopes.collection && scopes.product
                  ? [{ value: "collections", icon: "collection", label: `Collection pages ${counts.collections}` }]
                  : []),
                ...(scopes.product
                  ? [{ value: "rule", icon: "filter", label: `Rules ${counts.rule}` }]
                  : []),
                ...(counts.empty
                  ? [
                      {
                        value: "empty",
                        label: `No changes yet ${counts.empty}`,
                      },
                    ]
                  : []),
              ]}
            />
            {filtered && (
              <s-button variant="tertiary" onClick={clear}>
                Clear filters
              </s-button>
            )}
          </div>
          <s-table>
            <s-table-header-row>
              <s-table-header listSlot="primary">Applies to</s-table-header>
              <s-table-header listSlot="labeled">Changes</s-table-header>
              <s-table-header listSlot="labeled">Updated</s-table-header>
              <s-table-header listSlot="secondary">
                <span className="pv-sr">Actions</span>
              </s-table-header>
            </s-table-header-row>
            <s-table-body>
              {shownRows.map((row) => {
                const isRule = row.target.kind === "rule";
                const ruleIndex = rules.findIndex((rule) => rule.id === row.id);
                const changed = changes(row);
                const missing = untranslated(type, row, locales);
                const menuId = `pvpc-menu-${row.id}`;
                return (
                  <s-table-row key={row.id}>
                    <s-table-cell>
                      <s-stack gap="small-100">
                        <s-stack
                          direction="inline"
                          gap="small-200"
                          alignItems="center"
                        >
                          <s-badge
                            tone={isRule ? "info" : undefined}
                            icon={isRule ? "filter" : row.target.kind === "collections" ? "collection" : "product"}
                          >
                            {isRule
                              ? `Rule ${ruleIndex + 1}`
                              : row.target.kind === "products"
                                ? plural(
                                    row.target.productIds.length,
                                    "product",
                                  )
                                : plural(
                                    row.target.kind === "collections"
                                      ? row.target.collectionIds.length
                                      : 0,
                                    "collection page",
                                  )}
                          </s-badge>
                          {/* Long rules are cut with "…" (full text on hover), so the table never scrolls sideways. */}
                          <button type="button" className="pvpc__name" title={nameOf(row)} onClick={() => open(row.id)}>
                            {nameOf(row)}
                          </button>
                        </s-stack>
                        {repeated.has(row.id) && (
                          <div className="pvpc__note">
                            <s-text color="subdued">
                              Listed twice: only one row can show. Delete the one you don&apos;t need.
                            </s-text>
                          </div>
                        )}
                      </s-stack>
                    </s-table-cell>
                    <s-table-cell>
                      {changed.length ? (
                        <s-stack gap="small-100">
                          <s-text>
                            {changed.slice(0, 2).map(labelOf).join(", ")}
                            {changed.length > 2 ? ` +${changed.length - 2}` : ""}
                          </s-text>
                          {missing.length > 0 && (
                            <s-text color="subdued">
                              To translate:{" "}
                              {missing.length > 2
                                ? `${missing.length} languages`
                                : missing.map((item) => item.name).join(", ")}
                            </s-text>
                          )}
                        </s-stack>
                      ) : (
                        <s-badge tone="warning">No changes yet</s-badge>
                      )}
                    </s-table-cell>
                    <s-table-cell>
                      <s-text color="subdued">{timeAgo(row.updatedAt)}</s-text>
                    </s-table-cell>
                    <s-table-cell>
                      <div className="pvpc__actions">
                        <s-button onClick={() => open(row.id)}>Edit</s-button>
                        <s-button
                          variant="tertiary"
                          icon="menu-horizontal"
                          commandFor={menuId}
                          accessibilityLabel={`More actions for ${nameOf(row)}`}
                        />
                        <s-menu
                          id={menuId}
                          accessibilityLabel={`Actions for ${nameOf(row)}`}
                        >
                          {isRule && ruleIndex > 0 && (
                            <s-button
                              icon="arrow-up"
                              onClick={() => void move(row.id, -1)}
                            >
                              Move up
                            </s-button>
                          )}
                          {isRule && ruleIndex < rules.length - 1 && (
                            <s-button
                              icon="arrow-down"
                              onClick={() => void move(row.id, 1)}
                            >
                              Move down
                            </s-button>
                          )}
                          {!isRule && (
                            <s-button
                              icon="duplicate"
                              onClick={() => void copyTo(row)}
                            >
                              {`Copy to other ${row.target.kind === "collections" ? "collections" : "products"}`}
                            </s-button>
                          )}
                          <s-button
                            icon="delete"
                            tone="critical"
                            onClick={() => {
                              setDeleting(row);
                              deleteModal.current?.showOverlay();
                            }}
                          >
                            Delete
                          </s-button>
                        </s-menu>
                      </div>
                    </s-table-cell>
                  </s-table-row>
                );
              })}
              {current === pages && !filtered && sort === "priority" && (
                <s-table-row>
                  <s-table-cell>
                    <s-stack
                      direction="inline"
                      gap="small-200"
                      alignItems="center"
                    >
                      <s-badge>Everything else</s-badge>
                      <s-text color="subdued">All other {scopes.collection ? "pages" : "products"}</s-text>
                    </s-stack>
                  </s-table-cell>
                  <s-table-cell>
                    <s-text color="subdued">
                      The section&apos;s own content
                    </s-text>
                  </s-table-cell>
                  <s-table-cell />
                  <s-table-cell />
                </s-table-row>
              )}
            </s-table-body>
          </s-table>
          {!found.length && (
            <div className="pvpc__empty">
              <s-paragraph color="subdued">
                No rows match these filters.
                {words.length > 0 &&
                  rules.length > 0 &&
                  " Looking for a product? It isn't listed by name when a rule covers it."}
              </s-paragraph>
              {words.length > 0 && rules.length > 0 && (
                <s-button onClick={checkOne}>
                  Pick the product to see its content
                </s-button>
              )}
            </div>
          )}
          {pages > 1 && (
            <div className="pvpc__pager">
              <Pager
                page={current}
                pages={pages}
                total={found.length}
                start={start}
                shown={shownRows.length}
                onPage={setPage}
                noun="rows"
              />
            </div>
          )}
        </s-section>
      )}

      {rows && rules.length > 0 && rows.length > 1 && (
        <s-text color="subdued">
          Picked products always win over rules. When a product matches several
          rules, the top rule wins: use Move up / Move down to change the order.
        </s-text>
      )}

      <s-modal id="pvpc-delete" heading={deleting ? `Delete the content for “${nameOf(deleting)}”?` : "Delete this content?"} ref={deleteModal}>
        <s-paragraph>
          {deleting && Object.keys(deleting.content).length
            ? `Its ${plural(Object.keys(deleting.content).length, "change")} and translations are removed, and these pages show the section's own content again.`
            : "It has no changes yet, so nothing changes on your store."}{" "}
          You can&apos;t undo this.
        </s-paragraph>
        <s-button slot="primary-action" variant="primary" tone="critical" loading={busy || undefined} onClick={() => void remove()}>
          Delete
        </s-button>
        <s-button slot="secondary-actions" commandFor="pvpc-delete" command="--hide">
          Cancel
        </s-button>
      </s-modal>

      <ui-modal id={MODAL_ID} variant="max">
        <ui-title-bar title="Custom data"></ui-title-bar>
      </ui-modal>
    </div>
  );
}

/** After a search found nothing: the row a product page uses, why, and what to do next. */
function CheckCard({
  check,
  rows,
  onEdit,
  onAdd,
  onClose,
}: {
  check: CheckResult;
  rows: ContentRow[];
  onEdit: (id: string) => void;
  onAdd: () => void;
  onClose: () => void;
}) {
  const find = (id: string) => rows.find((row) => row.id === id);
  const label = (row: ContentRow) => targetLabel(row.target);
  const winner = check.winner ? find(check.winner) : undefined;
  const names = (ids: string[]) =>
    ids
      .map(find)
      .filter((row): row is ContentRow => Boolean(row))
      .map((row) => `“${label(row)}”`)
      .join(", ");
  const lower = names(check.alsoMatches);
  const empty = names(check.empty);
  const own = [...check.empty]
    .map(find)
    .find((row) => row?.target.kind === "products");
  return (
    <div className="pvpc__check" role="status">
      <s-text color="subdued">On the page of</s-text>
      <s-heading>{check.title}</s-heading>
      <s-paragraph>
        {winner ? (
          <>
            Shoppers see the content of{" "}
            <s-text type="strong">“{label(winner)}”</s-text>, because{" "}
            {winner.target.kind === "products"
              ? "you picked this product there."
              : `it matches that rule (${targetLabel(winner.target)}).`}
          </>
        ) : (
          "Shoppers see the section's own content: nothing in this list changes it for this product."
        )}
      </s-paragraph>
      {lower && (
        <s-text color="subdued">
          Also matches {lower}, but only the first match counts.
        </s-text>
      )}
      {empty && (
        <s-text color="subdued">
          {empty} also covers it, but has no changes yet, so it does nothing.
        </s-text>
      )}
      <s-stack direction="inline" gap="small-200">
        {winner && (
          <s-button onClick={() => onEdit(winner.id)}>
            Edit this content
          </s-button>
        )}
        {own ? (
          <s-button onClick={() => onEdit(own.id)}>
            Fill in this product&apos;s own content
          </s-button>
        ) : (
          winner?.target.kind !== "products" && (
            <s-button onClick={onAdd}>Give it its own content</s-button>
          )
        )}
        <s-button variant="tertiary" onClick={onClose}>
          Close
        </s-button>
      </s-stack>
    </div>
  );
}
