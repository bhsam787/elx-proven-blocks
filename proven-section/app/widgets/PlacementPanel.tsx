import { useRef, useState } from "react";
import { PolarisField, Press } from "./polaris";
import type { PageKind } from "../sections/catalog";
import { fitPageTypes } from "../sections/pages";
import { DeviceSwitchCard } from "../components/DeviceSwitches";
import { AddToThemeLink } from "../components/WidgetId";
import {
  describePlacement,
  effectivePlacement,
  lockReason,
  REQUIRED_PAGES,
  suggestedPages,
  hasItemRules,
  PAGE_TYPES,
  type PageType,
  type Placement,
} from "./placement";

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
  const box = useRef<HTMLDivElement>(null);
  /** Empties the field. A field being typed in keeps its own text, so it is emptied directly too. */
  const clear = () => {
    setDraft("");
    const field = box.current?.querySelector("s-text-field");
    if (field) field.value = "";
  };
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
        ref={box}
        onKeyDown={(event) => {
          if (event.key !== "Enter") return;
          event.preventDefault();
          add(draft);
          clear();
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
              clear();
            } else setDraft(next);
          }}
        />
        <s-button
          disabled={!draft.trim() || undefined}
          onClick={() => {
            add(draft);
            clear();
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

/**
 * The editor's Placement tab: which page types the section shows on, and one-click
 * links that add it to the theme. Tags are edited in My sections; different content
 * per product or collection lives in the "Custom data" tab. Product / collection / tag rules can
 * no longer be created here (user, 2026-12-22): saved ones keep working and can be removed.
 */
export function PlacementPanel({
  place,
  onChange,
  type,
  madeFor,
  savedPlace,
  code,
  themeLinks,
  onMakeLive,
  deviceSwitches,
  unsaved = false,
  saving = false,
  onSave,
}: {
  /** The editor has unsaved changes: the Add links wait for Save (the theme editor reads the saved section). */
  unsaved?: boolean;
  saving?: boolean;
  onSave?: () => void;
  deviceSwitches: { name: string; on: string; savedOn: string; testing: string; onChange: (on: string) => void };
  code: string;
  /** The placement as last saved (what the store uses now). */
  savedPlace: Placement;
  /** Theme editor deep links that add the ELX block to each template ("all": header group). */
  themeLinks: { page: string; label: string; url: string }[];
  /** Free plan: this section is a draft, it has to go live before it can show on the store. */
  onMakeLive?: () => void;
  place: Placement;
  onChange: (next: Placement, label: string) => void;
  type: string;
  madeFor?: PageKind;
}) {
  const pages = place.pages ?? [];
  // Locked sections only show on their own pages; the others are suggested theirs.
  const required = REQUIRED_PAGES[type];
  const shown = effectivePlacement(place, type);
  const shownPages = shown.pages ?? [];
  const suggested = required ? [] : suggestedPages(madeFor);
  const leftSuggested = suggested.length > 0 && pages.length > 0 && !suggested.some((page) => pages.includes(page));
  const pageLabel = (page: PageType) => PAGE_TYPES.find((item) => item.value === page)?.label.toLowerCase() ?? page;
  const set = (patch: Partial<Placement>, label: string) => onChange({ ...place, ...patch }, label);
  const saved = describePlacement(effectivePlacement(savedPlace, type));
  // Locked to one page type: nothing to choose.
  const choices = required ? PAGE_TYPES.filter((page) => required.includes(page.value)) : PAGE_TYPES;
  // The pages this section makes sense on come first; the rest stay out of the way unless in use.
  const fits = new Set<string>(madeFor ? fitPageTypes({ id: type, page: madeFor }) : PAGE_TYPES.map((page) => page.value));
  const [more, setMore] = useState(false);
  const isMain = (page: string) => Boolean(required) || fits.has(page) || pages.includes(page as PageType);
  const hiddenCount = choices.filter((page) => !isMain(page.value)).length;

  return (
    <s-stack gap="base">
      <s-section heading="Which pages it shows on">
        {!required && pages.length > 0 && (
          <s-button slot="secondary-actions" variant="tertiary" icon="reset" onClick={() => set({ pages: undefined }, "Every page")}>
            Show on every page
          </s-button>
        )}
        <s-stack gap="base">
          {saved !== describePlacement(shown) && (
            <s-banner tone="warning">
              <s-text type="strong">Not saved yet. </s-text>
              Your store still uses: {saved}. Click Save to apply the change.
            </s-banner>
          )}
          {required && (
            <s-banner tone="info">
              <s-text type="strong">Only on {required.map(pageLabel).join(" and ")}. </s-text>
              {lockReason(type)}
            </s-banner>
          )}
          {choices.length > 1 && (
            <div className="pve-presets" role="group" aria-label="Page types" data-multi>
              {choices.filter((page) => more || isMain(page.value)).map((page) => {
                const current = required ? shownPages : pages;
                const on = current.includes(page.value);
                return (
                  <Press
                    key={page.value}
                    pressed={on}
                    onPress={() => set({ pages: on ? current.filter((item) => item !== page.value) : [...current, page.value] }, page.label)}
                  >
                    {page.label}
                  </Press>
                );
              })}
              {hiddenCount > 0 && !more && (
                <s-button variant="tertiary" onClick={() => setMore(true)}>
                  Other pages
                </s-button>
              )}
            </div>
          )}
          {!required && (
            <s-text color="subdued">
              {pages.length
                ? "On any other page the section stays hidden, even if you added it there."
                : "Nothing picked: it shows on every page you add it to."}
            </s-text>
          )}
          {leftSuggested && (
            <s-banner tone="warning">
              This section was made for {suggested.map(pageLabel).join(" and ")}, and that&apos;s where it won its A/B
              tests. It works elsewhere too, but results may differ.
            </s-banner>
          )}
          {hasItemRules(place) && (
            <s-banner tone="info" heading="Also limited to some products">
              <s-stack gap="small-200">
                <s-paragraph>
                  An earlier setting shows this section only for:{" "}
                  {[...(place.collections ?? []), ...(place.products ?? [])]
                    .map((item) => item.title)
                    .concat((place.productTags ?? []).map((tag) => `tag “${tag}”`))
                    .join(", ")}
                  . Pages without a product (cart, home) hide it.
                </s-paragraph>
                <s-stack direction="inline">
                  <s-button onClick={() => set({ collections: undefined, products: undefined, productTags: undefined }, "Product limit removed")}>
                    Remove this limit
                  </s-button>
                </s-stack>
              </s-stack>
            </s-banner>
          )}
        </s-stack>
      </s-section>

      <DeviceSwitchCard {...deviceSwitches} />

      {onMakeLive && (
        <s-section heading="Add it to your theme">
          <s-stack gap="base">
            <s-paragraph color="subdued">
              This section is a draft, so it doesn&apos;t show on your store yet. Make it live first, then the links to your theme show up here.
            </s-paragraph>
            <div>
              <s-button onClick={onMakeLive}>Make it live</s-button>
            </div>
          </s-stack>
        </s-section>
      )}
      {!onMakeLive && themeLinks.length > 0 && (
        <s-section heading="Add it to your theme">
          <s-stack gap="base">
            <s-paragraph color="subdued">
              One click per page: your theme editor opens on that page with the ELX block added. Paste the ID {code} into
              it and save.
            </s-paragraph>
            {unsaved && (
              <s-banner tone="warning" heading="Save first to add it to your theme">
                <s-stack gap="small-200">
                  <s-paragraph>
                    Your theme uses the saved version of this section, so it would show the old settings. Save, then the Add buttons work.
                  </s-paragraph>
                  {onSave && (
                    <div>
                      <s-button variant="primary" loading={saving || undefined} disabled={saving || undefined} onClick={onSave}>
                        Save
                      </s-button>
                    </div>
                  )}
                </s-stack>
              </s-banner>
            )}
            <ul className="pvp-pages">
              {themeLinks
                .filter((link) => link.page === "all" || (shownPages.length ? shownPages.includes(link.page as PageType) : more || fits.has(link.page)))
                .map((link) => (
                  <li key={link.label}>
                    <s-text>{link.label}</s-text>
                    <AddToThemeLink code={code} href={link.url} unsaved={unsaved}>
                      Add
                    </AddToThemeLink>
                  </li>
                ))}
            </ul>
            <s-text color="subdued">
              Uses each page&apos;s default template. For other templates (e.g. a special product template), switch to it in
              the theme editor and add the ELX Proven Section block there.
            </s-text>
          </s-stack>
        </s-section>
      )}
    </s-stack>
  );
}
