import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ActionFunctionArgs, LoaderFunctionArgs, ShouldRevalidateFunction } from "react-router";
import { useFetcher, useLoaderData, useRevalidator, useSearchParams } from "react-router";
import { authenticate } from "../shopify.server";
import { shopIdOf, shopLanguages } from "../services/cart.server";
import { bundleStats, getBundle, publishBundle, saveBundleDraft, setBundleStatus, simulateCart } from "../services/bundles.server";
import type { Bundle, EvalLine } from "../../packages/bundle-core/src/types";
import { checkBundle } from "../../packages/bundle-core/src/compile";
import { stableJson } from "../cart/design";
import { useHistory } from "../cart/useHistory";
import { PhoneMock } from "../components/cart-gallery";
import { PolarisField, PolarisSelect, Segmented } from "../widgets/SettingsForm";
import { BundlePreview } from "../bundles/BundlePreview";
import { CatalogContext, type Catalog } from "../bundles/fields";
import { KIND_INFO, PATCH_KEYS, formatMoney, referencedIds, withVariant, type CatalogProduct } from "../bundles/lib";
import { blockDeepLink } from "../bundles/links";
import { previewPool, productsByIds } from "../bundles/products.server";
import { OfferTab } from "../bundles/OfferTab";
import { DesignTab } from "../bundles/DesignTab";
import { RulesTab } from "../bundles/RulesTab";
import { TranslationsTab } from "../bundles/TranslationsTab";
import { TestTab, testOf } from "../bundles/TestTab";
import { AnalyticsTab } from "../bundles/AnalyticsTab";
import { CartSimulator, type SimResult } from "../bundles/CartSimulator";
import type { StatDay } from "../bundles/stats";

const COLLECTIONS = `#graphql
  query BundleCollections($ids: [ID!]!) { nodes(ids: $ids) { ... on Collection { id title } } }
`;

export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const shopId = await shopIdOf(session.shop);
  const row = await getBundle(shopId, params.id ?? "");
  if (!row) throw new Response("Not found", { status: 404 });
  const ids = [...new Set([...referencedIds(row.draft), ...(row.published ? referencedIds(row.published) : [])])];
  const collectionIds = row.draft.target.collectionIds;
  const [pool, refs, languages, collections] = await Promise.all([
    previewPool(admin, session.shop),
    productsByIds(admin, ids),
    shopLanguages(admin),
    collectionIds.length
      ? admin
          .graphql(COLLECTIONS, { variables: { ids: collectionIds.map((id) => `gid://shopify/Collection/${id}`) } })
          .then((response) => response.json())
          .then(({ data }) =>
            Object.fromEntries(((data?.nodes ?? []) as ({ id: string; title: string } | null)[]).filter(Boolean).map((node) => [node!.id.replace(/\D+/g, ""), node!.title])),
          )
          .catch(() => ({}) as Record<string, string>)
      : Promise.resolve({} as Record<string, string>),
  ]);
  return {
    bundle: { id: row.id, code: row.code, kind: row.kind, status: row.status, updatedAt: row.updatedAt },
    draft: row.draft,
    published: row.published,
    pool,
    refs,
    languages,
    collections,
    blockUrl: blockDeepLink(session.shop, process.env.SHOPIFY_API_KEY || ""),
  };
};

type Intent = "save" | "publish" | "activate" | "pause" | "simulate" | "stats";

export const action = async ({ request, params }: ActionFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const shopId = await shopIdOf(session.shop);
  const id = params.id ?? "";
  const body = (await request.json()) as { intent: Intent; bundle?: unknown; lines?: EvalLine[]; days?: number; code?: string };
  try {
    switch (body.intent) {
      case "save": {
        const result = await saveBundleDraft(shopId, id, body.bundle);
        return result.ok ? { ok: true as const, intent: body.intent } : { ok: false as const, intent: body.intent, error: result.error };
      }
      case "publish": {
        if (body.bundle !== undefined) {
          const saved = await saveBundleDraft(shopId, id, body.bundle);
          if (!saved.ok) return { ok: false as const, intent: body.intent, error: saved.error };
        }
        const result = await publishBundle(admin, session.shop, id);
        return result.ok ? { ok: true as const, intent: body.intent } : { ok: false as const, intent: body.intent, error: result.error };
      }
      case "activate":
      case "pause": {
        const result = await setBundleStatus(admin, session.shop, id, body.intent === "activate" ? "active" : "paused");
        return result.ok ? { ok: true as const, intent: body.intent } : { ok: false as const, intent: body.intent, error: result.error };
      }
      case "simulate": {
        const discounts = simulateCart(body.bundle as Bundle, body.code ?? "", body.lines ?? []);
        return { ok: true as const, intent: body.intent, discounts };
      }
      case "stats": {
        const days = [7, 30, 90].includes(Number(body.days)) ? Number(body.days) : 30;
        const stats = await bundleStats(shopId, { bundleIds: [id], days });
        return { ok: true as const, intent: body.intent, days, daily: (stats[id]?.daily ?? []) as StatDay[] };
      }
    }
  } catch (error) {
    console.error(`Bundle ${body.intent} failed for ${session.shop}`, error);
    return {
      ok: false as const,
      intent: body.intent,
      error:
        body.intent === "publish"
          ? "Saved, but your store couldn't be updated yet. Publish again in a moment."
          : body.intent === "simulate"
            ? "The cart check couldn't run. Try again in a moment."
            : "Something went wrong. Please try again.",
    };
  }
  return { ok: false as const, intent: body.intent, error: "Unknown action" };
};

const SAVE_BAR_ID = "bundle-save-bar";
const SPLIT_KEY = "elx:bundle-split";
const SPLIT_DEFAULT = 48;
const clampSplit = (value: number) => Math.max(30, Math.min(66, value));

type Tab = "offer" | "design" | "rules" | "translations" | "test" | "analytics";
const TABS: Tab[] = ["offer", "design", "rules", "translations", "test", "analytics"];
type Device = "desktop" | "phone";

const STATUS: Record<string, { label: string; tone?: "success" | "warning" | "info" }> = {
  active: { label: "Active", tone: "success" },
  paused: { label: "Paused", tone: "warning" },
  scheduled: { label: "Scheduled", tone: "info" },
  draft: { label: "Draft" },
};

export default function BundleEditor() {
  const data = useLoaderData<typeof loader>();
  const history = useHistory<Bundle>(data.draft);
  const bundle = history.value;
  const [saved, setSaved] = useState<Bundle>(data.draft);
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = searchParams.get("tab") as Tab | null;
  const [tab, setTab] = useState<Tab>(initialTab && TABS.includes(initialTab) ? initialTab : "offer");
  const [device, setDevice] = useState<Device>("desktop");
  const [highlightMode, setHighlightMode] = useState(true);
  const [focusPart, setFocusPart] = useState<string | null>(null);
  const [editing, setEditing] = useState("main");
  const [previewProduct, setPreviewProduct] = useState<string>("");
  const [trLocale, setTrLocale] = useState(data.languages.find((language) => !language.primary)?.locale ?? "");
  const [collections, setCollections] = useState<Record<string, string>>(data.collections);
  const [days, setDays] = useState(30);
  const fetcher = useFetcher<typeof action>();
  const simFetcher = useFetcher<typeof action>();
  const statsFetcher = useFetcher<typeof action>();
  const revalidator = useRevalidator();
  const simModal = useRef<HTMLElementTagNameMap["s-modal"]>(null);
  const [simOpen, setSimOpen] = useState(0);
  const submitted = useRef<Bundle | null>(null);

  const dirty = bundle !== saved && stableJson(bundle) !== stableJson(saved);
  const busy = fetcher.state !== "idle";
  const pendingIntent = busy ? (fetcher.json as { intent?: Intent } | undefined)?.intent : undefined;
  const status = data.bundle.status;
  const live = status === "active" || status === "scheduled";
  const changedSinceLive = data.published ? stableJson(data.published) !== stableJson(bundle) : true;
  const problems = useMemo(() => checkBundle(bundle), [bundle]);
  const currency = data.pool.currency;
  const format = useCallback((minor: number) => formatMoney(minor, data.pool.moneyFormat, currency), [data.pool.moneyFormat, currency]);

  // ---- Catalog: store products + referenced + picked ----
  const [extra, setExtra] = useState<CatalogProduct[]>(data.refs);
  const byId = useMemo(() => {
    const map: Record<string, CatalogProduct> = {};
    for (const product of [...data.pool.products, ...extra]) map[product.id] = product;
    return map;
  }, [data.pool.products, extra]);
  const catalog: Catalog = useMemo(
    () => ({
      byId,
      add: (products) => setExtra((current) => [...current.filter((one) => !products.some((product) => product.id === one.id)), ...products]),
      format,
      focus: setFocusPart,
    }),
    [byId, format],
  );

  // ---- Editing the main offer or an A/B variant ----
  const view = editing === "main" ? bundle : withVariant(bundle, editing);
  const change = useCallback(
    (next: Bundle, key?: string) => {
      if (editing === "main") return history.set(next, key);
      history.set((base) => {
        const variant = base.test?.variants.find((item) => item.id === editing);
        if (!variant) return next;
        const patch: Record<string, unknown> = {};
        const main: Bundle = { ...next };
        for (const name of PATCH_KEYS) {
          if (stableJson(next[name]) !== stableJson(base[name])) patch[name] = next[name];
          (main as unknown as Record<string, unknown>)[name] = base[name];
        }
        const test = next.test ?? base.test!;
        return {
          ...main,
          test: { ...test, variants: test.variants.map((item) => (item.id === editing ? { ...item, patch: patch as typeof item.patch } : item)) },
        };
      }, key);
    },
    [editing, history],
  );
  // A removed variant can't stay the one being edited.
  useEffect(() => {
    if (editing !== "main" && !bundle.test?.variants.some((variant) => variant.id === editing)) setEditing("main");
  }, [bundle.test, editing]);

  const submit = useCallback(
    (intent: Intent) => {
      const withBundle = intent === "save" || intent === "publish";
      submitted.current = withBundle ? history.value : null;
      fetcher.submit(JSON.stringify({ intent, bundle: withBundle ? history.value : undefined }), { method: "post", encType: "application/json" });
    },
    [fetcher, history.value],
  );

  // Save Bar.
  useEffect(() => {
    if (dirty) void shopify.saveBar.show(SAVE_BAR_ID);
    else void shopify.saveBar.hide(SAVE_BAR_ID);
  }, [dirty]);
  useEffect(() => () => void shopify.saveBar.hide(SAVE_BAR_ID), []);

  // Results.
  const handled = useRef<unknown>(null);
  useEffect(() => {
    const result = fetcher.data;
    if (!result || fetcher.state !== "idle" || handled.current === result) return;
    handled.current = result;
    if (!result.ok) {
      shopify.toast.show("error" in result ? result.error : "Something went wrong.", { isError: true });
      return;
    }
    if ((result.intent === "save" || result.intent === "publish") && submitted.current) setSaved(submitted.current);
    if (result.intent === "publish" || result.intent === "activate" || result.intent === "pause") revalidator.revalidate();
    shopify.toast.show(
      result.intent === "publish"
        ? "Bundle published. It's live on your store."
        : result.intent === "activate"
          ? "Bundle is active"
          : result.intent === "pause"
            ? "Bundle paused. Shoppers don't see it now."
            : "Bundle saved",
    );
  }, [fetcher.data, fetcher.state, revalidator]);

  // "?new=1" after creating.
  useEffect(() => {
    if (!searchParams.get("new")) return;
    setSearchParams(
      (params) => {
        params.delete("new");
        return params;
      },
      { replace: true },
    );
    shopify.toast.show("Bundle created. Pick your products, then publish.");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Stats for the A/B and Analytics tabs.
  const wantDays = tab === "test" ? 30 : days;
  const stats = statsFetcher.data && "daily" in statsFetcher.data && statsFetcher.data.days === wantDays ? statsFetcher.data.daily : null;
  const statsError = statsFetcher.data && !statsFetcher.data.ok && statsFetcher.data.intent === "stats";
  useEffect(() => {
    if (tab !== "test" && tab !== "analytics") return;
    if (statsFetcher.state !== "idle") return;
    if (statsFetcher.data && "days" in statsFetcher.data && statsFetcher.data.days === wantDays) return;
    statsFetcher.submit(JSON.stringify({ intent: "stats", days: wantDays }), { method: "post", encType: "application/json" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, wantDays]);

  // ⌘Z / ⇧⌘Z, ⌘S.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey)) return;
      const key = event.key.toLowerCase();
      if (key === "s") {
        event.preventDefault();
        if (dirty && !busy) submit("save");
        return;
      }
      if (key !== "z") return;
      const path = event.composedPath() as HTMLElement[];
      if (path.some((element) => element?.matches?.("input, textarea, [contenteditable]"))) return;
      event.preventDefault();
      if (event.shiftKey) history.redo();
      else history.undo();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // ---- Layout: settings | splitter | sticky preview ----
  const [split, setSplit] = useState(SPLIT_DEFAULT);
  const [dragging, setDragging] = useState(false);
  const body = useRef<HTMLDivElement>(null);
  const header = useRef<HTMLElement>(null);
  const [headerHeight, setHeaderHeight] = useState(80);
  useEffect(() => {
    try {
      const stored = Number(localStorage.getItem(SPLIT_KEY));
      if (stored) setSplit(clampSplit(stored));
    } catch {
      // Private mode: default split.
    }
  }, []);
  const keepSplit = (value: number) => {
    const next = clampSplit(value);
    setSplit(next);
    try {
      localStorage.setItem(SPLIT_KEY, String(Math.round(next)));
    } catch {
      // Not remembered.
    }
  };
  const startDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    const box = body.current?.getBoundingClientRect();
    if (!box) return;
    event.preventDefault();
    setDragging(true);
    const move = (moveEvent: PointerEvent) => keepSplit(((moveEvent.clientX - box.left) / box.width) * 100);
    const stop = () => {
      setDragging(false);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", stop);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", stop);
  };
  useEffect(() => {
    const element = header.current;
    if (!element) return;
    const observer = new ResizeObserver(() => setHeaderHeight(element.offsetHeight));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // ---- Preview ----
  const targetProducts = bundle.target.productIds.map((id) => byId[id]).filter(Boolean) as CatalogProduct[];
  const previewChoices = [...targetProducts, ...data.pool.products.filter((product) => !bundle.target.productIds.includes(product.id))];
  const shownProduct = previewProduct && byId[previewProduct] ? previewProduct : (targetProducts[0]?.id ?? data.pool.products[0]?.id ?? "");
  const previewLocale = tab === "translations" && trLocale ? trLocale : undefined;
  const test = testOf(bundle);
  const frame = (
    <BundlePreview
      bundle={view}
      code={data.bundle.code}
      catalog={Object.values(byId)}
      productId={shownProduct}
      device={device}
      moneyFormat={data.pool.moneyFormat}
      currency={currency}
      locale={previewLocale}
      interactive
      highlight={highlightMode ? focusPart : null}
      label={`${bundle.name} preview`}
    />
  );

  const statusInfo = STATUS[status] ?? STATUS.draft;
  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(data.bundle.code);
      shopify.toast.show("Bundle code copied");
    } catch {
      shopify.toast.show(data.bundle.code);
    }
  };

  return (
    <s-page heading={bundle.name} inlineSize="large">
      <s-link slot="breadcrumb-actions" href="/app/bundles">
        Bundles
      </s-link>

      <ui-save-bar id={SAVE_BAR_ID}>
        <button {...({ variant: "primary" } as object)} onClick={() => submit("save")} disabled={busy || undefined}>
          Save
        </button>
        <button onClick={() => history.reset(saved)} disabled={busy || undefined}>
          Discard
        </button>
      </ui-save-bar>

      <CatalogContext.Provider value={catalog}>
        <div className={`pve pvb${dragging ? " is-dragging" : ""}`} style={{ ["--pve-split" as string]: `${split}%`, ["--pve-top" as string]: `${headerHeight + 12}px` }}>
          <header className="pve-head" ref={header}>
            <s-stack direction="inline" gap="small-200" alignItems="center">
              <div className="pvb-name">
                <PolarisField label="Bundle name (only you see it)" hideLabel value={bundle.name} onValue={(name) => history.set({ ...bundle, name }, "name")} />
              </div>
              <s-badge>{KIND_INFO[bundle.kind].short}</s-badge>
              <s-badge tone={statusInfo.tone}>{live && changedSinceLive ? `${statusInfo.label} · changes not published` : statusInfo.label}</s-badge>
              <button type="button" className="pvb-code" onClick={() => void copyCode()} title="Copy the bundle code">
                {data.bundle.code}
                <s-icon type="clipboard" size="small" />
              </button>
              {dirty && <s-badge tone="warning">Unsaved</s-badge>}
            </s-stack>
            <s-stack direction="inline" gap="small-200" alignItems="center" justifyContent="end">
              <s-button variant="tertiary" icon="undo" onClick={history.undo} disabled={!history.canUndo || undefined} accessibilityLabel="Undo (⌘Z)" />
              <s-button variant="tertiary" icon="redo" onClick={history.redo} disabled={!history.canRedo || undefined} accessibilityLabel="Redo (⇧⌘Z)" />
              <s-button
                icon="cart"
                onClick={() => {
                  setSimOpen((n) => n + 1);
                  window.setTimeout(() => simModal.current?.showOverlay(), 0);
                }}
              >
                Test a cart
              </s-button>
              {live ? (
                <s-button icon="pause-circle" onClick={() => submit("pause")} loading={pendingIntent === "pause" || undefined} disabled={busy || undefined}>
                  Pause
                </s-button>
              ) : (
                status === "paused" &&
                data.published && (
                  <s-button icon="play-circle" onClick={() => submit("activate")} loading={pendingIntent === "activate" || undefined} disabled={busy || undefined}>
                    Activate
                  </s-button>
                )
              )}
              <s-button onClick={() => submit("save")} disabled={!dirty || busy || undefined} loading={pendingIntent === "save" || undefined} accessibilityLabel="Save (⌘S)">
                Save
              </s-button>
              <s-button
                variant="primary"
                onClick={() => {
                  if (problems.length) shopify.toast.show(problems[0], { isError: true });
                  else submit("publish");
                }}
                disabled={(live && !changedSinceLive && !dirty) || busy || undefined}
                loading={pendingIntent === "publish" || undefined}
              >
                {live ? "Publish changes" : "Publish"}
              </s-button>
            </s-stack>
          </header>

          <div className="pve-body" ref={body}>
            <div className="pve-settings">
              <div className="pve-tools">
                <Segmented
                  label="Editor"
                  value={tab}
                  onValue={(next) => setTab(next as Tab)}
                  options={[
                    { value: "offer", icon: "discount", label: "Offer" },
                    { value: "design", icon: "paint-brush-flat", label: "Design" },
                    { value: "rules", icon: "settings", label: "Rules" },
                    { value: "translations", icon: "language", label: "Translations" },
                    { value: "test", icon: "chart-vertical", label: "A/B test" },
                    { value: "analytics", icon: "chart-line", label: "Analytics" },
                  ]}
                />
              </div>

              {editing !== "main" && (tab === "offer" || tab === "design") && (
                <s-banner tone="info">
                  Editing {test.variants.find((variant) => variant.id === editing)?.name ?? "a variant"}: changes to tiers, deals, words and design apply to this variant only.{" "}
                  <s-link onClick={() => setEditing("main")}>Back to the main offer</s-link>
                </s-banner>
              )}
              {problems.length > 0 && tab !== "test" && tab !== "analytics" && (
                <s-banner tone="warning" heading="Before you publish">
                  <ul className="pvb-proof">
                    {problems.map((problem) => (
                      <li key={problem}>{problem}</li>
                    ))}
                  </ul>
                </s-banner>
              )}

              {tab === "offer" && <OfferTab bundle={view} change={change} onRules={() => setTab("rules")} />}
              {tab === "design" && <DesignTab bundle={view} change={change} />}
              {tab === "rules" && (
                <RulesTab
                  bundle={bundle}
                  change={(next, key) => history.set(next, key)}
                  collections={collections}
                  onCollections={(found) => setCollections((current) => ({ ...current, ...Object.fromEntries(found.map((one) => [one.id, one.title])) }))}
                  blockUrl={data.blockUrl}
                />
              )}
              {tab === "translations" && (
                <TranslationsTab bundle={bundle} change={(next, key) => history.set(next, key)} languages={data.languages} locale={trLocale} onLocale={setTrLocale} />
              )}
              {tab === "test" && (
                <TestTab
                  bundle={bundle}
                  change={(next, key) => history.set(next, key)}
                  editing={editing}
                  onEdit={(variant) => {
                    setEditing(variant);
                    if (variant !== "main") shopify.toast.show("Now editing the variant: change its offer or design.");
                  }}
                  stats={stats}
                  loading={statsFetcher.state !== "idle"}
                  format={format}
                  published={Boolean(data.published)}
                />
              )}
              {tab === "analytics" && (
                <AnalyticsTab days={days} onDays={setDays} stats={stats} loading={statsFetcher.state !== "idle"} currency={currency} format={format} published={Boolean(data.published)} />
              )}
              {statsError && (tab === "test" || tab === "analytics") && <s-banner tone="critical">The numbers couldn&apos;t load. Try again in a moment.</s-banner>}
            </div>

            {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions */}
            <div
              className="pve-split"
              role="separator"
              aria-orientation="vertical"
              aria-label="Resize settings and preview"
              aria-valuenow={Math.round(split)}
              aria-valuemin={30}
              aria-valuemax={66}
              // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
              tabIndex={0}
              title="Drag to resize · double-click to reset"
              onPointerDown={startDrag}
              onDoubleClick={() => keepSplit(SPLIT_DEFAULT)}
              onKeyDown={(event) => {
                if (event.key === "ArrowLeft") keepSplit(split - 2);
                if (event.key === "ArrowRight") keepSplit(split + 2);
              }}
            >
              <span aria-hidden="true" />
            </div>

            <section className="pve-preview" aria-label="Live preview">
              <div className="pve-preview__bar">
                <Segmented
                  toolbar
                  label="Preview size"
                  value={device}
                  onValue={(next) => setDevice(next as Device)}
                  options={[
                    { value: "desktop", icon: "desktop", title: "Desktop", label: <span className="pve-lbl">Desktop</span> },
                    { value: "phone", icon: "mobile", title: "Phone", label: <span className="pve-lbl">Phone</span> },
                  ]}
                />
                <Segmented
                  toolbar
                  label="Preview mode"
                  value={highlightMode ? "highlight" : "preview"}
                  onValue={(next) => setHighlightMode(next === "highlight")}
                  options={[
                    { value: "preview", icon: "view", title: "Preview: use it like a shopper", label: <span className="pve-lbl">Preview</span> },
                    { value: "highlight", icon: "target", title: "Highlight the part you're editing", label: <span className="pve-lbl">Highlight</span> },
                  ]}
                />
                {previewChoices.length > 1 && (
                  <div className="pvb-pick">
                    <PolarisSelect
                      label="Preview product"
                      hideLabel
                      value={shownProduct}
                      options={previewChoices.slice(0, 30).map((product) => ({ value: product.id, label: product.title }))}
                      onValue={setPreviewProduct}
                    />
                  </div>
                )}
              </div>
              <div className="pve-preview__view">
                <div className={`pvb-stagewrap is-${device}`}>
                  {device === "phone" ? <PhoneMock className="pcg-phone--editor pvb-phone">{frame}</PhoneMock> : <div className="pvb-buybox">{frame}</div>}
                </div>
              </div>
              <div className="pve-preview__foot">
                <s-text color="subdued">
                  {editing !== "main"
                    ? `Showing ${test.variants.find((variant) => variant.id === editing)?.name ?? "the variant"}.`
                    : previewLocale
                      ? `Preview in ${data.languages.find((language) => language.locale === previewLocale)?.name ?? previewLocale}.`
                      : data.pool.isSample
                        ? "Sample products: your store has none yet."
                        : "Click it like a shopper. Add to cart is simulated."}
                </s-text>
              </div>
            </section>
          </div>
        </div>

        <s-modal id="bundle-sim" heading="Test a cart" size="large" ref={simModal}>
          {simOpen > 0 && (
            <CartSimulator
              key={simOpen}
              bundle={bundle}
              code={data.bundle.code}
              live={live && !changedSinceLive}
              running={simFetcher.state !== "idle"}
              result={
                simFetcher.data
                  ? "discounts" in simFetcher.data
                    ? ({ ok: true, discounts: simFetcher.data.discounts } as SimResult)
                    : ({ ok: false, error: "error" in simFetcher.data ? simFetcher.data.error : "The cart check failed." } as SimResult)
                  : null
              }
              onRun={(lines) =>
                simFetcher.submit(JSON.stringify({ intent: "simulate", bundle: history.value, code: data.bundle.code, lines }), { method: "post", encType: "application/json" })
              }
            />
          )}
          <s-button slot="primary-action" commandFor="bundle-sim" command="--hide">
            Done
          </s-button>
        </s-modal>
      </CatalogContext.Provider>
    </s-page>
  );
}

/** Save keeps the editor's own state; stats/simulate never reload. Publish and status changes reload the status. */
export const shouldRevalidate: ShouldRevalidateFunction = ({ json, defaultShouldRevalidate }) => {
  const intent = (json as { intent?: string } | undefined)?.intent;
  if (intent === "save" || intent === "simulate" || intent === "stats") return false;
  return defaultShouldRevalidate;
};
