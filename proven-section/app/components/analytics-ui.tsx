/** Numbers in a Polaris card (the bundle editor). The Analytics pages use analytics-ui-classic. */
import type { ReactNode } from "react";

/** One number of a metrics card: label, value, hint. */
export function Kpi({ label, hint, value, format }: {
  label: string;
  hint: ReactNode;
  value: number;
  format: (n: number) => string;
}) {
  return (
    <s-box padding="small-100">
      <s-stack gap="small-200">
        <s-stack direction="inline" gap="small-200" alignItems="center">
          <s-heading>{label}</s-heading>
        </s-stack>
        <span className="pv-pa-kpi">{format(value)}</span>
        <s-text color="subdued">{hint}</s-text>
      </s-stack>
    </s-box>
  );
}

/** The metrics card grid: 4 across, 2 on narrow screens. */
export function KpiGrid({ children, columns = 4 }: { children: ReactNode; columns?: 3 | 4 }) {
  return (
    <s-query-container>
      <s-grid
        gridTemplateColumns={
          columns === 3
            ? "@container (inline-size <= 520px) 1fr, 1fr 1fr 1fr"
            : "@container (inline-size <= 640px) 1fr 1fr, 1fr 1fr 1fr 1fr"
        }
        gap="base"
      >
        {children}
      </s-grid>
    </s-query-container>
  );
}
