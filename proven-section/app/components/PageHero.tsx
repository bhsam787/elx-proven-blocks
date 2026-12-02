import type { ReactNode } from "react";
import { ElxBot, ElxBotStage, type ElxBotLine, type ElxBotPose } from "./ElxBot";

/**
 * The top of an inner page: eyebrow, title, lead, and ELX on its stage
 * saying something about the page (like Chopi in the Chopi app).
 * `lines` rotate; a single string/node is said once while ELX moves.
 */
export function PageHero({
  id,
  eyebrow,
  title,
  lead,
  say,
  lines,
  pose,
  children,
}: {
  id: string;
  eyebrow: ReactNode;
  title: ReactNode;
  lead?: ReactNode;
  say?: ReactNode;
  lines?: ElxBotLine[];
  pose?: ElxBotPose;
  /** Extra content under the lead: actions, chips, stats. */
  children?: ReactNode;
}) {
  return (
    <section className="pv-phero" aria-labelledby={id}>
      <div className="pv-phero__copy">
        <span className="pv-phero__eyebrow">{eyebrow}</span>
        <h2 id={id} className="pv-phero__title">
          {title}
        </h2>
        {lead && <p className="pv-phero__lead">{lead}</p>}
        {children && <div className="pv-phero__extra">{children}</div>}
      </div>
      <div className="pv-phero__stage">
        <ElxBotStage lines={lines} pose={pose}>
          {say}
        </ElxBotStage>
      </div>
    </section>
  );
}

/** ELX, small, with a speech bubble: tips, empty states, success notes. */
export function ElxBotTip({
  children,
  pose = "wave",
  size = 64,
  tone = "peach",
}: {
  children: ReactNode;
  pose?: ElxBotPose;
  size?: number;
  tone?: "peach" | "white";
}) {
  return (
    <div className={`pv-bottip pv-bottip--${tone}`}>
      <ElxBot pose={pose} size={size} className="pv-bottip__bot" />
      <div className="pv-bottip__say">{children}</div>
    </div>
  );
}
