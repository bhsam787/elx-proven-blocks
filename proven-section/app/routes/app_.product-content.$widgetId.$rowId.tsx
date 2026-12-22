import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { HeadersFunction, LinksFunction, LoaderFunctionArgs, ShouldRevalidateFunction } from "react-router";
import { useLoaderData, useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { AppProvider } from "@shopify/shopify-app-react-router/react";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { customCssOf } from "../services/widgets.server";
import { sectionPreview, storeContext, withPageCollection, withPageProduct } from "../services/preview.server";
import { getContent, resolveTarget } from "../services/product-content.server";
import { otherLocales } from "../services/locales.server";
import { productsByIds } from "../bundles/products.server";
import { pickCollections, pickProducts } from "../bundles/lib";
import { cleanSettings, usableTranslations, type Settings } from "../widgets/registry";
import { DESIGN_KEY, designCss } from "../widgets/design";
import { PLACE_KEY } from "../widgets/placement";
import { ignoredSettings } from "../widgets/ignoredSettings";
import { findSection } from "../sections/catalog";
import { scopeCss } from "../css/scope";
import { PolarisField, PolarisSelect, Segmented, SettingsForm, TranslationField } from "../widgets/SettingsForm";
import { ProductPreviewPane } from "../widgets/ProductPreviewPane";
import { contentApi } from "../widgets/ProductContentPanel";
import {
  contentDefs,
  contentDiff,
  fieldName,
  moveRowTranslations,
  plural,
  RULE_FIELDS,
  rowSettings,
  rowTextIds,
  targetLabel,
  type ContentRule,
  type ContentTarget,
  type FieldMoves,
  type RuleField,
} from "../widgets/productContent";
import appStyles from "../styles/app.css?url";
import editorStyles from "../styles/p-editor.css?url";

/**
 * Custom data row editor: which products (picked or a rule) or collection pages, and
 * what they show instead of the section's own content. Opened by the editor's Custom data tab in an
 * App Bridge max modal; posts `elx:pc-done` to close.
 */
export const links: LinksFunction = () => [
  { rel: "stylesheet", href: appStyles },
  { rel: "stylesheet", href: editorStyles },
];

type Sample = { id: string; title: string; image: string | null };
const samplesOf = (target: Extract<ContentTarget, { kind: "collections" }>): Sample[] =>
  target.collectionIds.map((id) => ({ id, title: target.labels?.[id] || `Collection ${id}`, image: null }));

export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const shop = await prisma.shop.findUniqueOrThrow({ where: { shop: session.shop }, select: { id: true } });
  const [widget, row, cssById] = await Promise.all([
    prisma.widget.findFirst({ where: { id: params.widgetId ?? "", shopId: shop.id } }),
    getContent(shop.id, params.rowId ?? ""),
    customCssOf([params.widgetId ?? ""]),
  ]);
  if (!widget || !row || row.widgetId !== widget.id) throw new Response("Not found", { status: 404 });
  const { [DESIGN_KEY]: design, ...rest } = cleanSettings(widget.type, widget.settings as Settings);
  const base = { ...rest };
  delete base[PLACE_KEY];
  const css = [designCss(design), cssById[widget.id] ?? ""].filter(Boolean).join("\n");
  // The products this row covers (a rule: the first matches), for the preview picker.
  const resolved = await resolveTarget(admin, row.target).catch(() => ({ ids: [] as string[], capped: false }));
  const collections = row.target.kind === "collections" ? row.target : null;
  const products = collections ? [] : await productsByIds(admin, resolved.ids.slice(0, 30));
  const samples: Sample[] = collections ? samplesOf(collections) : products.map(({ id, title, image }) => ({ id, title, image }));
  const [context, locales] = await Promise.all([storeContext(admin, session.shop), otherLocales(admin)]);
  const first = products[0];
  return {
    apiKey: process.env.SHOPIFY_API_KEY || "",
    widget: { id: widget.id, code: widget.code, name: widget.name, type: widget.type },
    typeName: findSection(widget.type)?.name ?? widget.type,
    base,
    /** The section's own translations. */
    translations: usableTranslations(widget.type, base, widget.translations),
    locales,
    css,
    row,
    count: resolved.ids.length,
    capped: resolved.capped,
    samples,
    defs: contentDefs(widget.type),
    hidden: ignoredSettings(widget.type, base.look),
    preview:
      (await sectionPreview(widget.type, collections ? withPageCollection(context, samples[0]?.title ?? "Collection") : first ? withPageProduct(context, first) : context, {
        settings: { ...base, ...row.content },
        page: collections ? "collection" : "product",
        css: scopeCss(css, "PREVIEW"),
        interactive: true,
      })) ?? "",
  };
};

export default function ProductContentRoute() {
  const data = useLoaderData<typeof loader>();
  return (
    <AppProvider apiKey={data.apiKey}>
      <RowEditor />
    </AppProvider>
  );
}

const done = (message?: string, isError = false) => window.parent?.postMessage({ type: "elx:pc-done", message, isError }, window.location.origin);

function RowEditor() {
  const data = useLoaderData<typeof loader>();
  const { widget, base, defs, locales } = data;
  const [target, setTarget] = useState<ContentTarget>(data.row.target);
  const [content, setContent] = useState<Settings>(data.row.content);
  const [allTranslations, setTranslations] = useState<Record<string, Settings>>(data.row.translations);
  // What gets saved: only texts this row changes (blank = the main-language text).
  const translations = useMemo(() => usableTranslations(widget.type, content, allTranslations), [widget.type, content, allTranslations]);
  const [saving, setSaving] = useState(false);
  const snapshot = JSON.stringify({ target, content, translations });
  const [saved, setSaved] = useState(snapshot);
  const dirty = snapshot !== saved;

  /* ---------------------------------------------- who it applies to */
  const [match, setMatch] = useState({ count: data.count, capped: data.capped, samples: data.samples, loading: false });
  const firstTarget = useRef(true);
  useEffect(() => {
    if (firstTarget.current) {
      firstTarget.current = false;
      return;
    }
    setMatch((current) => ({ ...current, loading: true }));
    const timer = window.setTimeout(async () => {
      const result = await contentApi<{ count: number; capped: boolean; sample: Sample[] }>({ intent: "count", target });
      setMatch({ count: result.count ?? 0, capped: Boolean(result.capped), samples: result.sample ?? [], loading: false });
    }, 450);
    return () => window.clearTimeout(timer);
  }, [target]);

  const [values, setValues] = useState<{ type: string[]; vendor: string[]; tag: string[] } | null>(null);
  useEffect(() => {
    if (target.kind !== "rule" || values) return;
    void contentApi<{ values: { type: string[]; vendor: string[]; tag: string[] } }>({ intent: "values" }).then((result) => setValues(result.values ?? { type: [], vendor: [], tag: [] }));
  }, [target.kind, values]);

  const changeProducts = async () => {
    if (target.kind !== "products") return;
    const picked = await pickProducts(target.productIds, true);
    if (!picked) return;
    setTarget({ kind: "products", productIds: picked.map((product) => product.id), labels: Object.fromEntries(picked.map((product) => [product.id, product.title])) });
  };
  const changeCollections = async () => {
    if (target.kind !== "collections") return;
    const picked = await pickCollections(target.collectionIds);
    if (!picked) return;
    setTarget({ kind: "collections", collectionIds: picked.map((item) => item.id), labels: Object.fromEntries(picked.map((item) => [item.id, item.title])) });
  };
  // Rows never change between products and collection pages.
  const isCollections = target.kind === "collections";
  const noun = isCollections ? "collection" : "product";
  const setRules = (rules: ContentRule[]) => target.kind === "rule" && setTarget({ ...target, rules });
  const addCondition = () => target.kind === "rule" && setRules([...target.rules, { field: "collection", value: "" }]);
  const pickCollection = async (index: number) => {
    if (target.kind !== "rule") return;
    const picked = await pickCollections([target.rules[index].value].filter(Boolean));
    if (!picked?.length) return;
    // Several collections picked: one condition each ("any of" covers them all).
    const next = [...target.rules];
    next.splice(index, 1, ...picked.map((collection) => ({ field: "collection" as const, value: collection.id, label: collection.title })));
    setTarget({ ...target, rules: next, match: picked.length > 1 ? "any" : target.match });
  };

  /* --------------------------------------------------------- content */
  const valuesNow = useMemo(() => ({ ...base, ...content }), [base, content]);
  const edit = (patch: Settings) => setContent(contentDiff(widget.type, base, { ...valuesNow, ...patch }));
  const changed = Object.keys(content);
  const labelOf = (id: string) => fieldName(defs, id);
  const reset = (id: string) => {
    const next = { ...content };
    delete next[id];
    setContent(next);
    setTranslations((current) => Object.fromEntries(Object.entries(current).map(([key, values]) => [key, { ...values, [id]: "" }])));
  };
  const resetAll = () => {
    setContent({});
    setTranslations({});
  };
  /** A moved or removed list item takes its translations along. */
  const moveItems = (patch: Settings, moves: FieldMoves) => {
    const next = contentDiff(widget.type, base, { ...valuesNow, ...patch });
    setContent(next);
    setTranslations(moveRowTranslations(translations, moves, content, next, data.translations));
  };

  /* ---------------------------------------------------- translations */
  const [view, setView] = useState<"content" | "translate">("content");
  const [locale, setLocale] = useState(locales[0]?.locale ?? "");
  const translating = view === "translate" && Boolean(locale);
  const textIds = useMemo(() => rowTextIds(widget.type, content), [widget.type, content]);
  // The preview follows: the main language, or the language being translated.
  const shown = useMemo(
    () =>
      translating
        ? rowSettings(
            { type: widget.type, s: base, l: { [locale]: { ...base, ...data.translations[locale] } } },
            { content, translations },
            locale,
          )
        : valuesNow,
    [translating, widget.type, base, locale, data.translations, content, translations, valuesNow],
  );

  /* --------------------------------------------------------- preview */
  const [productId, setProductId] = useState<string | undefined>(data.samples[0]?.id);
  useEffect(() => {
    if (productId && match.samples.some((sample) => sample.id === productId)) return;
    setProductId(match.samples[0]?.id);
  }, [match.samples, productId]);
  const [html, setHtml] = useState(data.preview);
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch("/app/api/preview", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({ type: widget.type, settings: shown, source: "store", css: data.css, ...(isCollections ? { page: "collection", collection: match.samples.find((sample) => sample.id === productId)?.title ?? "Collection" } : { page: "product", product: productId }) }),
        });
        const result = (await response.json()) as { html: string | null };
        if (result.html) setHtml(result.html);
      } catch {
        // A newer render replaced this one.
      }
    }, 300);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown, productId, widget.type, data.css]);

  /* ------------------------------------------------------------ save */
  const save = useCallback(
    async (close: boolean) => {
      setSaving(true);
      const result = await contentApi({ intent: "update", widgetId: widget.id, id: data.row.id, target, content, translations });
      setSaving(false);
      if (!result.ok) return shopify.toast.show(result.error ?? "Couldn't save.", { isError: true });
      setSaved(snapshot);
      const message = result.publishError ?? (changed.length ? `Saved. These ${noun === "product" ? "products" : "collection pages"} show it now.` : "Saved");
      if (close) done(message, Boolean(result.publishError));
      else shopify.toast.show(message, result.publishError ? { isError: true, duration: 8000 } : undefined);
    },
    [widget.id, data.row.id, target, content, translations, snapshot, changed.length, noun],
  );
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key === "s") {
        event.preventDefault();
        void save(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [save]);

  const isRule = target.kind === "rule";
  const fieldLabel = (field: RuleField) => RULE_FIELDS.find((item) => item.value === field)?.label ?? field;

  return (
    <div className="pvpe">
      <header className="pvpe__head">
        <s-stack gap="none">
          <s-heading>{targetLabel(target)}</s-heading>
          <s-text color="subdued">
            {data.typeName} · {widget.code} · {match.loading ? `Counting ${noun}s…` : `${plural(match.count, noun)}${match.capped ? " (limit reached)" : ""}`}
          </s-text>
        </s-stack>
        <s-stack direction="inline" gap="small-200">
          <s-button onClick={() => done()}>{dirty ? "Discard" : "Close"}</s-button>
          <s-button variant="primary" onClick={() => void save(true)} loading={saving || undefined} disabled={(!dirty && !saving) || undefined}>
            Save
          </s-button>
        </s-stack>
      </header>

      <div className="pvpe__body">
        <div className="pvpe__side">
          <s-section heading="Applies to">
            <s-stack gap="base">
              {isRule ? (
                <>
                  <Segmented
                    label="Match"
                    value={target.kind === "rule" ? target.match : "any"}
                    onValue={(next) => target.kind === "rule" && setTarget({ ...target, match: next === "all" ? "all" : "any" })}
                    options={[
                      { value: "any", label: "Any condition" },
                      { value: "all", label: "All conditions" },
                    ]}
                  />
                  {target.rules.map((rule, index) => (
                    <div className="pvpe__rule" key={index}>
                      <PolarisSelect
                        label="Field"
                        hideLabel
                        value={rule.field}
                        options={RULE_FIELDS.map((field) => ({ value: field.value, label: field.label }))}
                        onValue={(next) => setRules(target.rules.map((item, i) => (i === index ? { field: next as RuleField, value: "" } : item)))}
                      />
                      <span className="pvpe__is">is</span>
                      {rule.field === "collection" ? (
                        <s-button onClick={() => void pickCollection(index)} icon="collection">
                          {rule.label || (rule.value ? "Collection" : "Pick a collection")}
                        </s-button>
                      ) : values && values[rule.field].length ? (
                        <PolarisSelect
                          label={fieldLabel(rule.field)}
                          hideLabel
                          value={rule.value || "__pick"}
                          options={[
                            ...(rule.value ? [] : [{ value: "__pick", label: `Pick a ${fieldLabel(rule.field).toLowerCase()}` }]),
                            ...values[rule.field].map((value) => ({ value, label: value })),
                          ]}
                          onValue={(next) => next !== "__pick" && setRules(target.rules.map((item, i) => (i === index ? { ...item, value: next } : item)))}
                        />
                      ) : (
                        <PolarisField
                          label={fieldLabel(rule.field)}
                          hideLabel
                          value={rule.value}
                          placeholder={rule.field === "tag" ? "e.g. vegan" : rule.field === "type" ? "e.g. Bags" : "e.g. Brand name"}
                          onValue={(next) => setRules(target.rules.map((item, i) => (i === index ? { ...item, value: next } : item)))}
                        />
                      )}
                      <s-button
                        variant="tertiary"
                        icon="delete"
                        accessibilityLabel="Remove condition"
                        onClick={() => setRules(target.rules.filter((_, i) => i !== index))}
                      />
                    </div>
                  ))}
                  <s-stack direction="inline">
                    <s-button icon="plus" onClick={addCondition}>
                      Add condition
                    </s-button>
                  </s-stack>
                </>
              ) : (
                <>
                  <div className="pvpe__chips">
                    {(target.kind === "products" ? target.productIds : target.kind === "collections" ? target.collectionIds : []).map((id) => (
                      <Chip
                        key={id}
                        label={target.labels?.[id] || `${isCollections ? "Collection" : "Product"} ${id}`}
                        removeLabel={`Remove ${noun}`}
                        onRemove={() => {
                          if (target.kind === "products") setTarget({ ...target, productIds: target.productIds.filter((item) => item !== id) });
                          if (target.kind === "collections") setTarget({ ...target, collectionIds: target.collectionIds.filter((item) => item !== id) });
                        }}
                      />
                    ))}
                  </div>
                  <s-stack direction="inline">
                    <s-button icon={noun} onClick={() => void (isCollections ? changeCollections() : changeProducts())}>
                      Change {noun}s
                    </s-button>
                  </s-stack>
                </>
              )}
              <s-text color="subdued">
                {isCollections && match.count
                  ? `Shows on ${plural(match.count, "collection page")}.`
                  : match.loading
                  ? "Counting products…"
                  : match.count
                    ? `Matches ${plural(match.count, "product")}${match.capped ? " (only the first 5,000 get it)" : ""}.`
                    : isRule
                      ? "No products match yet."
                      : `Pick at least one ${noun}.`}
                {isRule ? " Picked products in other rows win over this rule." : ""}
              </s-text>
            </s-stack>
          </s-section>

          {locales.length > 0 && (
            <Segmented
              label="Content or translations"
              value={view}
              onValue={(next) => setView(next as typeof view)}
              options={[
                { value: "content", icon: "text-block", label: "Content" },
                { value: "translate", icon: "language", label: "Translations" },
              ]}
            />
          )}

          {translating ? (
            <s-section heading="Translations">
              <s-stack gap="base">
                <s-paragraph color="subdued">
                  Translate the texts you changed here. Everything else uses the section&apos;s own translations.
                </s-paragraph>
                <PolarisSelect
                  label="Language"
                  value={locale}
                  options={locales.map((item) => ({ value: item.locale, label: item.name }))}
                  details="Blank fields show your main-language text. The preview shows this language."
                  onValue={setLocale}
                />
                {textIds.map((id) => (
                  <TranslationField
                    key={`${locale}-${id}`}
                    setting={defs.find((def) => def.id === id)!}
                    label={labelOf(id)}
                    original={content[id]}
                    value={allTranslations[locale]?.[id]}
                    onValue={(next) => setTranslations((current) => ({ ...current, [locale]: { ...current[locale], [id]: next } }))}
                  />
                ))}
                {!textIds.length && <s-text>Nothing to translate yet: no text is changed here. Change one under Content first.</s-text>}
              </s-stack>
            </s-section>
          ) : (
            <s-section heading={isCollections ? "What these collection pages show" : "What these products show"}>
              <s-stack gap="base">
                <s-paragraph color="subdued">
                  Change only what should be different. Everything you leave alone follows the section, also when you edit the section later. Colors and layout stay the section&apos;s.
                </s-paragraph>
                {changed.length > 0 && (
                  <div className="pvpe__changed">
                    <s-stack direction="inline" gap="small-200" alignItems="center">
                      <s-text type="strong">Changed here</s-text>
                      <s-button variant="tertiary" onClick={resetAll}>
                        Reset all
                      </s-button>
                    </s-stack>
                    <div className="pvpe__chips">
                      {changed.map((id) => (
                        <Chip key={id} label={labelOf(id)} removeLabel={`Use the section's ${labelOf(id)} again`} onRemove={() => reset(id)} />
                      ))}
                    </div>
                  </div>
                )}
                <SettingsForm
                  defs={defs}
                  values={valuesNow}
                  hideIds={data.hidden}
                  onChange={(id, value) => edit({ [id]: value })}
                  onChangeMany={(patch, _label, moves) => moveItems(patch, moves)}
                />
              </s-stack>
            </s-section>
          )}
        </div>

        <ProductPreviewPane
          html={html}
          title={`Preview: ${targetLabel(target)}`}
          noun={noun}
          products={match.samples}
          productId={productId}
          onProduct={setProductId}
        />
      </div>
    </div>
  );
}

/** A removable tag (Polaris chips' remove event doesn't reach React 18 props). */
function Chip({ label, removeLabel, onRemove }: { label: string; removeLabel: string; onRemove: () => void }) {
  return (
    <span className="pvpe__chip">
      <span>{label}</span>
      <s-button variant="tertiary" icon="x" accessibilityLabel={removeLabel} onClick={onRemove} />
    </span>
  );
}

export function ErrorBoundary() {
  return boundary.error(useRouteError());
}

export const headers: HeadersFunction = (headersArgs) => boundary.headers(headersArgs);

export const shouldRevalidate: ShouldRevalidateFunction = () => false;
