import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Link, useNavigation, useSubmit } from "react-router";
import { WHAT } from "./what";
import { defaultSettings } from "../widgets/registry";
import { ThumbFrame } from "../components/ThumbFrame";
import { FullPreview } from "../components/FullPreview";
import { Icon } from "../components/Icon";
import { isEarlyEvidence, pct, type LibraryEntry, type Proof } from "./proof";
import { LEVEL_LABEL, LEVEL_NOTE, type EvidenceLevel, type PopularEntry, type Research } from "./research";

const LEVEL_ICON: Record<EvidenceLevel, string> = { research: "flask", insight: "sparkle", popular: "fire" };

/** The honest evidence label of a popular section. */
export function LevelChip({ level }: { level: EvidenceLevel }) {
  return (
    <span className={`pv-chip pv-lvl pv-lvl--${level}`} title={LEVEL_NOTE[level]}>
      <Icon name={LEVEL_ICON[level]} size={13} /> {LEVEL_LABEL[level]}
    </span>
  );
}

const isCount = (stat: string) => /^\d[\d,.]*\+?$/.test(stat);

/** What a popular card leads with: its strongest finding, else the install count, else the hook as a quote. */
function leadFact(research: Research): { stat: string | null; text: string; source: string | null; usesPopularity: boolean } {
  const top = research.findings.find((finding) => finding.stat && finding.kind !== "Regulation");
  if (research.level !== "popular" && top)
    return { stat: top.stat!, text: top.text, source: `${top.source}, ${top.year}`, usesPopularity: false };
  if (isCount(research.popularity.stat))
    return { stat: research.popularity.stat, text: research.popularity.label, source: null, usesPopularity: true };
  const first = research.findings[0];
  return {
    stat: null,
    text: first ? `${first.text} (${first.source})` : `${research.popularity.stat} ${research.popularity.label}`,
    source: null,
    usesPopularity: !first,
  };
}

/** The evidence block of a popular section's card (in place of the A/B proof). Same shape for every level so rows line up. */
function ResearchBlock({ research }: { research: Research }) {
  const fact = leadFact(research);
  const pop = research.popularity;
  let foot: ReactNode;
  if (research.level === "popular") foot = <>Not A/B tested by us yet · track it in Analytics</>;
  else if (!fact.usesPopularity)
    foot = (
      <>
        <Icon name="fire" size={12} /> <b>{pop.stat}</b> {isCount(pop.stat) ? "adds on the top section store" : pop.label}
      </>
    );
  else foot = <>Sources linked on the section page</>;
  return (
    <div className={`pv-card__proof pv-rproof pv-rproof--${research.level}`} title={LEVEL_NOTE[research.level]}>
      <span className="pv-card__proofEyebrow">
        <Icon name={LEVEL_ICON[research.level]} size={13} /> {LEVEL_LABEL[research.level]}
      </span>
      <span className="pv-rproof__head">
        {fact.stat ? (
          <b className="pv-rproof__stat">{fact.stat}</b>
        ) : (
          <b className="pv-rproof__quote">{research.hook}</b>
        )}
        {fact.source && <span className="pv-rproof__src">{fact.source}</span>}
      </span>
      <span className="pv-rproof__text">{fact.text}</span>
      <span className="pv-rproof__foot">{foot}</span>
    </div>
  );
}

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
export function EarlyEvidenceChip({ proof, short }: { proof: Pick<Proof, "wins" | "brands">; short?: boolean }) {
  if (!isEarlyEvidence(proof)) return null;
  const why =
    proof.brands <= 1
      ? `All ${proof.wins} winning tests come from one brand so far.`
      : `Only ${proof.wins} winning tests so far.`;
  return (
    <span className="pv-chip pv-chip--early" title={`${why} Promising, but the evidence is still early.`}>
      Early evidence{!short && ` · ${proof.wins} ${proof.wins === 1 ? "test" : "tests"}`}
    </span>
  );
}

/** A section in the library: live thumbnail, promise and its proof. */
/** A small rising area chart beside the lift: growth at a glance. */
function ProofGraph() {
  const id = `pv-pg${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const line = "M0 54 C 10 52, 16 46, 26 47 S 40 40, 50 38 S 64 34, 72 27 S 86 22, 94 13 S 100 5, 100 4";
  return (
    <span className="pv-card__proofGraph" aria-hidden="true">
      <svg viewBox="0 0 100 60" preserveAspectRatio="none">
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#22c55e" stopOpacity="0.3" />
            <stop offset="100%" stopColor="#22c55e" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={`${line} L100 60 L0 60 Z`} fill={`url(#${id})`} />
        <path d={line} fill="none" stroke="#16a34a" strokeOpacity="0.7" strokeWidth="2" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      </svg>
      <i />
    </span>
  );
}

export function SectionCard({
  entry,
  thumb,
  saved,
  onToggleSave,
  index = 0,
  inUse = 0,
  query = "",
  device = "section",
}: {
  entry: LibraryEntry | PopularEntry;
  thumb: string | null;
  saved?: boolean;
  onToggleSave?: () => void;
  index?: number;
  inUse?: number;
  /** Kept on links (e.g. the chosen sample store). */
  query?: string;
  /**
   * section: the section alone (home). desktop: the whole demo page in a browser
   * window; mobile: in a phone. Both scroll to the highlighted section.
   */
  device?: "section" | "desktop" | "mobile";
}) {
  const research = "research" in entry ? entry.research : null;
  const proof = "proof" in entry ? entry.proof : null;
  const base = research ? "/app/popular" : "/app/library";
  const href = `${base}/${entry.id}${query}`;
  const [expanded, setExpanded] = useState(false);
  const [pageHtml, setPageHtml] = useState<string | null>(null);
  const mobile = device === "mobile";
  const page = device !== "section";
  const submit = useSubmit();
  const navigation = useNavigation();
  const creating = navigation.state !== "idle" && navigation.formAction === `${base}/${entry.id}`;
  const what = WHAT[entry.id] ?? entry.tagline;
  // Like Chopi: the stage is softly tinted with the section's own accent color.
  const accent = defaultSettings(entry.id).accent_color;
  const tint = typeof accent === "string" && accent.startsWith("#") ? accent : "#8a8a8a";
  return (
    <article className="pv-card" style={{ animationDelay: `${Math.min(index, 10) * 45}ms` }}>
      <div
        className={`pv-card__stage${page ? ` is-page is-${device}` : ""}`}
        style={{ "--pv-stage-tint": tint } as React.CSSProperties}
      >
        {page ? (
          <PageThumb key={device} kind={mobile ? "phone" : "desktop"} id={entry.id} title={entry.name} onHtml={setPageHtml} />
        ) : (
          thumb && <ThumbFrame html={thumb} title={`${entry.name} preview`} width={390} height={STAGE_HEIGHT} />
        )}
        <div className="pv-card__ribbons">
          {research && <LevelChip level={research.level} />}
          {"trending" in entry && entry.trending && (
            <span className="pv-chip pv-chip--trending">
              <span aria-hidden="true">🔥</span> Trending
            </span>
          )}
          {inUse > 0 && <span className="pv-chip pv-chip--live">In use</span>}
        </div>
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
      </div>
      <div className="pv-card__info">
        <Link to={href} className="pv-card__name">
          {entry.name}
        </Link>
        <span className="pv-card__tagline">{what}</span>
        {research && <ResearchBlock research={research} />}
        {proof && (
        <div className="pv-card__proof" title="From our winning A/B tests">
          <span className="pv-card__proofEyebrow">
            <em aria-hidden="true">🏆</em> Proven in A/B tests
          </span>
          <span className="pv-card__liftMain">
            <b>{proof.medianLift !== null ? <CountUp value={proof.medianLift} /> : proof.wins}</b>
            <span>{proof.medianLift !== null ? "typical revenue lift" : proof.wins === 1 ? "A/B test won" : "A/B tests won"}</span>
          </span>
          <ProofGraph />
          <span className="pv-card__proofStats">
            <span>
              <b>{proof.wins}</b> {proof.wins === 1 ? "test won" : "tests won"}
            </span>
            <span>
              <b>{proof.brands}</b> {proof.brands === 1 ? "brand" : "brands"}
            </span>
          </span>
        </div>
        )}
        <span className="pv-card__chips">
          <span className="pv-card__chip">{entry.goal}</span>
          <span className="pv-card__chip">{entry.page}</span>
          <TierChip tier={entry.tier} />
          {proof && <EarlyEvidenceChip proof={proof} short />}
        </span>
        <div className="pv-card__actions">
          <s-button
            variant="primary"
            inlineSize="fill"
            loading={creating || undefined}
            disabled={(navigation.state !== "idle" && navigation.formMethod === "POST") || undefined}
            onClick={() => submit(null, { method: "post", action: `${base}/${entry.id}` })}
          >
            Use section
          </s-button>
          <s-button icon="maximize" accessibilityLabel={`Preview ${entry.name} larger`} onClick={() => setExpanded(true)}>
            Preview
          </s-button>
        </div>
      </div>
      {expanded && (thumb || pageHtml) && (
        <FullPreview
          html={(page && pageHtml) || thumb || ""}
          initialDevice={mobile ? "phone" : "desktop"}
          title={entry.name}
          aside={<span className="pv-fullpreview__what">{what}</span>}
          footer={
            <>
              <span className="pv-fullpreview__proof">
                {proof ? (
                  <>
                    <b>{pct(proof.medianLift)}</b> typical revenue lift · {proof.wins} winning tests · {proof.brands} brands
                  </>
                ) : research ? (
                  <>
                    <b>{LEVEL_LABEL[research.level]}</b> · {research.popularity.stat} {research.popularity.label}
                  </>
                ) : null}
              </span>
              <s-button variant="primary" href={href}>
                {proof ? "See the proof" : "See why it works"}
              </s-button>
            </>
          }
          onClose={() => setExpanded(false)}
        />
      )}
    </article>
  );
}

/** Section-only thumbnails (home): one stage height so a row lines up; the white box hugs the section, up to it. */
const STAGE_HEIGHT = 250;

/**
 * The whole demo page in a phone or a browser window, scrolled to the
 * highlighted section. Loads when it comes into view.
 */
/**
 * Card page previews, kept for the whole session: switching Desktop/Mobile
 * remounts the cards, and a fetcher's data didn't survive that (cards stayed
 * on the skeleton). One request per section, shared by both views.
 */
const THUMB_HTML = new Map<string, string>();
const THUMB_LOADING = new Map<string, Promise<string | null>>();
function loadThumb(id: string): Promise<string | null> {
  const cached = THUMB_HTML.get(id);
  if (cached) return Promise.resolve(cached);
  let pending = THUMB_LOADING.get(id);
  if (!pending) {
    pending = fetch(`/app/api/thumb?type=${encodeURIComponent(id)}`)
      .then((response) => (response.ok ? response.json() : { html: null }))
      .then(({ html }: { html: string | null }) => {
        if (html) THUMB_HTML.set(id, html);
        return html;
      })
      .catch(() => null)
      .finally(() => THUMB_LOADING.delete(id));
    THUMB_LOADING.set(id, pending);
  }
  return pending;
}

function PageThumb({
  kind,
  id,
  title,
  onHtml,
}: {
  kind: "phone" | "desktop";
  id: string;
  title: string;
  onHtml: (html: string) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [html, setHtml] = useState<string | null>(() => THUMB_HTML.get(id) ?? null);
  const phone = kind === "phone";
  // The device grows with the card. Phone: iPhone-shaped, minus padding and bezel.
  // Desktop: the stage width minus its padding, a laptop-like 16:11 screen.
  const [screen, setScreen] = useState(phone ? PHONE_SCREEN : DESKTOP_SCREEN);
  useEffect(() => {
    const stage = ref.current?.parentElement;
    if (!stage) return;
    const fit = () => {
      if (phone) {
        const width = Math.round(Math.min(270, Math.max(160, stage.clientWidth - 40 - 14)));
        setScreen({ width, height: Math.round(width * 2.17) });
      } else {
        const width = Math.round(Math.max(200, stage.clientWidth - 28 - 2));
        setScreen({ width, height: Math.round(width * 0.69) });
      }
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(stage);
    return () => observer.disconnect();
  }, [phone]);
  useEffect(() => {
    const element = ref.current;
    if (!element || html) return;
    let alive = true;
    const observer = new IntersectionObserver(
      ([entry]) => {
        // rootMargin is ignored in the admin's cross-origin iframe, so also load cards just below the fold.
        if (!entry.isIntersecting && entry.boundingClientRect.top > window.innerHeight + 600) return;
        observer.disconnect();
        loadThumb(id).then((loaded) => alive && loaded && setHtml(loaded));
      },
      { rootMargin: "300px" },
    );
    observer.observe(element);
    return () => {
      alive = false;
      observer.disconnect();
    };
  }, [id, html]);
  useEffect(() => {
    if (html) onHtml(html);
  }, [html, onHtml]);
  const frame = html ? (
    <ThumbFrame
      html={html}
      title={`${title} on a ${phone ? "phone" : "desktop"}`}
      width={phone ? 390 : DESKTOP_PAGE_WIDTH}
      height={screen.height}
      hug={false}
      lazy={false}
      focus
    />
  ) : (
    <div className="pv-cardphone__loading" aria-label="Loading preview" />
  );
  if (phone) {
    return (
      <div ref={ref} className="pv-cardphone">
        <div className="pv-cardphone__screen" style={{ width: screen.width, height: screen.height }}>
          {frame}
        </div>
      </div>
    );
  }
  return (
    <div ref={ref} className="pv-carddesk">
      <div className="pv-carddesk__bar" aria-hidden="true">
        <i />
        <i />
        <i />
        <span>northwind.store</span>
      </div>
      <div className="pv-carddesk__screen" style={{ width: screen.width, height: screen.height }}>
        {frame}
      </div>
    </div>
  );
}

/** The phone's screen before the card is measured (CSS px); the page inside is laid out at 390px and scaled to fit. */
const PHONE_SCREEN = { width: 220, height: 477 };
/** Desktop: the page is laid out at a small-laptop width (desktop layouts, still readable when scaled). */
const DESKTOP_PAGE_WIDTH = 1024;
const DESKTOP_SCREEN = { width: 340, height: 235 };

/** The lift as a percentage that counts up once, when the card scrolls into view. */
function CountUp({ value }: { value: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [shown, setShown] = useState(value);
  useEffect(() => {
    const element = ref.current;
    if (!element || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      const start = performance.now();
      const tick = (now: number) => {
        const t = Math.min(1, (now - start) / 700);
        setShown(value * (1 - Math.pow(1 - t, 3)));
        if (t < 1) frame = requestAnimationFrame(tick);
      };
      setShown(0);
      frame = requestAnimationFrame(tick);
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [value]);
  return <span ref={ref}>{pct(shown)}</span>;
}


/** One bar per measured winning test, sorted from lowest to highest lift. */
function LiftBars({ series }: { series: number[] }) {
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
