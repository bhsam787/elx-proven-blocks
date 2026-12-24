import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { WHAT } from "./what";
import { splitMatches } from "./search";
import { goalLabel } from "./catalog";
import { pagesBadge } from "./pages";
import { defaultSettings } from "../widgets/registry";
import { ThumbFrame } from "../components/ThumbFrame";
import { FullPreview } from "../components/FullPreview";
import { isEarlyEvidence, pct, type LibraryEntry, type Proof } from "./proof";
import { LEVEL_LABEL, levelNote, storeWinsText, type EvidenceLevel, type PopularEntry, type Research } from "./research";

const LEVEL_ICON = { research: "book-open", insight: "lightbulb", popular: "chart-popular" } as const;
const LEVEL_TONE = { research: "info", insight: "neutral", popular: "caution" } as const;

/** The honest evidence label of a popular section. */
export function LevelChip({ level, won }: { level: EvidenceLevel; won?: boolean }) {
  return (
    <span className="pv-badgewrap" title={levelNote(level, won)}>
      <s-badge tone={LEVEL_TONE[level]} icon={LEVEL_ICON[level]}>
        {LEVEL_LABEL[level]}
      </s-badge>
    </span>
  );
}

const isCount = (stat: string) => /^\d[\d,.]*\+?$/.test(stat);

/** What a popular card leads with: its strongest finding, else the install count, else the hook as a quote. */
function leadFact(research: Research): { stat: string | null; text: string; source: string | null; usesPopularity: boolean } {
  const top =
    research.findings.find((finding) => finding.stat && finding.kind !== "Regulation") ??
    research.findings.find((finding) => finding.kind !== "Regulation");
  // Research and insight cards lead with a finding and its source, never with the install count
  // (that's popularity, not evidence; it goes in the footer).
  if (research.level !== "popular" && top)
    return { stat: top.stat ?? null, text: top.text, source: `${top.source}, ${top.year}`, usesPopularity: false };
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
function ResearchBlock({ research, storeWins = 0 }: { research: Research; storeWins?: number }) {
  const fact = leadFact(research);
  const pop = research.popularity;
  let foot: string;
  if (storeWins) foot = `It ${storeWinsText(storeWins)}`;
  else if (research.level === "popular") foot = "Not A/B tested by us yet · track it in Analytics";
  else if (!fact.usesPopularity) foot = isCount(pop.stat) ? `Popularity: ${pop.stat} installs on the top section store` : `Popularity: ${pop.label}`;
  else foot = "Sources linked on the section page";
  return (
    // Same tile shell as the A/B proof (CardProof, user: apply to Popular too); no bars, popular sections have no test data.
    <div className={`pv-kpi pv-kpi--${research.level}`} title={levelNote(research.level, storeWins > 0)}>
      <div className="pv-kpi__top">
        <span className="pv-kpi__eyebrow">
          <s-icon type={LEVEL_ICON[research.level]} size="small" />
          {LEVEL_LABEL[research.level]}
        </span>
        {fact.stat && fact.source && (
          <span className="pv-kpi__meta" title={fact.source}>
            {fact.source}
          </span>
        )}
      </div>
      <div className="pv-kpi__research">
        {fact.stat ? (
          <b className="pv-kpi__num">{fact.stat}</b>
        ) : (
          <b className="pv-kpi__quote">{fact.source ?? `“${research.hook}”`}</b>
        )}
        <span className="pv-kpi__text">{fact.text}</span>
      </div>
      <span className="pv-kpi__foot">{foot}</span>
    </div>
  );
}

export function TierChip({ tier }: { tier: "FREE" | "GROWTH" }) {
  return tier === "FREE" ? <s-badge tone="success">Free</s-badge> : <s-badge tone="info">Growth</s-badge>;
}

export function TrendingChip() {
  return (
    <s-badge tone="caution" icon="chart-histogram-growth">
      Trending
    </s-badge>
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
    <span className="pv-badgewrap" title={`${why} Promising, but the evidence is still early.`}>
      <s-badge tone="warning">{`Early evidence${short ? "" : ` · ${proof.wins} ${proof.wins === 1 ? "test" : "tests"}`}`}</s-badge>
    </span>
  );
}

/** A section in the library: live thumbnail, promise and its proof. */
/** Text with the searched words wrapped in <mark>. */
export function Highlight({ text, terms }: { text: string; terms?: string[] }) {
  if (!terms?.length) return <>{text}</>;
  return (
    <>
      {splitMatches(text, terms).map((part, index) =>
        part.hit ? (
          <mark key={index} className="pv-hl">
            {part.text}
          </mark>
        ) : (
          part.text
        ),
      )}
    </>
  );
}

export function SectionCard({
  entry,
  thumb,
  saved,
  onToggleSave,
  inUse = 0,
  query = "",
  device = "section",
  terms,
  matchExcerpt = null,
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
  /** searched words to highlight on the card */
  terms?: string[];
  /** when a searched word only matches text the card doesn't show: an excerpt of that text */
  matchExcerpt?: { label: string; text: string } | null;
}) {
  const research = "research" in entry ? entry.research : null;
  const storeWins = "storeWins" in entry ? (entry.storeWins ?? 0) : 0;
  const proof = "proof" in entry ? entry.proof : null;
  const base = research ? "/app/popular" : "/app/library";
  const href = `${base}/${entry.id}${query}`;
  const [expanded, setExpanded] = useState(false);
  const [pageHtml, setPageHtml] = useState<string | null>(null);
  const mobile = device === "mobile";
  const page = device !== "section";
  const what = WHAT[entry.id] ?? entry.tagline;
  // Like Chopi: the stage is softly tinted with the section's own accent color.
  const accent = defaultSettings(entry.id).accent_color;
  const tint = typeof accent === "string" && accent.startsWith("#") ? accent : "#8a8a8a";
  return (
    <article className="pv-card">
      <div
        className={`pv-card__stage${page ? ` is-page is-${device}` : ""}`}
        style={{ "--pv-stage-tint": tint } as React.CSSProperties}
      >
        {/* The preview is an iframe (it swallows clicks), so a link layer over it opens the section page (user, 2026-12-19). */}
        <Link to={href} className="pv-card__stagelink" aria-label={`Open ${entry.name}`} />
        {page ? (
          <PageThumb key={device} kind={mobile ? "phone" : "desktop"} id={entry.id} title={entry.name} onHtml={setPageHtml} />
        ) : (
          thumb && <ThumbFrame html={thumb} title={`${entry.name} preview`} width={390} height={STAGE_HEIGHT} />
        )}
        <div className="pv-card__ribbons">
          {research && <LevelChip level={research.level} won={storeWins > 0} />}
          {"trending" in entry && entry.trending && <TrendingChip />}
          {inUse > 0 && <s-badge tone="success">In use</s-badge>}
        </div>
        {onToggleSave && (
          // A native button (not s-button) so the heart repaints the moment it's clicked (BUG-005).
          <button
            type="button"
            className={`pv-card__save${saved ? " is-saved" : ""}`}
            aria-pressed={Boolean(saved)}
            data-repress // an on/off toggle, not a choice: clicking it again un-saves
            aria-label={saved ? "Remove from saved" : "Save for later"}
            title={saved ? "Saved" : "Save for later"}
            onClick={onToggleSave}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />
            </svg>
          </button>
        )}
      </div>
      <div className="pv-card__info">
        <s-stack gap="small-300">
          {/* Own link + heading: s-link drew the s-heading at link weight, so titles looked washed out (user). */}
          <h3 className="pv-card__title">
            <Link to={href}>
              <Highlight text={entry.name} terms={terms} />
            </Link>
          </h3>
          <span className="pv-card__tagline">
            <s-paragraph color="subdued">
              <Highlight text={what} terms={terms} />
            </s-paragraph>
          </span>
          {matchExcerpt && (
            <p className="pv-card__match">
              <span className="pv-card__matchlabel">Matches in {matchExcerpt.label.toLowerCase()}:</span>{" "}
              <Highlight text={matchExcerpt.text} terms={terms} />
            </p>
          )}
        </s-stack>
        {research && <ResearchBlock research={research} storeWins={storeWins} />}
        {proof && (
          <CardProof proof={proof} />
        )}
        <s-stack direction="inline" gap="small-300">
          <s-badge>{goalLabel(entry.goal)}</s-badge>
          <s-badge>{pagesBadge(entry)}</s-badge>
          <TierChip tier={entry.tier} />
          {proof && <EarlyEvidenceChip proof={proof} short />}
        </s-stack>
        <div className="pv-card__actions">
          <s-button variant="primary" inlineSize="fill" href={href}>
            View details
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
  // Desktop: the stage width minus its padding, a laptop-like 16:9.3 screen (was 16:11; user: cards too tall).
  const [screen, setScreen] = useState(phone ? PHONE_SCREEN : DESKTOP_SCREEN);
  useEffect(() => {
    const stage = ref.current?.parentElement;
    if (!stage) return;
    const fit = () => {
      if (phone) {
        const width = Math.round(Math.min(250, Math.max(160, stage.clientWidth - 40 - 14)));
        setScreen({ width, height: Math.round(width * 2.17) });
      } else {
        const width = Math.round(Math.max(200, stage.clientWidth - 28 - 2));
        setScreen({ width, height: Math.round(width * 0.58) });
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
const DESKTOP_SCREEN = { width: 340, height: 197 };

/** The card's proof tile (design canvas option 1): eyebrow + wins/brands, big typical lift, one bar per winning test with revenue data.
 * Bar heights use a square-root scale so one outlier doesn't flatten the rest. */
function CardProof({ proof }: { proof: Proof }) {
  // Only the tests that raised revenue are drawn (user: no bars hanging below a zero line); the lift number still uses every test.
  const series = proof.liftSeries.filter((value) => value > 0);
  const max = Math.max(...series, 0.01);
  // Square-root scale so one outlier doesn't flatten the rest; whole pixels so bars stay crisp.
  const barHeight = (value: number) => Math.max(3, Math.round(Math.sqrt(value / max) * 40));
  // At least 12 slots: short grey stubs in front fill a sparse chart (user). They are all the same height, so they read as filler, not tests.
  const pad = Math.max(0, 12 - series.length);
  const slots = series.length + pad;
  const size = slots > 20 ? "xs" : slots > 12 ? "s" : "m";
  return (
    <div className="pv-kpi" title={proof.storeWins ? "From winning A/B tests: ours and those of stores using this app" : "From our winning A/B tests"}>
      <div className="pv-kpi__top">
        <span className="pv-kpi__eyebrow">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4zM17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3" />
          </svg>
          Proven in A/B tests
        </span>
        <span className="pv-kpi__meta">
          {proof.wins} {proof.wins === 1 ? "win" : "wins"} · {proof.brands} {proof.brands === 1 ? "brand" : "brands"}
        </span>
      </div>
      <div className="pv-kpi__main">
        <div className="pv-kpi__figure">
          <b className="pv-kpi__num">
            {proof.medianLift !== null ? <CountUp value={proof.medianLift} /> : proof.wins}
          </b>
          <span className="pv-kpi__label">
            {proof.medianLift !== null ? "typical revenue lift" : proof.wins === 1 ? "A/B test won" : "A/B tests won"}
          </span>
        </div>
        {series.length > 0 && (
          <div
            className={`pv-kpi__bars is-${size}`}
            role="img"
            aria-label={`Revenue lift of the ${series.length} ${series.length === 1 ? "test" : "tests"} that raised revenue, from ${pct(series[0])} to ${pct(series[series.length - 1])}`}
          >
            {Array.from({ length: pad }, (_, index) => (
              <span key={`pad-${index}`} className="pv-kpi__bar is-pad" aria-hidden="true" />
            ))}
            {series.map((value, index) => (
              <span key={index} className="pv-kpi__bar" style={{ height: barHeight(value) }} title={pct(value)} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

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
    <s-stack gap="small-300">
      <div className="pv-liftbars" role="img" aria-label={`Revenue lift of ${series.length} measured tests`}>
        {series.map((value, index) => (
          <span
            key={index}
            className={`pv-liftbars__bar${value < 0 ? " is-neg" : ""}`}
            style={{ height: `${Math.max(4, (Math.abs(value) / max) * 100)}%` }}
            title={pct(value)}
          />
        ))}
      </div>
      <s-grid gridTemplateColumns="auto 1fr auto" gap="small-200">
        <s-text color="subdued">{pct(series[0])}</s-text>
        <s-text color="subdued">
          <span className="pv-liftbars__note">each bar is one winning test</span>
        </s-text>
        <s-text color="subdued">{pct(series[series.length - 1])}</s-text>
      </s-grid>
    </s-stack>
  );
}

/** The proof card: typical lift, how often it won, where. */
export function ProofPanel({ proof, slot }: { proof: Proof; slot?: "aside" }) {
  const facts = [
    { value: String(proof.wins), label: "Winning tests" },
    { value: String(proof.brands), label: "Brands" },
    { value: pct(proof.bestLift), label: "Best result" },
  ];
  return (
    <s-section slot={slot} heading="Proven in real A/B tests">
      <s-stack gap="base">
        <s-stack gap="none">
          <span className="pv-proofnum">{pct(proof.medianLift)}</span>
          <s-text color="subdued">typical lift in revenue per visitor</s-text>
        </s-stack>
        <s-box padding="small-200 base" background="subdued" borderRadius="base">
          <s-stack gap="small-200">
            {facts.map((fact, index) => (
              <s-stack key={fact.label} gap="small-200">
                {index > 0 && <s-divider />}
                <s-grid gridTemplateColumns="1fr auto" gap="base">
                  <s-text color="subdued">{fact.label}</s-text>
                  <s-text type="strong">{fact.value}</s-text>
                </s-grid>
              </s-stack>
            ))}
          </s-stack>
        </s-box>
        <LiftBars series={proof.liftSeries} />
        {(proof.latest || Object.keys(proof.pages).length > 0) && (
          <s-stack gap="small-300">
            {proof.latest && (
              <s-stack direction="inline" gap="small-300" alignItems="center">
                <s-icon type="clock" size="small" color="subdued" />
                <s-text color="subdued">
                  Latest win: {new Date(proof.latest).toLocaleDateString("en-US", { month: "short", year: "numeric" })}
                </s-text>
              </s-stack>
            )}
            {Object.keys(proof.pages).length > 0 && (
              <s-stack direction="inline" gap="small-300" alignItems="center">
                <s-icon type="page" size="small" color="subdued" />
                <s-text color="subdued">Won most on: {Object.keys(proof.pages)[0].toLowerCase()}</s-text>
              </s-stack>
            )}
          </s-stack>
        )}
        <s-divider />
        <s-text color="subdued">
          Median of the {proof.measured} winning tests with revenue data
          {proof.medianDays ? `, each run for about ${Math.round(proof.medianDays / 7)} weeks` : ""}. These are tests
          where this pattern won; results on your store will vary.
        </s-text>
      </s-stack>
    </s-section>
  );
}
