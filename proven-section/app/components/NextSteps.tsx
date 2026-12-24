/** "What to do next" under an A/B test's verdict: the steps from utils/nextSteps, with their buttons. */
import { useEffect, useRef, useState } from "react";
import { useFetcher } from "react-router";
import type { NextAction, NextPlan } from "../utils/nextSteps";
import { Step, Steps, stepStates } from "./Steps";

type Finish = Extract<NextAction, { kind: "finish" }>;

export function NextSteps({ plan, action, fields }: {
  plan: NextPlan;
  /** Where ending the test is posted (this page when left out), with these fields plus `keep`. */
  action?: string;
  fields: Record<string, string>;
}) {
  const fetcher = useFetcher<{ ok: boolean; message?: string; error?: string }>();
  const modal = useRef<HTMLElementTagNameMap["s-modal"]>(null);
  const [asked, setAsked] = useState<Finish | null>(null);
  const busy = fetcher.state !== "idle";
  useEffect(() => {
    // On the answer itself, not on "idle": by then the ended test has taken these steps off the page.
    if (!fetcher.data) return;
    modal.current?.hideOverlay();
    shopify.toast.show((fetcher.data.ok ? fetcher.data.message : fetcher.data.error) ?? "Done", fetcher.data.ok ? undefined : { isError: true });
  }, [fetcher.data]);
  const states = stepStates(plan.steps.map((step) => Boolean(step.done)));
  return (
    <s-section heading="What to do next">
      <Steps label="What to do next">
        {plan.steps.map((step, index) => (
          <Step key={step.title} n={index + 1} state={states[index]} title={step.title} text={step.text}>
            {step.actions?.length ? (
              <s-stack direction="inline" gap="small-200">
                {step.actions.map((item, at) => {
                  // Black only for the step to do now.
                  const variant = at === 0 && states[index] === "now" ? "primary" : "secondary";
                  return item.kind === "link" ? (
                    <s-button key={item.label} variant={variant} href={item.href} target={item.external ? "_blank" : undefined}>
                      {item.label}
                    </s-button>
                  ) : (
                    <s-button
                      key={item.label}
                      variant={variant}
                      disabled={busy || undefined}
                      onClick={() => {
                        setAsked(item);
                        modal.current?.showOverlay();
                      }}
                    >
                      {item.label}
                    </s-button>
                  );
                })}
              </s-stack>
            ) : undefined}
          </Step>
        ))}
      </Steps>
      <s-modal id="pv-next-finish" heading={asked ? `${asked.label}?` : "End the test?"} ref={modal}>
        <s-paragraph>{asked?.confirm} You can&apos;t undo this.</s-paragraph>
        <s-button
          slot="primary-action"
          variant="primary"
          loading={busy || undefined}
          onClick={() => asked && !busy && void fetcher.submit({ ...fields, keep: asked.keep }, { method: "post", ...(action ? { action } : {}) })}
        >
          {asked?.label ?? "End test"}
        </s-button>
        <s-button slot="secondary-actions" commandFor="pv-next-finish" command="--hide">
          Cancel
        </s-button>
      </s-modal>
    </s-section>
  );
}
