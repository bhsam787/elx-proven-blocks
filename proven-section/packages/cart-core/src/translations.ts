/**
 * Translations: every text a cart design shows, keyed for translators.
 *
 * Keys:
 * - header: `header.<field>`
 * - block fields: `<blockId>.<field>` (nested: `<blockId>.subscribe.text`)
 * - list items: `<blockId>.<listField>.<itemId>.<field>`
 * - built-in words (not typed by the merchant): `ui.<word>`
 *
 * Stored per language as `design.translations[locale][key]`; published as
 * one metafield per language (`proven.cart_t_<locale>`). Empty or missing
 * entries fall back to the default-language text.
 */
import type { Block, BlockType, CartDesign, Header } from "./types";
import { BLOCK_META } from "./blocks";
import { applyCanvasTranslations, canvasTexts } from "./canvas";

/** Words the drawer itself shows (screen reader labels, states). */
export const UI_TEXT_DEFAULTS = {
  close: "Close cart",
  cart: "Cart",
  remove: "Remove",
  increase: "Increase quantity",
  decrease: "Decrease quantity",
  quantity: "Quantity",
  add: "Add",
  added: "Added",
  adding: "Adding…",
  soldOut: "Sold out",
  updated: "Cart updated",
  error: "Something went wrong. Please try again.",
  previous: "Previous",
  next: "Next",
  applied: "Applied",
  removeCode: "Remove code",
  each: "each",
  loading: "Loading…",
  limit: "Only {count} available",
  addedToCart: "Added to cart",
  viewCart: "View cart",
  checkout: "Checkout",
  keepShopping: "Continue shopping",
  itemNumber: "Item {n}",
  percentOff: "{n}% off",
  bundleGift: "Free with your bundle",
  giftGone: "{title} was removed: it's only free with the full offer.",
} as const;
export type UiTextKey = keyof typeof UI_TEXT_DEFAULTS;

/** Ready-made translations of the built-in words (the merchant can override them). */
export const UI_TEXT_PACKS: Record<string, Partial<Record<UiTextKey, string>>> = {
  de: {
    close: "Warenkorb schließen", cart: "Warenkorb", remove: "Entfernen", increase: "Menge erhöhen",
    decrease: "Menge verringern", quantity: "Menge", add: "Hinzufügen", added: "Hinzugefügt",
    adding: "Wird hinzugefügt…", soldOut: "Ausverkauft", updated: "Warenkorb aktualisiert",
    error: "Etwas ist schiefgelaufen. Bitte versuche es erneut.", previous: "Zurück", next: "Weiter",
    applied: "Eingelöst", removeCode: "Code entfernen", each: "pro Stück", loading: "Lädt…", limit: "Nur {count} verfügbar", addedToCart: "Zum Warenkorb hinzugefügt", viewCart: "Warenkorb ansehen", checkout: "Zur Kasse", keepShopping: "Weiter einkaufen",
    itemNumber: "Artikel {n}", percentOff: "{n} % Rabatt", bundleGift: "Gratis zu deinem Bundle",
    giftGone: "{title} wurde entfernt: nur mit dem vollständigen Angebot gratis.",
  },
  fr: {
    close: "Fermer le panier", cart: "Panier", remove: "Supprimer", increase: "Augmenter la quantité",
    decrease: "Diminuer la quantité", quantity: "Quantité", add: "Ajouter", added: "Ajouté",
    adding: "Ajout…", soldOut: "Épuisé", updated: "Panier mis à jour",
    error: "Une erreur est survenue. Veuillez réessayer.", previous: "Précédent", next: "Suivant",
    applied: "Appliqué", removeCode: "Retirer le code", each: "l'unité", loading: "Chargement…", limit: "Seulement {count} disponible(s)", addedToCart: "Ajouté au panier", viewCart: "Voir le panier", checkout: "Paiement", keepShopping: "Continuer mes achats",
    itemNumber: "Article {n}", percentOff: "-{n} %", bundleGift: "Offert avec votre lot",
    giftGone: "{title} a été retiré : offert uniquement avec l’offre complète.",
  },
  es: {
    close: "Cerrar carrito", cart: "Carrito", remove: "Eliminar", increase: "Aumentar cantidad",
    decrease: "Reducir cantidad", quantity: "Cantidad", add: "Añadir", added: "Añadido",
    adding: "Añadiendo…", soldOut: "Agotado", updated: "Carrito actualizado",
    error: "Algo salió mal. Inténtalo de nuevo.", previous: "Anterior", next: "Siguiente",
    applied: "Aplicado", removeCode: "Quitar código", each: "c/u", loading: "Cargando…", limit: "Solo {count} disponibles", addedToCart: "Añadido al carrito", viewCart: "Ver carrito", checkout: "Pagar", keepShopping: "Seguir comprando",
    itemNumber: "Artículo {n}", percentOff: "{n} % de descuento", bundleGift: "Gratis con tu pack",
    giftGone: "Se ha quitado {title}: solo es gratis con la oferta completa.",
  },
  it: {
    close: "Chiudi carrello", cart: "Carrello", remove: "Rimuovi", increase: "Aumenta quantità",
    decrease: "Riduci quantità", quantity: "Quantità", add: "Aggiungi", added: "Aggiunto",
    adding: "Aggiunta…", soldOut: "Esaurito", updated: "Carrello aggiornato",
    error: "Qualcosa è andato storto. Riprova.", previous: "Precedente", next: "Successivo",
    applied: "Applicato", removeCode: "Rimuovi codice", each: "cad.", loading: "Caricamento…", limit: "Solo {count} disponibili", addedToCart: "Aggiunto al carrello", viewCart: "Vedi carrello", checkout: "Cassa", keepShopping: "Continua lo shopping",
    itemNumber: "Articolo {n}", percentOff: "-{n}%", bundleGift: "Gratis con il tuo bundle",
    giftGone: "{title} è stato rimosso: è gratis solo con l’offerta completa.",
  },
  nl: {
    close: "Winkelwagen sluiten", cart: "Winkelwagen", remove: "Verwijderen", increase: "Aantal verhogen",
    decrease: "Aantal verlagen", quantity: "Aantal", add: "Toevoegen", added: "Toegevoegd",
    adding: "Toevoegen…", soldOut: "Uitverkocht", updated: "Winkelwagen bijgewerkt",
    error: "Er ging iets mis. Probeer het opnieuw.", previous: "Vorige", next: "Volgende",
    applied: "Toegepast", removeCode: "Code verwijderen", each: "per stuk", loading: "Laden…", limit: "Slechts {count} beschikbaar", addedToCart: "Toegevoegd aan winkelwagen", viewCart: "Bekijk winkelwagen", checkout: "Afrekenen", keepShopping: "Verder winkelen",
    itemNumber: "Artikel {n}", percentOff: "{n}% korting", bundleGift: "Gratis bij je bundel",
    giftGone: "{title} is verwijderd: alleen gratis bij de volledige aanbieding.",
  },
};

/** Translatable plain fields per block type (dot paths for nested ones). */
const BLOCK_FIELDS: Partial<Record<BlockType, string[]>> = {
  rewards: ["progressText", "doneText", "note", "giftsHeading", "giftButton", "giftPriceLabel"],
  gift: ["title", "lockedText", "buttonLabel", "priceLabel"],
  items: ["savingsBadge", "removeText", "subscribe.text", "lowStockText", "linePill"],
  upsell: ["title", "buttonLabel"],
  addon: ["title", "text", "priceText"],
  discount: ["label", "placeholder", "buttonLabel", "errorText"],
  note: ["label", "placeholder"],
  savings: ["text"],
  totals: ["subtotalLabel", "discountsLabel", "shippingLabel", "shippingText", "shippingDoneText", "totalLabel", "taxNote"],
  checkout: ["label", "continueLabel", "viewCartLabel", "savingsChip"],
  express: ["dividerText"],
  banner: ["title", "text", "cta"],
  notice: ["text", "linkLabel", "popover"],
  countdown: ["text", "endedText"],
  text: ["text"],
  button: ["label"],
  image: ["image.alt"],
};

/** Translatable fields of list items, per block type and list. */
const LIST_FIELDS: Partial<Record<BlockType, Record<string, string[]>>> = {
  announcement: { items: ["text"] },
  rewards: { goals: ["label", "neededText", "unlockedText"] },
  trust: { items: ["title", "text"] },
};

const HEADER_FIELDS: (keyof Header)[] = ["title", "countText", "closeText", "subtitle"];

const FIELD_LABELS: Record<string, string> = {
  progressText: "Progress text",
  doneText: "Done text",
  lockedText: "Locked text",
  buttonLabel: "Button",
  priceLabel: "Price label",
  savingsBadge: "Savings badge",
  removeText: "Remove text",
  "subscribe.text": "Subscribe text",
  placeholder: "Placeholder",
  errorText: "Error text",
  subtotalLabel: "Subtotal label",
  discountsLabel: "Discounts label",
  shippingLabel: "Shipping label",
  shippingText: "Shipping text",
  totalLabel: "Total label",
  taxNote: "Tax note",
  continueLabel: "Continue link",
  viewCartLabel: "View cart link",
  dividerText: "Divider text",
  cta: "Button",
  linkLabel: "Link label",
  popover: "Popover text",
  endedText: "Ended text",
  countText: "Count text",
  closeText: "Close text",
  "image.alt": "Image alt text",
  lowStockText: "Low-stock text",
  linePill: "Line pill",
  shippingDoneText: "Shipping text (goal reached)",
  savingsChip: "Savings chip",
  neededText: "Text before tier",
  unlockedText: "Text once unlocked",
  giftsHeading: "Gift picker heading",
  giftButton: "Gift button",
  giftPriceLabel: "Gift price label",
};

const fieldLabel = (field: string) =>
  FIELD_LABELS[field] ?? field.charAt(0).toUpperCase() + field.slice(1);

function getPath(object: unknown, path: string): unknown {
  let value: unknown = object;
  for (const part of path.split(".")) {
    if (!value || typeof value !== "object") return undefined;
    value = (value as Record<string, unknown>)[part];
  }
  return value;
}

function setPath(object: Record<string, unknown>, path: string, text: string) {
  const parts = path.split(".");
  let target = object;
  for (const part of parts.slice(0, -1)) {
    const next = target[part];
    if (!next || typeof next !== "object") return;
    target = next as Record<string, unknown>;
  }
  target[parts[parts.length - 1]] = text;
}

export interface TextEntry {
  key: string;
  /** Human label, e.g. "Cart items · Savings badge". */
  label: string;
  /** Default-language text. */
  value: string;
  /** Where it lives (editor grouping). */
  group: "header" | "body" | "footer" | "empty" | "ui";
  blockId?: string;
}

function blockTexts(block: Block, group: TextEntry["group"]): TextEntry[] {
  // Canvas layers (nested shapes included) are keyed by canvas.ts.
  if (block.type === "canvas") return canvasTexts(block).map((entry) => ({ ...entry, group, blockId: block.id }));
  const out: TextEntry[] = [];
  const name = block.name || BLOCK_META[block.type]?.label || block.type;
  for (const field of BLOCK_FIELDS[block.type] ?? []) {
    const value = getPath(block, field);
    if (typeof value === "string" && value.trim())
      out.push({ key: `${block.id}.${field}`, label: `${name} · ${fieldLabel(field)}`, value, group, blockId: block.id });
  }
  const lists = LIST_FIELDS[block.type] ?? {};
  for (const [list, fields] of Object.entries(lists)) {
    const items = (block as unknown as Record<string, unknown>)[list];
    if (!Array.isArray(items)) continue;
    items.forEach((item, index) => {
      if (!item || typeof item !== "object") return;
      const record = item as Record<string, unknown>;
      for (const field of fields) {
        const value = record[field];
        if (typeof value === "string" && value.trim())
          out.push({
            key: `${block.id}.${list}.${String(record.id)}.${field}`,
            label: `${name} · ${index + 1} · ${fieldLabel(field)}`,
            value,
            group,
            blockId: block.id,
          });
      }
    });
  }
  return out;
}

/** Every translatable text of a design (merchant texts, then built-in words). */
export function collectTexts(design: CartDesign, options: { ui?: boolean } = {}): TextEntry[] {
  const out: TextEntry[] = [];
  for (const field of HEADER_FIELDS) {
    const value = design.header[field];
    if (typeof value === "string" && value.trim())
      out.push({ key: `header.${field}`, label: `Header · ${fieldLabel(field)}`, value, group: "header" });
  }
  for (const zone of ["body", "footer", "empty"] as const)
    for (const block of design[zone]) out.push(...blockTexts(block, zone));
  if (options.ui !== false)
    for (const [word, value] of Object.entries(UI_TEXT_DEFAULTS))
      out.push({ key: `ui.${word}`, label: `Built-in · ${word}`, value, group: "ui" });
  return out;
}

const isText = (value: unknown) => typeof value === "string" && value.trim() !== "";

function translateBlock(block: Block, map: Record<string, string>): Block {
  if (block.type === "canvas") return applyCanvasTranslations(block, map);
  const copy = JSON.parse(JSON.stringify(block)) as Block & Record<string, unknown>;
  for (const field of BLOCK_FIELDS[block.type] ?? []) {
    const text = map[`${block.id}.${field}`];
    if (text?.trim() && isText(getPath(copy, field))) setPath(copy, field, text);
  }
  for (const [list, fields] of Object.entries(LIST_FIELDS[block.type] ?? {})) {
    const items = copy[list];
    if (!Array.isArray(items)) continue;
    for (const item of items) {
      if (!item || typeof item !== "object") continue;
      const record = item as Record<string, unknown>;
      for (const field of fields) {
        const text = map[`${block.id}.${list}.${String(record.id)}.${field}`];
        if (text?.trim() && isText(record[field])) record[field] = text;
      }
    }
  }
  return copy;
}

/**
 * The design with `map`'s texts in place (blank entries keep the default text).
 * A text the merchant emptied stays empty, also when an old translation of it is still stored.
 */
export function applyTranslations(design: CartDesign, map: Record<string, string> | null | undefined): CartDesign {
  if (!map || !Object.keys(map).length) return design;
  const header = { ...design.header };
  for (const field of HEADER_FIELDS) {
    const text = map[`header.${field}`];
    if (text?.trim() && isText(header[field])) (header as Record<string, unknown>)[field] = text;
  }
  return {
    ...design,
    header,
    body: design.body.map((block) => translateBlock(block, map)),
    footer: design.footer.map((block) => translateBlock(block, map)),
    empty: design.empty.map((block) => translateBlock(block, map)),
  };
}

/** The language's map: "pt-BR", else "pt", else nothing. */
export function translationsFor(
  design: Pick<CartDesign, "translations">,
  locale: string | undefined,
): Record<string, string> | undefined {
  if (!locale || !design.translations) return undefined;
  return design.translations[locale] ?? design.translations[locale.split("-")[0]];
}

/**
 * A built-in word: the merchant's translation, else the ready-made pack for
 * the language, else English.
 */
export function t(
  word: UiTextKey,
  locale?: string,
  map?: Record<string, string> | null,
): string {
  const own = map?.[`ui.${word}`];
  if (own?.trim()) return own;
  const base = locale?.split("-")[0].toLowerCase();
  return (base && UI_TEXT_PACKS[base]?.[word]) || UI_TEXT_DEFAULTS[word];
}
