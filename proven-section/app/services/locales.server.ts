import type { AdminApiContext } from "@shopify/shopify-app-react-router/server";
import type { ShopLanguage } from "../utils/languages";

const LOCALES_QUERY = `#graphql
  query Locales { shopLocales { locale name primary published } }
`;

/** The store's languages, main one included (none when they can't be read). */
export async function shopLanguages(admin: AdminApiContext): Promise<ShopLanguage[]> {
  try {
    const response = await admin.graphql(LOCALES_QUERY);
    const { data } = await response.json();
    return ((data?.shopLocales ?? []) as ShopLanguage[]).map(({ locale, name, primary }) => ({ locale, name, primary }));
  } catch {
    // No locales scope yet (needs the app's updated access).
    return [];
  }
}
