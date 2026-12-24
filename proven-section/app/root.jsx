import { useEffect } from "react";
import { Links, Meta, Outlet, Scripts, ScrollRestoration } from "react-router";
import { installSelectedLock } from "./components/lockSelected";

/** Black CTAs = #0A0A0A (user). Polaris' button variables carry a build id that changes with Polaris
 * updates (app.css covers the current one); this finds the live id and sets the same colours. */
function useBlackCta() {
  useEffect(() => {
    const apply = () => {
      for (const sheet of document.adoptedStyleSheets || []) {
        let rules = [];
        try {
          rules = [...sheet.cssRules];
        } catch {
          continue;
        }
        for (const rule of rules) {
          const match = /--p-color-button-primary-bg-([a-z0-9]+):/.exec(rule.cssText);
          if (!match) continue;
          const style = document.documentElement.style;
          style.setProperty(`--p-color-button-primary-bg-${match[1]}`, "#0a0a0a");
          style.setProperty(`--p-color-button-primary-bg-hover-${match[1]}`, "#000");
          style.setProperty(`--p-color-button-primary-bg-active-${match[1]}`, "#000");
          return true;
        }
      }
      return false;
    };
    if (apply() || !window.customElements) return;
    window.customElements.whenDefined("s-button").then(() => {
      if (!apply()) setTimeout(apply, 1500);
    });
  }, []);
}

export default function App() {
  useBlackCta();
  // The selected option of any one-of-several choice can't be clicked again (user, 2026-12-24).
  useEffect(() => installSelectedLock(), []);
  return (
    // The Shopify admin adds classes to <html> before React hydrates.
    <html lang="en" suppressHydrationWarning>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width,initial-scale=1" />
        <link rel="preconnect" href="https://cdn.shopify.com/" />
        <link
          rel="stylesheet"
          href="https://cdn.shopify.com/static/fonts/inter/v4/styles.css"
        />
        {/* ELX brand type: Roboto for our headings and numbers. */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Roboto:wght@400;500;700;900&display=swap"
        />
        <Meta />
        <Links />
      </head>
      <body>
        <Outlet />
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}
