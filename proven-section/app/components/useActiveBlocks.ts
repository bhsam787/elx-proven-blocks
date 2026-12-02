import { useEffect, useState } from "react";
import { THEME_BLOCK_HANDLE } from "../sections/catalog";

export type BlockStatus = {
  state: "loading" | "ready" | "unknown";
  /** Active block handles on the live theme. */
  active: Set<string>;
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
  const [status, setStatus] = useState<BlockStatus>({ state: "loading", active: new Set(), onTheme: false });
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
        const active = new Set(
          blocks.filter((block) => block.status === "active").map((block) => block.handle),
        );
        if (!cancelled) setStatus({ state: "ready", active, onTheme: active.has(THEME_BLOCK_HANDLE) });
      })
      .catch(() => !cancelled && setStatus({ state: "unknown", active: new Set(), onTheme: false }));
    return () => {
      cancelled = true;
    };
  }, []);
  return status;
}
