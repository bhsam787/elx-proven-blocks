/**
 * A numbered, step-by-step guide: each step is done (green check), the one to
 * do now (black number) or still to come (grey). Styles: `.pv-steps` in app.css.
 */
import type { ReactNode } from "react";

export type StepState = "done" | "now" | "todo";

/** The states of a list of steps: everything finished is done, the first unfinished one is "now". */
export function stepStates(done: boolean[]): StepState[] {
  const next = done.indexOf(false);
  return done.map((ok, index) => (ok ? "done" : index === next ? "now" : "todo"));
}

export function Steps({ children, label }: { children: ReactNode; label: string }) {
  return (
    <ol className="pv-steps" aria-label={label}>
      {children}
    </ol>
  );
}

export function Step({ n, state, title, text, children }: { n: number; state: StepState; title: string; text?: ReactNode; children?: ReactNode }) {
  return (
    <li className={`pv-step is-${state}`} aria-current={state === "now" ? "step" : undefined}>
      <span className="pv-step__mark" aria-hidden="true">
        {state === "done" ? (
          <svg viewBox="0 0 16 16" width="14" height="14">
            <path d="m3.5 8.4 3 3 6-6.6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        ) : (
          n
        )}
      </span>
      <div className="pv-step__main">
        <h3 className="pv-step__title">
          {title}
          {state === "done" && <span className="pm-visually-hidden"> (done)</span>}
        </h3>
        {text && <p className="pv-step__text">{text}</p>}
        {children && <div className="pv-step__body">{children}</div>}
      </div>
    </li>
  );
}
