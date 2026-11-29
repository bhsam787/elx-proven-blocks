import { useEffect, useState } from "react";

export type BlockStatus = { state: "loading" | "ready" | "unknown"; active: Set<string> };

/**
 * Which of our theme blocks are placed on the live theme (App Bridge reads
 * the theme app extension's activations).
 */
export function useActiveBlocks(): BlockStatus {
  const [status, setStatus] = useState<BlockStatus>({ state: "loading", active: new Set() });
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
        if (!cancelled) setStatus({ state: "ready", active });
      })
      .catch(() => !cancelled && setStatus({ state: "unknown", active: new Set() }));
    return () => {
      cancelled = true;
    };
  }, []);
  return status;
}
