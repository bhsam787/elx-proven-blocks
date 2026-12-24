import { useEffect, useState } from "react";
import { THEME_BLOCK_HANDLE } from "../sections/catalog";

export type BlockStatus = {
  state: "loading" | "ready" | "unknown";
  /**
   * The ELX Proven Section block is on the live theme. There is one block for
   * every section, so this can't tell which sections it shows.
   */
  onTheme: boolean;
};

/**
 * Whether our theme block is placed on the live theme (App Bridge reads the
 * theme app extension's activations).
 */
export function useActiveBlocks(): BlockStatus {
  const [status, setStatus] = useState<BlockStatus>({ state: "loading", onTheme: false });
  useEffect(() => {
    let cancelled = false;
    shopify.app
      .extensions()
      .then((extensions) => {
        const blocks = extensions
          .filter((extension) => extension.type === "theme_app_extension")
          .flatMap(
            (extension) =>
              (extension.activations ?? []) as unknown as { handle: string; status: string }[],
          );
        const onTheme = blocks.some((block) => block.status === "active" && block.handle === THEME_BLOCK_HANDLE);
        if (!cancelled) setStatus({ state: "ready", onTheme });
      })
      .catch(() => !cancelled && setStatus({ state: "unknown", onTheme: false }));
    return () => {
      cancelled = true;
    };
  }, []);
  return status;
}
