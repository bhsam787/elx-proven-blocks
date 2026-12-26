/**
 * Custom data (editor tab): a section shows different content on some product
 * pages, or on some collection pages (`contentScopes`).
 * Shared by the editor (client) and app/services/product-content.server.ts.
 *
 * A row targets picked products or a rule (collection / product type / vendor / tag).
 * Picked products always win over rules; among rules the top one wins. Only the
 * content keys that differ from the section are stored; publishing writes the full
 * merged settings into each product's app metafield `$app:proven.sections`.
 */
import { defsOf, hasText, translatableIds, usableTranslations, type SettingDef, type Settings } from "./settingDefs";
import { styleDefs } from "./SettingsForm";

export type RuleField = "collection" | "type" | "vendor" | "tag";
export interface ContentRule {
  field: RuleField;
  /** Collection: numeric id; the others: the exact text. */
  value: string;
  /** What merchants see (collection title). */
  label?: string;
}
/**
 * Rule conditions (user, 2026-12-26: "handle all cases of and / or"):
 * - one condition = one field with one or more values. "any": is one of them (or),
 *   "all": has all of them (and; only collections and tags, a product has one type
 *   and one vendor), "not": is none of them.
 * - conditions in a group: all must hold (and). One field per group, so nothing
 *   impossible ("type is Shoes and type is Bags") can be built.
 * - groups: any may hold (or).
 */
export type RuleOp = "any" | "all" | "not";
export interface RuleValue {
  /** Collection: numeric id; the others: the exact text. */
  value: string;
  /** What merchants see (collection title). */
  label?: string;
}
export interface RuleCondition {
  field: RuleField;
  op: RuleOp;
  values: RuleValue[];
}
export interface RuleGroup {
  conditions: RuleCondition[];
}
export type ContentTarget =
  | { kind: "products"; productIds: string[]; labels?: Record<string, string> }
  | { kind: "collections"; collectionIds: string[]; labels?: Record<string, string> }
  | { kind: "rule"; groups: RuleGroup[] };

/** Fields that can say "has all of" (a product has many collections and tags). */
export const MULTI_FIELDS: RuleField[] = ["collection", "tag"];
export const canHaveAll = (field: RuleField) => MULTI_FIELDS.includes(field);
export const emptyCondition = (field: RuleField = "collection"): RuleCondition => ({ field, op: "any", values: [] });

export interface ContentRow {
  id: string;
  widgetId: string;
  position: number;
  name: string | null;
  target: ContentTarget;
  content: Settings;
  translations: Record<string, Settings>;
  updatedAt: string;
}

export const RULE_FIELDS: { value: RuleField; label: string; plural: string }[] = [
  { value: "collection", label: "Collection", plural: "Collections" },
  { value: "type", label: "Product type", plural: "Product types" },
  { value: "vendor", label: "Vendor", plural: "Vendors" },
  { value: "tag", label: "Product tag", plural: "Tags" },
];

/** Settings a product can change: the section's content, not its look (Style group, layout). */
export function contentDefs(type: string): SettingDef[] {
  const defs = defsOf(type);
  const style = new Set(styleDefs(defs).map((def) => def.id));
  return defs.filter((def) => !def.id || (!style.has(def.id) && def.id !== "look"));
}
export function contentIds(type: string): string[] {
  return contentDefs(type)
    .map((def) => def.id)
    .filter((id): id is string => Boolean(id));
}

/**
 * Sections whose content describes the product, so it differs from product to
 * product. Everything else stays off, because one text fits the whole store:
 * cart and header sections, home page sections, pop-ups, store-wide promises
 * (payment, returns, shipping), and sections that read the product by
 * themselves (savings, stock, sticky bar, subscriptions).
 * Add a new section only when its text, photos or products change per product.
 */
const PER_PRODUCT = new Set([
  // What it is, what it's made of, how to use it
  "benefit-checklist",
  "quality-highlights",
  "feature-callouts",
  "why-loved",
  "whats-inside",
  "ingredients",
  "spec-table",
  "spec-meters",
  "details-accordion",
  "care-guide",
  "how-it-works",
  "info-tooltips",
  "faq",
  "scenario-switcher",
  "results-timeline",
  "comparison-table",
  // Picking the right one
  "fit-confidence",
  "size-guide",
  "option-guide",
  "compatibility-check",
  // Photos, videos and proof of this product
  "before-after",
  "video-spotlight",
  "video-reels",
  "customer-photos",
  "review-highlights",
  "expert-pick",
  "certified-seals",
  "bestseller-badge",
  "popularity-badge",
  "purchase-counter",
  // Matching products, packs, portions and delivery time
  "complete-the-look",
  "shop-the-look",
  "addon-extras",
  "bundle-picker",
  "price-per-unit",
  "delivery-promise",
]);

/**
 * Sections that sit on collection pages and whose content depends on the
 * collection: its banner, its sub-categories, its picks, its questions.
 */
const PER_COLLECTION = new Set([
  "promo-banner",
  "split-hero",
  "hero-slideshow",
  "category-cards",
  "story-circles",
  "sale-tiles",
  "product-tabs",
  "product-finder",
  "product-spotlight",
  "bento-gallery",
  // On product pages too
  "shop-the-look",
  "customer-photos",
  "video-reels",
  "review-highlights",
  "info-tooltips",
  "faq",
]);

export interface ContentScopes {
  product: boolean;
  collection: boolean;
}
/** What a section's Custom data can depend on. `pages`: the page types it is limited to (none = all). */
export function contentScopes(type: string, pages?: string[]): ContentScopes {
  const on = (page: string) => !pages?.length || pages.includes(page);
  return { product: PER_PRODUCT.has(type) && on("product"), collection: PER_COLLECTION.has(type) && on("collection") };
}
export const scopeOf = (target: ContentTarget): keyof ContentScopes => (target.kind === "collections" ? "collection" : "product");
/** Whether a saved row makes sense for its section type (others are neither listed nor published). */
export const rowAllowed = (type: string, target: ContentTarget) => contentScopes(type)[scopeOf(target)];

/** Only the keys that differ from the section's own values (and are content keys). */
export function contentDiff(type: string, base: Settings, edited: Settings): Settings {
  const out: Settings = {};
  for (const id of contentIds(type)) {
    if (!(id in edited)) continue;
    if (JSON.stringify(edited[id] ?? null) !== JSON.stringify(base[id] ?? null)) out[id] = edited[id];
  }
  return out;
}

/* -------------------------------------------------------- translations */

type Translations = Record<string, Settings>;

/** A section's published settings: the main language + a full copy per translated language. */
export interface SectionCopy {
  type: string;
  s: Settings;
  l?: Record<string, Settings>;
}

/** The texts this row changes that can be translated (in the form's order). */
export function rowTextIds(type: string, content: Settings): string[] {
  return translatableIds(type).filter((id) => hasText(content[id]));
}

/** What a row shows: the section's settings with the row's changes on top, in the main language or in `locale`. */
export function rowSettings(base: SectionCopy, row: { content: Settings; translations: Translations }, locale?: string): Settings {
  if (!locale) return { ...base.s, ...row.content };
  // The row's own text replaces the section's translation: that one translates the old text.
  // A text that (by now) equals the section's keeps the section's translation.
  const own = Object.fromEntries(
    Object.entries(row.content).filter(([id, value]) => JSON.stringify(value ?? null) !== JSON.stringify(base.s[id] ?? null)),
  );
  return { ...(base.l?.[locale] ?? base.s), ...own, ...usableTranslations(base.type, row.content, row.translations)[locale] };
}

/** A row's published copy: every language the section or the row is translated to. */
export function rowCopy(base: SectionCopy, row: { content: Settings; translations: Translations }): { s: Settings; l?: Record<string, Settings> } {
  const locales = [...new Set([...Object.keys(base.l ?? {}), ...Object.keys(usableTranslations(base.type, row.content, row.translations))])].sort();
  const s = rowSettings(base, row);
  return locales.length ? { s, l: Object.fromEntries(locales.map((locale) => [locale, rowSettings(base, row, locale)])) } : { s };
}

/** The languages in which some of the row's own texts still show the main language. */
export function untranslated<T extends { locale: string }>(type: string, row: { content: Settings; translations: Translations }, locales: T[]): T[] {
  const ids = rowTextIds(type, row.content);
  return locales.filter(({ locale }) => ids.some((id) => !hasText(row.translations[locale]?.[id])));
}

/** Where each field's value came from after a list item was moved or removed: field id -> its old id (null = emptied). */
export type FieldMoves = Record<string, string | null>;

/** Section translations follow their list items. */
export function moveTranslations(translations: Translations, moves: FieldMoves): Translations {
  return Object.fromEntries(
    Object.entries(translations).map(([locale, values]) => {
      const next = { ...values };
      for (const [to, from] of Object.entries(moves)) {
        const value = from ? values?.[from] : undefined;
        if (value === undefined) delete next[to];
        else next[to] = value;
      }
      return [locale, next];
    }),
  );
}

/** Puts the given fields' translations back to how they were (undo / redo of a list move). */
export function restoreTranslations(current: Translations, from: Translations, ids: string[]): Translations {
  return Object.fromEntries(
    [...new Set([...Object.keys(current), ...Object.keys(from)])].map((locale) => {
      const next = { ...current[locale] };
      for (const id of ids) {
        const value = from[locale]?.[id];
        if (value === undefined) delete next[id];
        else next[id] = value;
      }
      return [locale, next];
    }),
  );
}

/**
 * The same in a row. An item the row only moved keeps the section's translation:
 * it is copied to the row, because the field it lands in now counts as changed.
 */
export function moveRowTranslations(
  translations: Translations,
  moves: FieldMoves,
  before: Settings,
  after: Settings,
  section: Translations,
): Translations {
  const out: Translations = {};
  for (const locale of new Set([...Object.keys(section), ...Object.keys(translations)])) {
    const values = translations[locale] ?? {};
    const next = { ...values };
    for (const [to, from] of Object.entries(moves)) {
      const value = from ? (values[from] ?? (from in before ? undefined : section[locale]?.[from])) : undefined;
      if (value === undefined || !(to in after)) delete next[to];
      else next[to] = value;
    }
    out[locale] = next;
  }
  return out;
}

export const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

/** "3 products", "Collection: Bags", "Type: Shoes or Tag: summer". */
export function targetLabel(target: ContentTarget): string {
  if (target.kind !== "rule") {
    const ids = target.kind === "products" ? target.productIds : target.collectionIds;
    const names = ids.map((id) => target.labels?.[id]).filter(Boolean) as string[];
    if (names.length === 1) return names[0];
    if (names.length === 2) return `${names[0]} and ${names[1]}`;
    return plural(ids.length, target.kind === "products" ? "product" : "collection");
  }
  return ruleSummary(target.groups) || "No rule yet";
}

/** "Summer or Winter", "Summer and Winter". */
function listOf(names: string[], word: "or" | "and"): string {
  if (names.length < 2) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} ${word} ${names[names.length - 1]}`;
}
/** One condition in words: "in Summer or Winter", "not tagged sale", "by Adidas". */
export function conditionText(condition: RuleCondition): string {
  const names = condition.values.map((item) => (condition.field === "collection" ? item.label || "a collection" : item.value)).filter(Boolean);
  if (!names.length) return "";
  const list = listOf(names, condition.op === "all" ? "and" : "or");
  const not = condition.op === "not";
  switch (condition.field) {
    case "collection":
      return `${not ? "not in" : "in"} ${list}`;
    case "type":
      return `${not ? "not of type" : "of type"} ${list}`;
    case "vendor":
      return `${not ? "not by" : "by"} ${list}`;
    case "tag":
      return `${not ? "not tagged" : "tagged"} ${list}`;
  }
}
/** Only the conditions and groups that say something. */
export function filledGroups(groups: RuleGroup[]): RuleGroup[] {
  return groups
    .map((group) => ({ conditions: group.conditions.filter((condition) => condition.values.some((item) => item.value.trim())) }))
    .filter((group) => group.conditions.length);
}
/** "Products in Summer and tagged backpack, or by Adidas". "" when nothing is filled in. */
export function ruleSummary(groups: RuleGroup[]): string {
  const parts = filledGroups(groups).map((group) => listOf(group.conditions.map(conditionText), "and"));
  return parts.length ? `Products ${parts.join(", or ")}` : "";
}
/** Every value a rule names, for search. */
export const ruleWords = (groups: RuleGroup[]) =>
  groups.flatMap((group) => group.conditions.flatMap((condition) => condition.values.map((item) => `${item.label ?? ""} ${item.value}`))).join(" ");

/** Picked products first, then rules top to bottom: the first that applies wins. */
export function byPriority<T extends { position: number; target: ContentTarget }>(rows: T[]): T[] {
  const rank = (row: T) => (row.target.kind === "rule" ? 1 : 0);
  return [...rows].sort((a, b) => rank(a) - rank(b) || a.position - b.position);
}

/** What a product looks like to the rules. Ids are numeric strings. */
export interface ProductFacts {
  id: string;
  type: string;
  vendor: string;
  tags: string[];
  collections: string[];
}
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
function valueMatches(field: RuleField, value: string, product: ProductFacts): boolean {
  switch (field) {
    case "collection":
      return product.collections.includes(value);
    case "type":
      return same(product.type, value);
    case "vendor":
      return same(product.vendor, value);
    case "tag":
      return product.tags.some((tag) => same(tag, value));
  }
}
export function conditionMatches(condition: RuleCondition, product: ProductFacts): boolean {
  const values = condition.values.filter((item) => item.value.trim());
  if (!values.length) return true; // blank conditions are ignored
  const hit = (item: RuleValue) => valueMatches(condition.field, item.value, product);
  if (condition.op === "not") return !values.some(hit);
  return condition.op === "all" ? values.every(hit) : values.some(hit);
}
export function ruleMatches(rule: ContentRule, product: ProductFacts): boolean {
  switch (rule.field) {
    case "collection":
      return product.collections.includes(rule.value);
    case "type":
      return same(product.type, rule.value);
    case "vendor":
      return same(product.vendor, rule.value);
    case "tag":
      return product.tags.some((tag) => same(tag, rule.value));
  }
}
export function targetMatches(target: ContentTarget, product: ProductFacts): boolean {
  if (target.kind === "products") return target.productIds.includes(product.id);
  if (target.kind === "collections") return false;
  return filledGroups(target.groups).some((group) => group.conditions.every((condition) => conditionMatches(condition, product)));
}

export * from "./pickedRows";

const isField = (field: unknown): field is RuleField => RULE_FIELDS.some((item) => item.value === field);
const cleanValue = (field: RuleField, input: unknown): RuleValue | null => {
  const item = input as Partial<RuleValue> | null;
  const raw = String(item?.value ?? "").trim();
  if (!raw) return null;
  const value = field === "collection" ? (raw.split("/").pop() ?? "") : raw.slice(0, 255);
  if (field === "collection" && !/^\d+$/.test(value)) return null;
  return { value, ...(item?.label ? { label: String(item.label).slice(0, 120) } : {}) };
};
function cleanGroup(input: unknown): RuleGroup {
  const list = (input as { conditions?: unknown } | null)?.conditions;
  const conditions: RuleCondition[] = [];
  for (const raw of Array.isArray(list) ? (list as Partial<RuleCondition>[]) : []) {
    if (!raw || !isField(raw.field)) continue;
    const field = raw.field;
    const seen = new Set<string>();
    const values = (Array.isArray(raw.values) ? raw.values : [])
      .map((item) => cleanValue(field, item))
      .filter((item): item is RuleValue => Boolean(item) && !seen.has(item!.value.toLowerCase()) && Boolean(seen.add(item!.value.toLowerCase())))
      .slice(0, 50);
    if (!values.length) continue;
    const op: RuleOp = raw.op === "not" ? "not" : raw.op === "all" && canHaveAll(field) && values.length > 1 ? "all" : "any";
    conditions.push({ field, op, values });
  }
  return { conditions: conditions.slice(0, 10) };
}
/**
 * Rows saved before condition groups: {match, rules}. "all" = one group (two types
 * or vendors stay two conditions: that never matched before and still doesn't);
 * "any" = one group per field, its values as "is one of".
 */
function legacyGroups(match: unknown, rules: unknown): RuleGroup[] {
  const list = (Array.isArray(rules) ? (rules as Partial<ContentRule>[]) : []).filter((rule) => rule && isField(rule.field) && String(rule.value ?? "").trim());
  const byField = new Map<RuleField, RuleValue[]>();
  for (const rule of list) byField.set(rule.field!, [...(byField.get(rule.field!) ?? []), { value: String(rule.value), ...(rule.label ? { label: rule.label } : {}) }]);
  if (match === "all") {
    const conditions: RuleCondition[] = [];
    for (const [field, values] of byField)
      if (canHaveAll(field) || values.length === 1) conditions.push({ field, op: "all", values });
      else for (const item of values) conditions.push({ field, op: "any", values: [item] });
    return [{ conditions }];
  }
  return [...byField].map(([field, values]) => ({ conditions: [{ field, op: "any", values }] }));
}

/** Cleans a target from the client. */
export function cleanTarget(input: unknown): ContentTarget | null {
  const value = input as Partial<ContentTarget> | null;
  if (!value || typeof value !== "object") return null;
  if (value.kind === "products" || value.kind === "collections") {
    const picked = (value as { productIds?: unknown; collectionIds?: unknown })[value.kind === "products" ? "productIds" : "collectionIds"];
    const ids = [...new Set((Array.isArray(picked) ? (picked as unknown[]) : []).map((id) => String(id).split("/").pop() ?? "").filter((id) => /^\d+$/.test(id)))].slice(0, 500);
    const labels: Record<string, string> = {};
    const given = (value as { labels?: Record<string, unknown> }).labels ?? {};
    for (const id of ids) if (typeof given[id] === "string") labels[id] = String(given[id]).slice(0, 120);
    return value.kind === "products" ? { kind: "products", productIds: ids, labels } : { kind: "collections", collectionIds: ids, labels };
  }
  if (value.kind === "rule") {
    const given = value as { groups?: unknown; match?: unknown; rules?: unknown };
    const groups = Array.isArray(given.groups) ? (given.groups as unknown[]) : legacyGroups(given.match, given.rules);
    return { kind: "rule", groups: groups.map(cleanGroup).filter((group) => group.conditions.length).slice(0, 10) };
  }
  return null;
}

/** A field's short name for lists: "Benefit 1 · Title" (its group for numbered items), no "(hints)". */
export function fieldName(defs: SettingDef[], id: string): string {
  const index = defs.findIndex((def) => def.id === id);
  if (index < 0) return id;
  const label = String(defs[index].label ?? id).replace(/\s*\([^)]*\)\s*/g, " ").trim();
  if (!/_\d+$/.test(id)) return label;
  for (let i = index - 1; i >= 0; i--)
    if (defs[i].type === "header") return `${String(defs[i].content ?? "").trim()} · ${label}`;
  return label;
}
