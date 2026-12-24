/** A language the store is published in (Shopify Settings → Languages). */
export interface ShopLanguage {
  locale: string;
  name: string;
  /** The main language: the one the settings are written in. */
  primary: boolean;
}

export const mainLanguage = (languages: ShopLanguage[]) => languages.find((language) => language.primary);
export const languageName = (languages: ShopLanguage[], locale: string) => languages.find((language) => language.locale === locale)?.name ?? locale;
/** Posted by the language switcher in a preview's store header (preview/renderer.server.js). */
export const PREVIEW_LANGUAGE_MESSAGE = "elx:preview-language";
