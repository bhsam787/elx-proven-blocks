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
import { flatRefs } from "./refs.js";

export type RuleField = "collection" | "type" | "vendor" | "tag";
export interface ContentRule {
  field: RuleField;
  /** Collection: numeric id; the others: the exact text. */
  value: string;
  /** What merchants see (collection title). */
  label?: string;
  /** How a line's values count (same on every value of the line): any of them (default), all of them, none of them. */
  op?: LineOp;
}
export type LineOp = "any" | "all" | "not";
/** "is all of" only means something where a product can have several values. */
export const LINE_OPS: { value: LineOp; label: string; multi?: boolean }[] = [
  { value: "any", label: "is any of" },
  { value: "all", label: "is all of", multi: true },
  { value: "not", label: "is not" },
];
export const opsFor = (field: RuleField) => LINE_OPS.filter((op) => !op.multi || field === "collection" || field === "tag");
export const lineOp = (rules: ContentRule[]): LineOp => rules[0]?.op ?? "any";
/** A line matches by its operator: any value, every value, or none of them. */
function lineFits(rules: ContentRule[], product: ProductFacts): boolean {
  const op = lineOp(rules);
  if (op === "all") return rules.every((rule) => ruleMatches(rule, product));
  if (op === "not") return !rules.some((rule) => ruleMatches(rule, product));
  return rules.some((rule) => ruleMatches(rule, product));
}
export type ContentTarget =
  | { kind: "products"; productIds: string[]; labels?: Record<string, string> }
  | { kind: "collections"; collectionIds: string[]; labels?: Record<string, string> }
  /**
   * One line per field. Values of a line are OR-ed ("Bags or Backpacks"); the lines
   * are joined by ONE choice for the whole rule: `all` = and (default), `any` = or.
   * Never mixed per line: "A and B or C" would be ambiguous without brackets.
   */
  | { kind: "rule"; match?: "any" | "all"; rules: ContentRule[]; groups?: RuleGroup[] };

/**
 * A bracket inside a rule: its own lines with its own and/or, counted as ONE item of
 * the rule ("Collection is ADIDAS and (Type is Shoes or Tag is sale)"). One level only:
 * groups hold conditions, never other groups.
 */
export interface RuleGroup {
  match: "any" | "all";
  rules: ContentRule[];
}
/** The parts of a rule that combine: its own lines and its groups. */
export type RuleLevel = { match?: "any" | "all"; rules: ContentRule[] };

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
const FIELD_LABEL = Object.fromEntries(RULE_FIELDS.map((field) => [field.value, field.label])) as Record<RuleField, string>;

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
  // Picked products/collections (saved as objects) become their handle or link.
  const s = flatRefs(rowSettings(base, row));
  return locales.length ? { s, l: Object.fromEntries(locales.map((locale) => [locale, flatRefs(rowSettings(base, row, locale))])) } : { s };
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
  const text = levelText(target, (field, values, op) => `${FIELD_LABEL[field]}: ${valueWords(values, op)}`, " or ", " and ");
  return text || "No rule yet";
}

/** A rule in words: its lines, then each group in brackets, joined by the rule's and/or. */
function levelText(target: { match?: "any" | "all"; rules: ContentRule[]; groups?: RuleGroup[] }, line: (field: RuleField, values: string[], op: LineOp) => string, or: string, and: string): string {
  const words = (level: RuleLevel) =>
    ruleLines(level.rules)
      .map((item) => ({ field: item.field, op: lineOp(item.rules), values: item.rules.filter((rule) => rule.value).map((rule) => rule.label || rule.value) }))
      .filter((item) => item.values.length)
      .map((item) => line(item.field, item.values, item.op));
  const own = words(target);
  const filled = (target.groups ?? []).map((group) => ({ group, parts: words(group) })).filter(({ parts }) => parts.length);
  // Brackets only when there is something outside the group to tell it apart from.
  const alone = filled.length + own.length === 1;
  const groupTexts = filled.map(({ group, parts }) => {
    const joined = parts.join(group.match === "any" ? or : and);
    return parts.length > 1 && !alone ? `(${joined})` : joined;
  });
  return [...own, ...groupTexts].join(target.match === "any" ? or : and);
}

/** "A or B", "A and B", "not A or B". */
function valueWords(values: string[], op: LineOp): string {
  if (op === "not") return `not ${values.join(" or ")}`;
  return values.join(op === "all" ? " and " : " or ");
}
const SENTENCE: Record<RuleField, string> = { collection: "in", type: "of type", vendor: "made by", tag: "tagged" };
/** "in Bags or Backpacks, and made by Nike": the rule in words (filled lines only). */
export function ruleSentence(target: ContentTarget): string {
  if (target.kind !== "rule") return "";
  return levelText(target, (field, values, op) => (op === "not" ? `not ${SENTENCE[field]} ${values.join(" or ")}` : `${SENTENCE[field]} ${valueWords(values, op)}`), ", or ", ", and ");
}

/** Every condition of a rule, its groups' included (search, "is it filled in"). */
export function allRules(target: ContentTarget): ContentRule[] {
  return target.kind === "rule" ? [...target.rules, ...(target.groups ?? []).flatMap((group) => group.rules)] : [];
}

/** A rule's conditions by field, in the order the fields first appear (one line each in the editor). */
export function ruleLines(rules: ContentRule[]): { field: RuleField; rules: ContentRule[] }[] {
  const lines: { field: RuleField; rules: ContentRule[] }[] = [];
  for (const rule of rules) {
    const line = lines.find((item) => item.field === rule.field);
    if (line) line.rules.push(rule);
    else lines.push({ field: rule.field, rules: [rule] });
  }
  return lines;
}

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
  // Each filled line and each filled group is one item; the rule's and/or joins them.
  const items = levelItems(target).map((item) => () => levelFits(item, product));
  return items.length > 0 && (target.match === "any" ? items.some((fits) => fits()) : items.every((fits) => fits()));
}

/** A rule's items: one level per own line, plus each group with at least one value. */
export function levelItems(target: { rules: ContentRule[]; groups?: RuleGroup[] }): RuleLevel[] {
  const own = ruleLines(target.rules.filter((rule) => rule.value)).map((line) => ({ rules: line.rules }));
  const groups = (target.groups ?? []).map((group) => ({ match: group.match, rules: group.rules.filter((rule) => rule.value) })).filter((group) => group.rules.length);
  return [...own, ...groups];
}
/** A level matches when its lines combine by its and/or (one line: any of its values). */
function levelFits(level: RuleLevel, product: ProductFacts): boolean {
  const lines = ruleLines(level.rules);
  const fits = (line: (typeof lines)[number]) => lineFits(line.rules, product);
  return lines.length > 0 && (level.match === "any" ? lines.some(fits) : lines.every(fits));
}

export * from "./pickedRows";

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
    const groups = (Array.isArray(value.groups) ? value.groups : [])
      .slice(0, 5)
      .map((group) => ({ match: group?.match === "any" ? ("any" as const) : ("all" as const), rules: cleanRules(group?.rules) }))
      .filter((group) => group.rules.length);
    return asGroups({ kind: "rule" as const, match: value.match === "any" ? ("any" as const) : ("all" as const), rules: cleanRules(value.rules), ...(groups.length ? { groups } : {}) });
  }
  return null;
}

/** Conditions with a value, each once per field, fields kept together. */
function cleanRules(input: unknown): ContentRule[] {
  const rules = (Array.isArray(input) ? input : [])
    .filter((rule): rule is ContentRule => Boolean(rule && RULE_FIELDS.some((field) => field.value === rule.field) && String(rule.value ?? "").trim()))
    .map((rule) => ({
      field: rule.field,
      value: rule.field === "collection" ? String(rule.value).split("/").pop()! : String(rule.value).trim().slice(0, 255),
      ...(rule.label ? { label: String(rule.label).slice(0, 120) } : {}),
      ...(rule.op === "all" || rule.op === "not" ? { op: rule.op } : {}),
    }))
    // The same value twice in a field adds nothing (case doesn't matter, like matching).
    .filter((rule, index, all) => all.findIndex((other) => other.field === rule.field && other.value.toLowerCase() === rule.value.toLowerCase()) === index)
    .slice(0, 20);
  // Fields stay together, in the order they first appear; a line has one operator
  // ("all of" only where a product can have several values).
  return ruleLines(rules).flatMap((line) => {
    const op = lineOp(line.rules);
    const keep = opsFor(line.field).some((item) => item.value === op) && op !== "any" ? op : undefined;
    return line.rules.map((rule) => {
      const plain: ContentRule = { field: rule.field, value: rule.value, ...(rule.label ? { label: rule.label } : {}) };
      return keep ? { ...plain, op: keep } : plain;
    });
  });
}

/**
 * Rules are made of groups only (since 2026-12-26). Older rules had lines at the top:
 * alone they become one group; next to groups each becomes its own group. Same meaning.
 */
export function asGroups<T extends { match?: "any" | "all"; rules: ContentRule[]; groups?: RuleGroup[] }>(target: T): T {
  const own = target.rules.filter((rule) => rule.value);
  if (!own.length) return { ...target, rules: [] };
  const groups = target.groups ?? [];
  if (!groups.length) return { ...target, match: "all", rules: [], groups: [{ match: target.match === "any" ? "any" : "all", rules: own }] };
  return { ...target, rules: [], groups: [...ruleLines(own).map((line) => ({ match: "all" as const, rules: line.rules })), ...groups] };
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
