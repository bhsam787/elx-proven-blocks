/**
 * Section page "classic" pieces (2026-12-19, user: bring back the single section page from the `old-main`
 * branch). These are the pre-Polaris versions of ProofPanel and the chips, kept apart from `ui.tsx` so the
 * library cards keep their current look. Styles: `app/styles/p-section-classic.css`, scoped to `.pv-classic`.
 */
import { Form, useNavigation } from "react-router";
import { Icon } from "../components/Icon";
import { isEarlyEvidence, pct, type Proof } from "./proof";
import {
  LEVEL_LABEL,
  levelNote,
  type EvidenceLevel,
  type Research,
} from "./research";

/** The page's one action: posts to the page itself, which makes the section and opens the editor. */
export function AddToMyStore({ fill }: { fill?: boolean }) {
  const navigation = useNavigation();
  const creating = navigation.state !== "idle" && navigation.formMethod === "POST";
  return (
    <Form method="post">
      <s-button
        variant="primary"
        icon={fill ? undefined : "wand"}
        inlineSize={fill ? "fill" : undefined}
        loading={creating || undefined}
        onClick={(event) => {
          if (!creating) (event.currentTarget as HTMLElement).closest("form")?.requestSubmit();
        }}
      >
        Add to my store
      </s-button>
    </Form>
  );
}

function LiftBars({ series }: { series: number[] }) {
  if (!series.length) return null;
  const max = Math.max(...series.map((value) => Math.abs(value)), 0.01);
  return (
    <div className="pv-lifts">
      <div
        className="pv-lifts__chart"
        role="img"
        aria-label={`Revenue lift of ${series.length} measured tests`}
      >
        {series.map((value, index) => (
          <span
            key={index}
            className={`pv-lifts__bar${value < 0 ? " is-neg" : ""}`}
            style={{
              height: `${Math.max(4, (Math.abs(value) / max) * 100)}%`,
              animationDelay: `${index * 18}ms`,
            }}
            title={pct(value)}
          />
        ))}
      </div>
      <div className="pv-lifts__legend">
        <span>{pct(series[0])}</span>
        <span>each bar is one winning test</span>
        <span>{pct(series[series.length - 1])}</span>
      </div>
    </div>
  );
}

export function ClassicProofPanel({ proof }: { proof: Proof }) {
  return (
    <section className="pv-panel pv-proof" aria-labelledby="pv-proof-title">
      <h2 id="pv-proof-title" className="pv-panel__title">
        <span className="pv-proof__trophy">
          <Icon name="trophy" size={16} />
        </span>
        Proven in real A/B tests
      </h2>
      <div className="pv-proof__big">
        <span className="pv-proof__number">{pct(proof.medianLift)}</span>
        <span className="pv-proof__unit">
          typical lift in revenue
          <br />
          per visitor
        </span>
      </div>
      <div className="pv-proof__facts">
        <div className="pv-proof__fact">
          <b>{proof.wins}</b>
          <span>winning tests</span>
        </div>
        <div className="pv-proof__fact">
          <b>{proof.brands}</b>
          <span>brands</span>
        </div>
        <div className="pv-proof__fact">
          <b>{pct(proof.bestLift)}</b>
          <span>best result</span>
        </div>
      </div>
      <LiftBars series={proof.liftSeries} />
      <div className="pv-proof__meta">
        {proof.latest && (
          <span>
            <Icon name="clock" size={13} /> Latest win:{" "}
            {new Date(proof.latest).toLocaleDateString("en-US", {
              month: "short",
              year: "numeric",
              timeZone: "UTC", // a date without a time: west of UTC it showed the month before
            })}
          </span>
        )}
        {Object.keys(proof.pages).length > 0 && (
          <span>
            <Icon name="layers" size={13} /> Won most on:{" "}
            {Object.keys(proof.pages)[0].toLowerCase()}
          </span>
        )}
      </div>
      <p className="pv-proof__foot">
        {proof.measured === 1
          ? "From the 1 winning test with revenue data"
          : `Median of the ${proof.measured} winning tests with revenue data`}
        {proof.medianDays
          ? `, each run for about ${Math.round(proof.medianDays / 7)} weeks`
          : ""}
        . These are tests where this pattern won
        {proof.storeWins ? ", ours and those of stores using this app" : ""}; results on your store will
        vary.
      </p>
    </section>
  );
}

export function ClassicTrendingChip() {
  return (
    <span className="pv-chip pv-chip--trending">
      <Icon name="fire" /> Trending
    </span>
  );
}

export function ClassicEarlyEvidenceChip({
  proof,
}: {
  proof: Pick<Proof, "wins" | "brands">;
}) {
  if (!isEarlyEvidence(proof)) return null;
  const why =
    proof.brands <= 1
      ? `All ${proof.wins} winning tests come from one brand so far.`
      : `Only ${proof.wins} winning tests so far.`;
  return (
    <span
      className="pv-chip pv-chip--early"
      title={`${why} Promising, but the evidence is still early.`}
    >
      Early evidence · {proof.wins} {proof.wins === 1 ? "test" : "tests"}
    </span>
  );
}

/* Popular section page (old-main layout, restored 2026-12-19, user): level chip and research panel as they were on old-main. */
const LEVEL_ICON: Record<EvidenceLevel, string> = {
  research: "flask",
  insight: "sparkle",
  popular: "fire",
};

export function ClassicLevelChip({ level, won }: { level: EvidenceLevel; won?: boolean }) {
  return (
    <span
      className={`pv-chip pv-lvl pv-lvl--${level}`}
      title={levelNote(level, won)}
    >
      <Icon name={LEVEL_ICON[level]} size={13} /> {LEVEL_LABEL[level]}
    </span>
  );
}

/** Side panel on the popular section page: the evidence, each finding with its source. */
export function ClassicResearchPanel({ research, won }: { research: Research; won?: boolean }) {
  return (
    <section className={`pv-panel pv-rpanel pv-rpanel--${research.level}`}>
      <div className="pv-rpanel__head">
        <ClassicLevelChip level={research.level} won={won} />
        <p className="pv-rpanel__note">{levelNote(research.level, won)}</p>
      </div>
      {research.ownTests && (
        <p className="pv-rpanel__own">
          <Icon name="trophy" size={14} /> {research.ownTests}
        </p>
      )}
      {research.findings.length > 0 && (
        <ul className="pv-rpanel__list">
          {research.findings.map((finding) => (
            <li key={finding.url + finding.text} className="pv-finding">
              {finding.stat && (
                <b className="pv-finding__stat">{finding.stat}</b>
              )}
              <span className="pv-finding__text">{finding.text}</span>
              <a
                className="pv-finding__src"
                href={finding.url}
                target="_blank"
                rel="noreferrer"
              >
                {finding.source}, {finding.year} · {finding.kind}
                <Icon name="external" size={11} />
              </a>
            </li>
          ))}
        </ul>
      )}
      {research.caution && (
        <p className="pv-rpanel__caution">{research.caution}</p>
      )}
      <p className="pv-rpanel__foot">
        Public research, kept separate from our own A/B test results.
      </p>
    </section>
  );
}
