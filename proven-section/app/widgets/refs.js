/**
 * Products and collections picked in a section's settings are saved as objects,
 * not as their handle: a merchant can change a handle at any time, the id stays.
 *
 *   { ref: "product" | "collection", id: "gid://shopify/Product/1", handle, title, link?: true, variant?, variantTitle? }
 *
 * `link: true` = picked in a link field (stands for "/products/<handle>"). A link to one
 * variant also has `variant` (its gid) and `variantTitle`: "/products/<handle>?variant=<id>".
 * Everything that renders or publishes a section sees plain values (`flatRefs`):
 * a link path, a handle, or a list of handles, exactly what a typed value looks like.
 * The handle inside is refreshed from the id on every publish (`refreshRefs` in
 * services/refs.server.ts) and when Shopify says a product or collection changed.
 */

/**
 * @typedef {{ ref: "product" | "collection", id: string, handle: string, title?: string, link?: true, variant?: string, variantTitle?: string }} Ref
 */

/** @param {unknown} value @returns {value is Ref} */
export function isRef(value) {
  return (
    !!value &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    (/** @type {Ref} */ (value).ref === "product" || /** @type {Ref} */ (value).ref === "collection") &&
    typeof (/** @type {Ref} */ (value).id) === "string"
  );
}

/** @param {Ref} ref */
export function refPath(ref) {
  const variant = ref.ref === "product" && ref.variant ? String(ref.variant).split("/").pop() : "";
  return `/${ref.ref === "product" ? "products" : "collections"}/${ref.handle}${variant ? `?variant=${variant}` : ""}`;
}

/** What a setting's value means on the store: picked objects become their link or handle. */
export function flatValue(value) {
  if (isRef(value)) return value.link ? refPath(value) : value.handle;
  if (Array.isArray(value) && value.some(isRef)) return value.map((item) => (isRef(item) ? item.handle : item));
  return value;
}

/**
 * The settings as the renderers and the storefront expect them (`__` keys untouched).
 * @template {Record<string, unknown>} T
 * @param {T} settings
 * @returns {T}
 */
export function flatRefs(settings) {
  if (!settings || typeof settings !== "object") return settings;
  let out = null;
  for (const [key, value] of Object.entries(settings)) {
    if (key.startsWith("__")) continue;
    const flat = flatValue(value);
    if (flat !== value) (out ??= { ...settings })[key] = flat;
  }
  return /** @type {T} */ (out ?? settings);
}

/** Every picked id in a value (settings, a list, a row's content…). @returns {string[]} */
export function refIds(value) {
  if (isRef(value)) return [value.id];
  if (Array.isArray(value)) return value.flatMap(refIds);
  if (value && typeof value === "object") return Object.values(value).flatMap(refIds);
  return [];
}

/**
 * The value with every picked object's handle and title brought up to date.
 * Ids Shopify no longer knows keep their last handle.
 * @template T
 * @param {T} value
 * @param {Map<string, { handle: string, title?: string }>} current
 * @returns {{ value: T, changed: boolean }}
 */
export function updateRefs(value, current) {
  let changed = false;
  const walk = (item) => {
    if (isRef(item)) {
      const now = current.get(item.id);
      if (!now || (now.handle === item.handle && (now.title ?? item.title) === item.title)) return item;
      changed = true;
      return { ...item, handle: now.handle, ...(now.title ? { title: now.title } : {}) };
    }
    if (Array.isArray(item)) return item.map(walk);
    if (item && typeof item === "object") return Object.fromEntries(Object.entries(item).map(([key, inner]) => [key, walk(inner)]));
    return item;
  };
  const next = walk(value);
  return { value: changed ? next : value, changed };
}
