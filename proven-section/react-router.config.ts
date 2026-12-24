import type { Config } from "@react-router/dev/config";

export default {
  // The browser knows every page from the start: no extra request before a page change.
  routeDiscovery: { mode: "initial" },
} satisfies Config;
