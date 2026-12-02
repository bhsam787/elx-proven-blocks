import { Link } from "react-router";
import { Icon } from "../components/Icon";
import { PreviewFrame } from "../components/PreviewFrame";
import { isEarlyEvidence, pct, type LibraryEntry, type Proof } from "./proof";

export function TierChip({ tier }: { tier: "FREE" | "GROWTH" }) {
  return tier === "FREE" ? (
    <span className="pv-chip pv-chip--free">Free</span>
  ) : (
    <span className="pv-chip pv-chip--growth">Growth</span>
  );
}

export function TrendingChip() {
  return (
    <span className="pv-chip pv-chip--trending">
      <Icon name="fire" /> Trending
    </span>
  );
}

/** Shown when the proof is thin (see isEarlyEvidence): honest, not hidden. */
export function EarlyEvidenceChip({ proof }: { proof: Pick<Proof, "wins" | "brands"> }) {
  if (!isEarlyEvidence(proof)) return null;
  const why =
    proof.brands <= 1
      ? `All ${proof.wins} winning tests come from one brand so far.`
      : `Only ${proof.wins} winning tests so far.`;
  return (
    <span className="pv-chip pv-chip--early" title={`${why} Promising, but the evidence is still early.`}>
      Early evidence · {proof.wins} {proof.wins === 1 ? "test" : "tests"}
    </span>
  );
}

/** A section in the library: live thumbnail, promise and its proof. */
export function SectionCard({
  entry,
  thumb,
  saved,
  onToggleSave,
  index = 0,
  inUse = 0,
  query = "",
}: {
  entry: LibraryEntry;
  thumb: string | null;
  saved?: boolean;
  onToggleSave?: () => void;
  index?: number;
  inUse?: number;
  /** Kept on links (e.g. the chosen sample store). */
  query?: string;
}) {
  const { proof } = entry;
  return (
    <article className="pv-card" style={{ animationDelay: `${Math.min(index, 10) * 45}ms` }}>
      <Link to={`/app/library/${entry.id}${query}`} className="pv-card__thumb" aria-label={`Open ${entry.name}`}>
        <div className="pv-card__badges">
          {entry.trending && <TrendingChip />}
          {inUse > 0 && <span className="pv-chip pv-chip--live">In use</span>}
        </div>
        {thumb && <PreviewFrame html={thumb} width={560} className="pv-frame--thumb" title={entry.name} />}
      </Link>
      {onToggleSave && (
        <button
          type="button"
          className={`pv-card__save${saved ? " is-on" : ""}`}
          aria-pressed={saved}
          aria-label={saved ? "Remove from saved" : "Save for later"}
          onClick={onToggleSave}
        >
          <Icon name="heart" size={16} />
        </button>
      )}
      <div className="pv-card__body">
        <div className="pv-chips">
          <span className="pv-chip">{entry.page}</span>
          <span className="pv-chip">{entry.goal}</span>
          <TierChip tier={entry.tier} />
          <EarlyEvidenceChip proof={proof} />
        </div>
        <h3 className="pv-card__name">{entry.name}</h3>
        <p className="pv-card__tagline">{entry.tagline}</p>
        <div className="pv-card__proof" title="From our winning A/B tests">
          <div>
            <b>{proof.wins}</b>
            <span>A/B tests won</span>
          </div>
          <div>
            <b className="is-green">{pct(proof.medianLift)}</b>
            <span>typical revenue lift</span>
          </div>
          <div>
            <b>{proof.brands}</b>
            <span>brands</span>
          </div>
        </div>
        <div className="pv-card__foot">
          <Link to={`/app/library/${entry.id}${query}`} className="pv-link">
            See the proof <Icon name="arrow" size={15} />
          </Link>
        </div>
      </div>
    </article>
  );
}

/** One bar per measured winning test, sorted from lowest to highest lift. */
export function LiftBars({ series }: { series: number[] }) {
  if (!series.length) return null;
  const max = Math.max(...series.map((value) => Math.abs(value)), 0.01);
  return (
    <div className="pv-lifts">
      <div className="pv-lifts__chart" role="img" aria-label={`Revenue lift of ${series.length} measured tests`}>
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

/** The dark proof panel: typical lift, how often it won, where. */
export function ProofPanel({ proof }: { proof: Proof }) {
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
            {new Date(proof.latest).toLocaleDateString("en-US", { month: "short", year: "numeric" })}
          </span>
        )}
        {Object.keys(proof.pages).length > 0 && (
          <span>
            <Icon name="layers" size={13} /> Won most on: {Object.keys(proof.pages)[0].toLowerCase()}
          </span>
        )}
      </div>
      <p className="pv-proof__foot">
        Median of the {proof.measured} winning tests with revenue data
        {proof.medianDays ? `, each run for about ${Math.round(proof.medianDays / 7)} weeks` : ""}.
        These are tests where this pattern won; results on your store will vary.
      </p>
    </section>
  );
}
