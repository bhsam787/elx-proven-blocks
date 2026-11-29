import { redirect } from "react-router";
import { login } from "../../shopify.server";

/**
 * Where the library sends a request that needs a fresh login. With a valid
 * `?shop=` it continues to Shopify's OAuth; without one there's nothing to do
 * here. App Store apps must never ask merchants to type their shop domain
 * (requirement 2.3.1): the app is installed and opened from Shopify.
 */
export const loader = async ({ request }) => {
  await login(request);
  return redirect("/");
};
