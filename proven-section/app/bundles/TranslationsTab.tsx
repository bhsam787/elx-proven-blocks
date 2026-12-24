/** Translations: the bundle's words per shop language. Blank = the main language's text. */
import type { Bundle, BundleCopy, Tier } from "../../packages/bundle-core/src/types";
import { PolarisField, PolarisSelect } from "../widgets/SettingsForm";
import type { Change } from "./OfferTab";

export interface ShopLanguage {
  locale: string;
  name: string;
  primary: boolean;
}

const COPY_FIELDS: { key: keyof BundleCopy; label: string }[] = [
  { key: "heading", label: "Heading" },
  { key: "subheading", label: "Subheading" },
  { key: "progress", label: "Progress" },
  { key: "done", label: "When the deal is reached" },
  { key: "button", label: "Button label" },
  { key: "unit", label: "Unit word" },
  { key: "single", label: "Choice 1: the product alone" },
  { key: "full", label: "Choice 2: the offer" },
];

/** The main-language text of a word ("button" / "unit" live in the design). */
const sourceOf = (bundle: Bundle, key: keyof BundleCopy) =>
  key === "button" ? (bundle.kind === "box" || bundle.design.addButton === "own" ? bundle.design.buttonLabel : undefined) : key === "unit" ? (bundle.kind === "tiers" && bundle.design.showUnitPrice ? bundle.design.unitLabel : undefined) : bundle.copy[key];
const TIER_FIELDS: { key: "title" | "subtitle" | "badge"; label: string }[] = [
  { key: "title", label: "Title" },
  { key: "subtitle", label: "Subtitle" },
  { key: "badge", label: "Badge" },
];

export function TranslationsTab({ bundle, change, languages, locale, onLocale }: {
  bundle: Bundle;
  change: Change;
  languages: ShopLanguage[];
  locale: string;
  onLocale: (locale: string) => void;
}) {
  const others = languages.filter((language) => !language.primary);
  if (!others.length)
    return (
      <s-section heading="Translations">
        <s-paragraph color="subdued">
          Your store has one language. Add a language in Settings → Languages, and its words appear here to translate.
        </s-paragraph>
      </s-section>
    );
  const current = bundle.translations?.[locale] ?? {};
  // Sets keep their deal in tiers[0] but never show its title, so only tiers and box sizes have words here.
  const tiers: Tier[] = bundle.kind === "tiers" ? (bundle.tiers ?? []) : bundle.kind === "box" ? (bundle.box?.tiers ?? []) : [];
  const write = (next: NonNullable<Bundle["translations"]>[string], key: string) =>
    change({ ...bundle, translations: { ...(bundle.translations ?? {}), [locale]: next } }, `tr:${locale}:${key}`);
  const copyKeys = COPY_FIELDS.filter((field) => sourceOf(bundle, field.key) || current.copy?.[field.key]);
  const filled = copyKeys.filter((field) => current.copy?.[field.key]).length +
    tiers.reduce((sum, tier) => sum + TIER_FIELDS.filter((field) => tier[field.key] && current.tiers?.[tier.id]?.[field.key]).length, 0);
  const total = copyKeys.length + tiers.reduce((sum, tier) => sum + TIER_FIELDS.filter((field) => tier[field.key]).length, 0);

  return (
    <>
      <s-section heading="Translations">
        <s-stack gap="small-200">
          <PolarisSelect
            label="Language"
            value={locale}
            options={others.map((language) => ({ value: language.locale, label: language.name }))}
            onValue={onLocale}
            details={`${filled} of ${total} texts translated. The preview shows this language while this tab is open.`}
          />
        </s-stack>
      </s-section>
      <s-section heading="Words">
        <s-stack gap="base">
          {copyKeys.length === 0 && <s-text color="subdued">This bundle has no heading or other words yet.</s-text>}
          {copyKeys.map((field) => (
            <PolarisField
              key={field.key}
              label={field.label}
              value={current.copy?.[field.key] ?? ""}
              placeholder={sourceOf(bundle, field.key) ?? ""}
              onValue={(value) => write({ ...current, copy: { ...(current.copy ?? {}), [field.key]: value || undefined } }, `copy:${field.key}`)}
            />
          ))}
        </s-stack>
      </s-section>
      {tiers.length > 0 && (
        <s-section heading={bundle.kind === "box" ? "Box sizes" : "Tiers"}>
          <s-stack gap="base">
            {tiers.map((tier) => (
              <s-box key={tier.id} padding="small-200" borderWidth="base" borderRadius="base">
                <s-stack gap="small-200">
                  <s-text type="strong">{tier.title || `${tier.qty}×`}</s-text>
                  {TIER_FIELDS.filter((field) => tier[field.key]).map((field) => (
                    <PolarisField
                      key={field.key}
                      label={field.label}
                      value={current.tiers?.[tier.id]?.[field.key] ?? ""}
                      placeholder={tier[field.key] ?? ""}
                      onValue={(value) =>
                        write(
                          {
                            ...current,
                            tiers: { ...(current.tiers ?? {}), [tier.id]: { ...(current.tiers?.[tier.id] ?? {}), [field.key]: value || undefined } },
                          },
                          `tier:${tier.id}:${field.key}`,
                        )
                      }
                    />
                  ))}
                </s-stack>
              </s-box>
            ))}
          </s-stack>
        </s-section>
      )}
    </>
  );
}
