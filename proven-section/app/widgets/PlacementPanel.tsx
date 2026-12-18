import { useState } from "react";
import { PolarisField, Press } from "./SettingsForm";
import {
  describePlacement,
  hasItemRules,
  hasRules,
  PAGE_TYPES,
  type PageType,
  type Placement,
  type PlaceRef,
} from "./placement";

type Picked = { id: string; handle: string; title: string };

/** Comma or Enter adds what was typed; duplicates (any case) are skipped. */
export function TagInput({
  label,
  values,
  onChange,
  details,
  placeholder,
  suggestions = [],
}: {
  label: string;
  values: string[];
  onChange: (values: string[]) => void;
  details?: string;
  placeholder?: string;
  suggestions?: string[];
}) {
  const [draft, setDraft] = useState("");
  const add = (text: string) => {
    const next = [...values];
    for (const part of text.split(",")) {
      const tag = part.replace(/[|\s]+/g, " ").trim().slice(0, 40);
      if (tag && !next.some((item) => item.toLowerCase() === tag.toLowerCase())) next.push(tag);
    }
    if (next.length !== values.length) onChange(next);
  };
  const offered = suggestions.filter((tag) => !values.some((item) => item.toLowerCase() === tag.toLowerCase()));
  return (
    <s-stack gap="small-200">
      {/* Enter adds the tag (key events cross the field's shadow root). */}
      {/* eslint-disable-next-line jsx-a11y/no-static-element-interactions */}
      <div
        className="pvp-taginput"
        onKeyDown={(event) => {
          if (event.key !== "Enter") return;
          event.preventDefault();
          add(draft);
          setDraft("");
        }}
      >
        <PolarisField
          label={label}
          value={draft}
          placeholder={placeholder}
          details={details}
          onValue={(next) => {
            if (next.includes(",")) {
              add(next);
              setDraft("");
            } else setDraft(next);
          }}
        />
        <s-button
          disabled={!draft.trim() || undefined}
          onClick={() => {
            add(draft);
            setDraft("");
          }}
        >
          Add
        </s-button>
      </div>
      {values.length > 0 && (
        <ul className="pvp-chips" aria-label={label}>
          {values.map((tag) => (
            <li key={tag}>
              <span>{tag}</span>
              <s-button
                variant="tertiary"
                icon="x"
                accessibilityLabel={`Remove ${tag}`}
                onClick={() => onChange(values.filter((item) => item !== tag))}
              />
            </li>
          ))}
        </ul>
      )}
      {offered.length > 0 && (
        <s-stack direction="inline" gap="small-200" alignItems="center">
          <s-text color="subdued">Your tags:</s-text>
          {offered.slice(0, 12).map((tag) => (
            <s-button key={tag} variant="tertiary" icon="plus" onClick={() => onChange([...values, tag])}>
              {tag}
            </s-button>
          ))}
        </s-stack>
      )}
    </s-stack>
  );
}

function RefList({
  label,
  values,
  onChange,
}: {
  label: string;
  values: PlaceRef[];
  onChange: (values: PlaceRef[]) => void;
}) {
  if (!values.length) return null;
  return (
    <ul className="pvp-chips" aria-label={label}>
      {values.map((item) => (
        <li key={item.handle}>
          <span>{item.title}</span>
          <s-button
            variant="tertiary"
            icon="x"
            accessibilityLabel={`Remove ${item.title}`}
            onClick={() => onChange(values.filter((other) => other.handle !== item.handle))}
          />
        </li>
      ))}
    </ul>
  );
}

const toRefs = (picked: Picked[] | undefined) =>
  (picked ?? []).map((item) => ({ id: item.id, handle: item.handle, title: item.title }));

/**
 * The editor's Placement tab: the section's own tags (My sections) and its
 * "Show on" rules (where the storefront block renders it).
 */
export function PlacementPanel({
  place,
  onChange,
  knownTags,
}: {
  place: Placement;
  onChange: (next: Placement, label: string) => void;
  knownTags: string[];
}) {
  const pages = place.pages ?? [];
  const set = (patch: Partial<Placement>, label: string) => onChange({ ...place, ...patch }, label);

  const pickCollections = async () => {
    const picked = (await shopify.resourcePicker({
      type: "collection",
      multiple: true,
      action: "select",
      selectionIds: (place.collections ?? []).filter((item) => item.id).map((item) => ({ id: item.id })),
    })) as unknown as Picked[] | undefined;
    if (picked) set({ collections: toRefs(picked) }, "Collections");
  };
  const pickProducts = async () => {
    const picked = (await shopify.resourcePicker({
      type: "product",
      multiple: true,
      action: "select",
      filter: { variants: false },
      selectionIds: (place.products ?? []).filter((item) => item.id).map((item) => ({ id: item.id })),
    })) as unknown as Picked[] | undefined;
    if (picked) set({ products: toRefs(picked) }, "Products");
  };

  return (
    <s-stack gap="base">
      <s-section heading="Tags">
        <s-stack gap="base">
          <s-paragraph color="subdued">
            Your own labels, like “PDP”, “Black Friday” or “Winter”. Use them to filter and group your sections in My
            sections. Shoppers never see them.
          </s-paragraph>
          <TagInput
            label="Add a tag"
            placeholder="e.g. PDP"
            values={place.tags ?? []}
            suggestions={knownTags}
            onChange={(tags) => set({ tags }, "Tags")}
          />
        </s-stack>
      </s-section>

      <s-section heading="Show on">
        {hasRules(place) && (
          <s-button
            slot="secondary-actions"
            variant="tertiary"
            icon="reset"
            onClick={() => set({ pages: undefined, collections: undefined, products: undefined, productTags: undefined }, "Show on reset")}
          >
            Show everywhere
          </s-button>
        )}
        <s-stack gap="base">
          <s-banner tone={hasRules(place) ? "info" : undefined}>
            <s-text type="strong">Shows on: </s-text>
            {describePlacement(place)}
            {hasRules(place) && (
              <>
                {" "}
                <s-text color="subdued">(in the theme editor, a hidden section shows a short note instead)</s-text>
              </>
            )}
          </s-banner>

          <s-stack gap="small-200">
            <s-text type="strong">Page types</s-text>
            <div className="pve-presets" role="group" aria-label="Page types">
              {PAGE_TYPES.map((page) => {
                const on = pages.includes(page.value);
                return (
                  <Press
                    key={page.value}
                    pressed={on}
                    onPress={() =>
                      set(
                        { pages: on ? pages.filter((item) => item !== page.value) : [...pages, page.value as PageType] },
                        page.label,
                      )
                    }
                  >
                    {page.label}
                  </Press>
                );
              })}
            </div>
            <s-text color="subdued">None picked: every page where you add the block.</s-text>
          </s-stack>

          <s-divider />

          <s-stack gap="small-200">
            <s-text type="strong">Only for these products</s-text>
            <s-text color="subdued">
              A product matches if it is in one of the collections, is one of the products, or has one of the product
              tags. Collection pages match their own collection. Pages without a product (cart, home) then hide the
              section.
            </s-text>
          </s-stack>

          <s-stack gap="small-200">
            <s-stack direction="inline" gap="small-200" alignItems="center" justifyContent="space-between">
              <s-text>Collections</s-text>
              <s-button icon="collection" onClick={() => void pickCollections()}>
                {place.collections?.length ? "Change" : "Pick collections"}
              </s-button>
            </s-stack>
            <RefList label="Collections" values={place.collections ?? []} onChange={(collections) => set({ collections }, "Collections")} />
          </s-stack>

          <s-stack gap="small-200">
            <s-stack direction="inline" gap="small-200" alignItems="center" justifyContent="space-between">
              <s-text>Products</s-text>
              <s-button icon="product" onClick={() => void pickProducts()}>
                {place.products?.length ? "Change" : "Pick products"}
              </s-button>
            </s-stack>
            <RefList label="Products" values={place.products ?? []} onChange={(products) => set({ products }, "Products")} />
          </s-stack>

          <TagInput
            label="Product tags"
            placeholder="e.g. merino"
            details="Products with any of these tags (not case-sensitive)."
            values={place.productTags ?? []}
            onChange={(productTags) => set({ productTags }, "Product tags")}
          />

          {hasItemRules(place) && pages.length > 0 && !pages.some((page) => page === "product" || page === "collection") && (
            <s-banner tone="warning">
              The picked page types have no product, so with product rules this section shows nowhere. Add Product pages or
              Collection pages.
            </s-banner>
          )}
        </s-stack>
      </s-section>
    </s-stack>
  );
}
