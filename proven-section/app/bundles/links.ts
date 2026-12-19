/** Theme editor deep link that adds the "ELX Bundle" block (handle `bundle`) to the product template's main section. */
export const blockDeepLink = (shop: string, apiKey: string) =>
  `https://${shop}/admin/themes/current/editor?template=product&addAppBlockId=${encodeURIComponent(apiKey)}/bundle&target=mainSection`;
