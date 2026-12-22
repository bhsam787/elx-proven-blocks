import type { AdminApiContext } from "@shopify/shopify-app-react-router/server";

const LOCALES_QUERY = `#graphql
  query Locales { shopLocales { locale name primary published } }
`;

/** The store's languages besides its main one (none when they can't be read). */
export async function otherLocales(admin: AdminApiContext): Promise<{ locale: string; name: string }[]> {
  try {
    const response = await admin.graphql(LOCALES_QUERY);
    const { data } = await response.json();
    return ((data?.shopLocales ?? []) as { locale: string; name: string; primary: boolean }[])
      .filter((item) => !item.primary)
      .map(({ locale, name }) => ({ locale, name }));
  } catch {
    // No locales scope yet (needs the app's updated access).
    return [];
  }
}
