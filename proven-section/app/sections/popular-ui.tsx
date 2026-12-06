import { Icon } from "../components/Icon";
import { LevelChip } from "./ui";
import { LEVEL_NOTE, type Research } from "./research";

/** Side panel on the section page: the evidence, each finding with its source. */
export function ResearchPanel({ research }: { research: Research }) {
  return (
    <section className={`pv-panel pv-rpanel pv-rpanel--${research.level}`}>
      <div className="pv-rpanel__head">
        <LevelChip level={research.level} />
        <p className="pv-rpanel__note">{LEVEL_NOTE[research.level]}</p>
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
              {finding.stat && <b className="pv-finding__stat">{finding.stat}</b>}
              <span className="pv-finding__text">{finding.text}</span>
              <a className="pv-finding__src" href={finding.url} target="_blank" rel="noreferrer">
                {finding.source}, {finding.year} · {finding.kind}
                <Icon name="external" size={11} />
              </a>
            </li>
          ))}
        </ul>
      )}
      {research.caution && <p className="pv-rpanel__caution">{research.caution}</p>}
      <p className="pv-rpanel__foot">Public research, kept separate from our own A/B test results.</p>
    </section>
  );
}
