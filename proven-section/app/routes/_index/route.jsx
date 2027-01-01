import { redirect } from "react-router";

export const loader = async ({ request }) => {
  const url = new URL(request.url);
  if (url.searchParams.get("shop")) {
    throw redirect(`/app?${url.searchParams.toString()}`);
  }
  return null;
};

/** The public page of the app's URL (the app is opened from Shopify). */
export default function Landing() {
  return (
    <main style={{ fontFamily: "Inter, system-ui, sans-serif", maxWidth: 640, margin: "96px auto", padding: "0 20px", color: "#1b1530" }}>
      <h1 style={{ fontSize: 36, letterSpacing: "-0.02em" }}>ELX: Sections, Cart & Bundles</h1>
      <p style={{ fontSize: 17, lineHeight: 1.6, color: "#5a5470" }}>
        Add store sections that already won real A/B tests. Every section in
        the library comes with the test results behind it, so you add what
        works, not what looks nice.
      </p>
    </main>
  );
}
