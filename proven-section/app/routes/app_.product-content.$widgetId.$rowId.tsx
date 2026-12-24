import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { HeadersFunction, LinksFunction, LoaderFunctionArgs, ShouldRevalidateFunction } from "react-router";
import { useLoaderData, useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { AppProvider } from "@shopify/shopify-app-react-router/react";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { customCssOf } from "../services/widgets.server";
import { sectionPreview, storeContext, withPageCollection, withPageProduct } from "../services/preview.server";
import { getContent, listContent, pickedTitles, resolveTarget } from "../services/product-content.server";
import { productsByIds } from "../bundles/products.server";
import { pickCollections, pickProducts } from "../bundles/lib";
import { cleanSettings } from "../widgets/registry";
import { registerDefs, usableTranslations, type Settings } from "../widgets/settingDefs";
import { DESIGN_KEY, designCss } from "../widgets/design";
import { PLACE_KEY } from "../widgets/placement";
import { ignoredSettings } from "../widgets/ignoredSettings";
import { findSection } from "../sections/catalog";
import { scopeCss } from "../css/scope";
import { PolarisSelect, Segmented } from "../widgets/polaris";
import { SettingsForm, TranslationField } from "../widgets/SettingsForm";
import { EditorTabs } from "../components/EditorTabs";
import { SearchSelect } from "../widgets/SearchSelect";
import { PreviewLanguageNote, PreviewLanguageSelect, usePreviewLanguage } from "../components/PreviewLanguage";
import { ProductPreviewPane } from "../widgets/ProductPreviewPane";
import { contentApi } from "../widgets/ProductContentPanel";
import {
  contentDefs,
  contentDiff,
  cleanTarget,
  fieldName,
  missingTarget,
  moveRowTranslations,
  namesOf,
  pickedIn,
  plural,
  RULE_FIELDS,
  rowAllowed,
  rowSettings,
  rowTextIds,
  targetLabel,
  targetReady,
  type ContentRow,
  type ContentRule,
  type ContentTarget,
  type FieldMoves,
  type RuleField,
  withoutPicked,
} from "../widgets/productContent";
import appStyles from "../styles/app.css?url";
import editorStyles from "../styles/p-editor.css?url";

/**
 * Custom data row editor: which products (picked or a rule) or collection pages, and
 * what they show instead of the section's own content. Opened by the editor's Custom data tab in an
 * App Bridge max modal; posts `elx:pc-done` to close.
 *
 * `/new?kind=products|collections|rule&ids=…` opens a row that isn't stored yet: only Save
 * creates it. `from=<row>` starts it with that row's content (a copy); `each=1` makes one row per picked item.
 */
export const links: LinksFunction = () => [
  { rel: "stylesheet", href: appStyles },
  { rel: "stylesheet", href: editorStyles },
];

type Sample = { id: string; title: string; image: string | null };
const samplesOf = (target: Extract<ContentTarget, { kind: "collections" }>): Sample[] =>
  target.collectionIds.map((id) => ({ id, title: target.labels?.[id] || `Collection ${id}`, image: null }));

/** The row a `/new` address describes; id "" = not stored yet. */
async function draftRow(admin: Parameters<typeof pickedTitles>[0], shopId: string, widget: { id: string; type: string }, params: URLSearchParams): Promise<ContentRow | null> {
  const fromId = params.get("from");
  const from = fromId ? await getContent(shopId, fromId) : null;
  if (fromId && from?.widgetId !== widget.id) return null;
  const kind = params.get("kind");
  let target: ContentTarget | null = null;
  if (kind === "rule") target = from?.target.kind === "rule" ? from.target : { kind: "rule", match: "any", rules: [{ field: "collection", value: "" }] };
  else if (kind === "products" || kind === "collections") {
    const ids = (params.get("ids") ?? "").split(",").filter(Boolean);
    const picked = cleanTarget(kind === "products" ? { kind, productIds: ids } : { kind, collectionIds: ids });
    if (picked && picked.kind !== "rule" && targetReady(picked))
      target = { ...picked, labels: await pickedTitles(admin, kind, picked.kind === "products" ? picked.productIds : picked.collectionIds) };
  }
  if (!target || !rowAllowed(widget.type, target)) return null;
  return { id: "", widgetId: widget.id, position: 0, name: null, target, content: from?.content ?? {}, translations: from?.translations ?? {}, updatedAt: new Date().toISOString() };
}

export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const shop = await prisma.shop.findUniqueOrThrow({ where: { shop: session.shop }, select: { id: true } });
  const isNew = params.rowId === "new";
  const query = new URL(request.url).searchParams;
  const [widget, stored, cssById] = await Promise.all([
    prisma.widget.findFirst({ where: { id: params.widgetId ?? "", shopId: shop.id } }),
    isNew ? null : getContent(shop.id, params.rowId ?? ""),
    customCssOf([params.widgetId ?? ""]),
  ]);
  const row = isNew && widget ? await draftRow(admin, shop.id, widget, query) : stored;
  if (!widget || !row || row.widgetId !== widget.id) throw new Response("Not found", { status: 404 });
  const { [DESIGN_KEY]: design, ...rest } = cleanSettings(widget.type, widget.settings as Settings);
  const base = { ...rest };
  delete base[PLACE_KEY];
  const css = [designCss(design), cssById[widget.id] ?? ""].filter(Boolean).join("\n");
  // The products this row covers (a rule: the first matches), for the preview picker.
  const [resolved, context, rows] = await Promise.all([
    resolveTarget(admin, cleanTarget(row.target) ?? row.target).catch(() => ({ ids: [] as string[], capped: false })),
    storeContext(admin, session.shop),
    listContent(shop.id, widget.id),
  ]);
  const collections = row.target.kind === "collections" ? row.target : null;
  const products = collections ? [] : await productsByIds(admin, resolved.ids.slice(0, 30));
  const samples: Sample[] = collections ? samplesOf(collections) : products.map(({ id, title, image }) => ({ id, title, image }));
  const first = products[0];
  return {
    apiKey: process.env.SHOPIFY_API_KEY || "",
    widget: { id: widget.id, code: widget.code, name: widget.name, type: widget.type },
    typeName: findSection(widget.type)?.name ?? widget.type,
    base,
    /** The section's own translations. */
    translations: usableTranslations(widget.type, base, widget.translations),
    languages: context.languages,
    css,
    row,
    /** One row per picked product (or collection) on save. */
    each: isNew && query.get("each") === "1",
    count: resolved.ids.length,
    capped: resolved.capped,
    samples,
    /** Products (or collections) other rows have: they can't be picked here too. */
    taken: row.target.kind === "rule" ? [] : [...pickedIn(rows, row.target.kind, row.id).keys()],
    defs: contentDefs(widget.type),
    hidden: ignoredSettings(widget.type, base.look),
    preview:
      (await sectionPreview(widget.type, collections ? withPageCollection(context, samples[0]?.title ?? "Collection") : first ? withPageProduct(context, first) : context, {
        settings: { ...base, ...row.content },
        page: collections ? "collection" : "product",
        css: scopeCss(css, "PREVIEW"),
        interactive: true,
        locale: "",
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

/** Closes the modal. App Bridge shows it in its own window, so the editor is the opener there. */
const done = (message?: string, isError = false) => {
  const data = { type: "elx:pc-done", message, isError };
  window.opener?.postMessage(data, window.location.origin);
  if (window.parent !== window) window.parent.postMessage(data, window.location.origin);
};

function RowEditor() {
  const data = useLoaderData<typeof loader>();
  const { widget, base, defs, languages } = data;
  registerDefs(widget.type, defs);
  const locales = useMemo(() => languages.filter((language) => !language.primary), [languages]);
  const [target, setTarget] = useState<ContentTarget>(data.row.target);
  const [content, setContent] = useState<Settings>(data.row.content);
  const [allTranslations, setTranslations] = useState<Record<string, Settings>>(data.row.translations);
  // What gets saved: only texts this row changes (blank = the main-language text).
  const translations = useMemo(() => usableTranslations(widget.type, content, allTranslations), [widget.type, content, allTranslations]);
  const [saving, setSaving] = useState(false);
  const snapshot = JSON.stringify({ target, content, translations });
  const [saved, setSaved] = useState(snapshot);
  const dirty = snapshot !== saved;
  // "" until the first save creates the row.
  const [rowId, setRowId] = useState(data.row.id);
  const isNew = !rowId;

  /* ---------------------------------------------- who it applies to */
  const [match, setMatch] = useState({ count: data.count, capped: data.capped, samples: data.samples, loading: false });
  const firstTarget = useRef(true);
  useEffect(() => {
    if (firstTarget.current) {
      firstTarget.current = false;
      return;
    }
    setMatch((current) => ({ ...current, loading: true }));
    // An older count can answer after a newer one: only the latest is shown.
    let live = true;
    const timer = window.setTimeout(async () => {
      const result = await contentApi<{ count: number; capped: boolean; sample: Sample[] }>({ intent: "count", target });
      if (live) setMatch({ count: result.count ?? 0, capped: Boolean(result.capped), samples: result.sample ?? [], loading: false });
    }, 450);
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [target]);

  const [values, setValues] = useState<{ type: string[]; vendor: string[]; tag: string[] } | null>(null);
  useEffect(() => {
    if (target.kind !== "rule" || values) return;
    void contentApi<{ values: { type: string[]; vendor: string[]; tag: string[] } }>({ intent: "values" }).then((result) => setValues(result.values ?? { type: [], vendor: [], tag: [] }));
  }, [target.kind, values]);

  /** Leaves out what another row already has (unless it was in this one before), and says so. */
  const setPicked = (next: Exclude<ContentTarget, { kind: "rule" }>) => {
    const before = data.row.target.kind === "products" ? data.row.target.productIds : data.row.target.kind === "collections" ? data.row.target.collectionIds : [];
    const taken = new Set(data.taken.filter((id) => !before.includes(id)));
    const { target: kept, dropped } = withoutPicked(next, taken);
    if (dropped.length)
      shopify.toast.show(`${namesOf(dropped, next.labels, next.kind === "products" ? "Product" : "Collection")} left out: already in another row`, { isError: true, duration: 6000 });
    setTarget(kept);
  };
  const changeProducts = async () => {
    if (target.kind !== "products") return;
    const picked = await pickProducts(target.productIds, true);
    if (!picked) return;
    setPicked({ kind: "products", productIds: picked.map((product) => product.id), labels: Object.fromEntries(picked.map((product) => [product.id, product.title])) });
  };
  const changeCollections = async () => {
    if (target.kind !== "collections") return;
    const picked = await pickCollections(target.collectionIds);
    if (!picked) return;
    setPicked({ kind: "collections", collectionIds: picked.map((item) => item.id), labels: Object.fromEntries(picked.map((item) => [item.id, item.title])) });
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
  const edited = useMemo(() => ({ content, translations }), [content, translations]);
  const { shown: lang, pick: pickLanguage } = usePreviewLanguage({
    languages,
    editing: translating ? "translation" : "main",
    locale,
    onLocale: setLocale,
    edited,
  });
  const textIds = useMemo(() => rowTextIds(widget.type, content), [widget.type, content]);
  // The preview follows: the main language, the one being translated or the one picked in the preview.
  const shown = useMemo(
    () =>
      lang
        ? rowSettings(
            { type: widget.type, s: base, l: { [lang]: { ...base, ...data.translations[lang] } } },
            { content, translations },
            lang,
          )
        : valuesNow,
    [widget.type, base, lang, data.translations, content, translations, valuesNow],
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
          body: JSON.stringify({ type: widget.type, settings: shown, source: "store", css: data.css, locale: lang, ...(isCollections ? { page: "collection", collection: match.samples.find((sample) => sample.id === productId)?.title ?? "Collection" } : { page: "product", product: productId }) }),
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
  }, [shown, lang, productId, widget.type, data.css]);

  /* ------------------------------------------------------------ save */
  const busy = useRef(false);
  const save = useCallback(
    async (close: boolean) => {
      // One at a time: a second press must not create the row twice.
      if (busy.current) return;
      if (!targetReady(target)) return shopify.toast.show(missingTarget(target), { isError: true });
      busy.current = true;
      setSaving(true);
      const result = await contentApi<{ ids?: string[] }>(
        rowId
          ? { intent: "update", widgetId: widget.id, id: rowId, target, content, translations }
          : { intent: "create", widgetId: widget.id, target, content, translations, each: data.each },
      );
      busy.current = false;
      setSaving(false);
      if (!result.ok) return shopify.toast.show(result.error ?? "Couldn't save.", { isError: true });
      setSaved(snapshot);
      const added = result.ids?.length ?? 0;
      if (added === 1) setRowId(result.ids![0]);
      const message = result.publishError ?? (added > 1 ? `${added} rows added: edit each one` : changed.length ? `Saved. These ${noun === "product" ? "products" : "collection pages"} show it now.` : "Saved");
      // Several rows: there is no single one to go on editing.
      if (close || added > 1) done(message, Boolean(result.publishError));
      else shopify.toast.show(message, result.publishError ? { isError: true, duration: 8000 } : undefined);
    },
    [widget.id, rowId, data.each, target, content, translations, snapshot, changed.length, noun],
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

  // Asked in the header: a dialog inside this modal page can't close the modal around it.
  const [asking, setAsking] = useState(false);
  const isRule = target.kind === "rule";
  const fieldLabel = (field: RuleField) => RULE_FIELDS.find((item) => item.value === field)?.label ?? field;

  return (
    <div className="pvpe">
      <header className="pvpe__head">
        <s-stack gap="none">
          <s-heading>{isNew && isRule && !targetReady(target) ? "New product rule" : targetLabel(isRule ? { ...target, rules: target.rules.filter((rule) => rule.value) } : target)}</s-heading>
          <s-text color="subdued">
            {data.typeName} · {widget.code} · {match.loading ? `Counting ${noun}s…` : `${plural(match.count, noun)}${match.capped ? " (limit reached)" : ""}`}
            {isNew ? (data.each ? ` · Not saved yet: Save adds one row per ${noun}, all starting with this content` : " · Not saved yet") : ""}
          </s-text>
        </s-stack>
        {asking && dirty ? (
          <div className="pvpe__ask" role="alertdialog" aria-label="Discard your changes?">
            <s-text type="strong">Discard your changes? You can&apos;t undo this.</s-text>
            <s-button onClick={() => setAsking(false)}>Keep editing</s-button>
            <s-button variant="primary" tone="critical" onClick={() => done()}>
              Discard changes
            </s-button>
          </div>
        ) : (
          <s-stack direction="inline" gap="small-200">
            <s-button onClick={() => (dirty ? setAsking(true) : done())}>{dirty ? "Discard" : isNew ? "Cancel" : "Close"}</s-button>
            <s-button variant="primary" onClick={() => void save(true)} loading={saving || undefined} disabled={(!dirty && !isNew && !saving) || undefined}>
              Save
            </s-button>
          </s-stack>
        )}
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
                      ) : (
                        <SearchSelect
                          key={rule.field}
                          label={fieldLabel(rule.field)}
                          noun={fieldLabel(rule.field).toLowerCase()}
                          value={rule.value}
                          options={values?.[rule.field] ?? []}
                          // Shopify lists 250 at most: past that, a typed one counts too.
                          allowOther={!values?.[rule.field].length || values[rule.field].length >= 250}
                          placeholder={`Search or pick a ${fieldLabel(rule.field).toLowerCase()}`}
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
            <EditorTabs
              label="Content or translations"
              value={view}
              onValue={(next) => setView(next as typeof view)}
              tabs={[
                { value: "content", icon: "text-block", label: "Content", hint: "The texts and photos these products get. Blank fields keep the section's own content." },
                { value: "translate", icon: "language", label: "Translations", hint: "This row's changed texts in your store's other languages." },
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
                  details="The preview shows this language while you type. Blank fields show your main-language text."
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
          language={<PreviewLanguageSelect languages={languages} shown={lang} onPick={pickLanguage} />}
          note={
            <PreviewLanguageNote
              languages={languages}
              shown={lang}
              done={textIds.filter((id) => String(translations[lang]?.[id] ?? "").trim()).length}
              total={textIds.length}
              thing="section"
              action={!translating && <s-button onClick={() => setView("translate")}>Translate texts</s-button>}
            />
          }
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
