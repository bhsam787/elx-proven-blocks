import de from "../../extensions/proven-sections/locales/de.json";

/**
 * The bundle widget's built-in words per language, as the storefront has them (theme
 * locale files); English is the widget's default. Server only: the dev server doesn't
 * serve extension files to the browser, so the editor gets them from its loader.
 */
export const BUNDLE_WORDS: Record<string, Record<string, string>> = { de: de.elx_bundle };

export const bundleWords = (locale?: string) => (locale ? BUNDLE_WORDS[locale.split("-")[0].toLowerCase()] : undefined);
