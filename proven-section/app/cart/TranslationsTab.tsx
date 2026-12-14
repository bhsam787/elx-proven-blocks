/**
 * Translations (Chopi's TranslationsPanel, ported): every text of the drawer
 * per shop language, % progress, "Missing only", search, and the preview
 * switches to the language being translated.
 */
import { useContext, useMemo, useState } from "react";
import type { CartDesign } from "../../packages/cart-core/src/types";
import { collectTexts, UI_TEXT_PACKS, type TextEntry, type UiTextKey } from "../../packages/cart-core/src/translations";
import { useFieldValue } from "../components/useFieldValue";
import { PolarisField, Press } from "../widgets/SettingsForm";
import { HighlightContext } from "./fields";

export interface ShopLanguage {
  locale: string;
  name: string;
  primary: boolean;
}

const GROUP_LABEL: Record<TextEntry["group"], string> = {
  header: "Header",
  body: "Body",
  footer: "Footer",
  empty: "Empty cart",
  ui: "Built-in words",
};

function SearchField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const ref = useFieldValue<HTMLElement & { value: string }>("input", value, onChange);
  return <s-search-field ref={ref as never} label="Search texts" labelAccessibilityVisibility="exclusive" placeholder="Search texts" />;
}

export function TranslationsTab({
  design,
  languages,
  locale,
  onLocale,
  onTranslate,
}: {
  design: CartDesign;
  languages: ShopLanguage[];
  /** The language being translated (the preview shows it). */
  locale: string;
  onLocale: (locale: string) => void;
  onTranslate: (locale: string, key: string, value: string) => void;
}) {
  const highlight = useContext(HighlightContext);
  const others = languages.filter((language) => !language.primary);
  const primary = languages.find((language) => language.primary);
  const [missingOnly, setMissingOnly] = useState(false);
  const [query, setQuery] = useState("");
  const entries = useMemo(() => collectTexts(design), [design]);

  const valueOf = (entry: TextEntry, language = locale) => design.translations?.[language]?.[entry.key] ?? "";
  const builtIn = (entry: TextEntry, language = locale) =>
    entry.key.startsWith("ui.") ? UI_TEXT_PACKS[language.split("-")[0].toLowerCase()]?.[entry.key.slice(3) as UiTextKey] : undefined;
  const isDone = (entry: TextEntry, language = locale) => Boolean(valueOf(entry, language).trim() || builtIn(entry, language));

  if (!others.length)
    return (
      <s-section heading="Your store sells in one language">
        <s-stack gap="base">
          <s-paragraph color="subdued">
            Add languages in Shopify ({primary?.name ?? "your default"} is your default). They show up here to translate your
            drawer.
          </s-paragraph>
          <div>
            <s-button href="shopify://admin/settings/languages" target="_top">
              Add languages in Settings
            </s-button>
          </div>
        </s-stack>
      </s-section>
    );

  const done = entries.filter((entry) => isDone(entry)).length;
  const words = query.trim().toLowerCase();
  const shown = entries.filter(
    (entry) =>
      (!missingOnly || !isDone(entry)) &&
      (!words || `${entry.value} ${valueOf(entry)} ${entry.label}`.toLowerCase().includes(words)),
  );
  const groups = [...new Set(shown.map((entry) => entry.group))];
  const language = others.find((candidate) => candidate.locale === locale);
  const percent = Math.round((done / (entries.length || 1)) * 100);

  return (
    <s-stack gap="base">
      <s-section heading="Translations">
        <s-stack gap="base">
          <div className="pve-seg" role="radiogroup" aria-label="Language">
            {others.map((candidate) => {
              const translated = entries.filter((entry) => isDone(entry, candidate.locale)).length;
              return (
                <Press key={candidate.locale} pressed={candidate.locale === locale} onPress={() => onLocale(candidate.locale)}>
                  {candidate.name} · {Math.round((translated / (entries.length || 1)) * 100)}%
                </Press>
              );
            })}
          </div>
          <s-stack gap="small-200">
            <s-stack direction="inline" gap="small-200" alignItems="center" justifyContent="space-between">
              <s-text type="strong">
                {done} of {entries.length} texts translated
              </s-text>
              <s-text color="subdued">{percent}%</s-text>
            </s-stack>
            <div className="pvc-meter" role="progressbar" aria-label={`${language?.name ?? locale} progress`} aria-valuemin={0} aria-valuemax={entries.length} aria-valuenow={done}>
              <span style={{ width: `${percent}%` }} />
            </div>
            <s-text color="subdued">Empty texts show in {primary?.name ?? "the default language"}. The preview shows {language?.name ?? locale}.</s-text>
          </s-stack>
          <div className="pvc-trbar">
            <SearchField value={query} onChange={setQuery} />
            <Press pressed={missingOnly} onPress={() => setMissingOnly((current) => !current)}>
              Missing only · {entries.length - done}
            </Press>
          </div>
        </s-stack>
      </s-section>

      {groups.length === 0 ? (
        <s-section>
          <s-stack gap="base" alignItems="center">
            <s-text type="strong">{missingOnly && !words ? `Everything is translated into ${language?.name ?? locale}` : "No texts match"}</s-text>
            {(missingOnly || words) && (
              <s-button
                onClick={() => {
                  setMissingOnly(false);
                  setQuery("");
                }}
              >
                Show all texts
              </s-button>
            )}
          </s-stack>
        </s-section>
      ) : (
        groups.map((group) => {
          const rows = shown.filter((entry) => entry.group === group);
          const missing = rows.filter((entry) => !isDone(entry)).length;
          return (
            <s-section key={group} heading={GROUP_LABEL[group]}>
              {missing > 0 ? (
                <s-badge slot="secondary-actions" tone="warning">
                  {missing} missing
                </s-badge>
              ) : null}
              <s-stack gap="base">
                {rows.map((entry) => {
                  const ready = builtIn(entry);
                  const target = entry.blockId ?? (entry.group === "header" ? "header" : null);
                  return (
                    // Hover outlines the text's block in the preview.
                    // eslint-disable-next-line jsx-a11y/no-static-element-interactions
                    <div
                      key={entry.key}
                      className={`pvc-tr${isDone(entry) ? "" : " is-missing"}`}
                      onMouseEnter={() => highlight(target)}
                      onMouseLeave={() => highlight(null)}
                    >
                      <PolarisField
                        label={entry.label}
                        value={valueOf(entry)}
                        placeholder={ready ? `${ready} (built in)` : entry.value}
                        details={`Original: ${entry.value}`}
                        onValue={(value) => onTranslate(locale, entry.key, value)}
                      />
                      {!valueOf(entry) && !ready && (
                        <s-button variant="tertiary" onClick={() => onTranslate(locale, entry.key, entry.value)}>
                          Copy original
                        </s-button>
                      )}
                    </div>
                  );
                })}
              </s-stack>
            </s-section>
          );
        })
      )}
    </s-stack>
  );
}
