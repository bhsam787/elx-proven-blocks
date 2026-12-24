import { lazy, Suspense, useEffect, useRef, useState, type RefObject } from "react";
import { Link } from "react-router";
import { WHAT } from "./what";
import { splitMatches } from "./search";
import { goalLabel } from "./catalog";
import { pagesBadge } from "./pages";
import type { LibraryCard, PopularCard } from "./cards.server";
import { CountUp } from "../components/HeroMotion";
import { ThumbFrame } from "../components/ThumbFrame";
import { isEarlyEvidence, pct } from "./proof";
import { LEVEL_LABEL, levelNote, storeWinsText, type EvidenceLevel } from "./research";

/** Loaded on the first click on "Preview". A file from before a deploy is gone: get the new page then, like the router does. */
const FullPreview = lazy(() =>
  import("../components/FullPreview").then(
    (module) => ({ default: module.FullPreview }),
    () => {
      window.location.reload();
      return new Promise<never>(() => {});
    },
  ),
);

type CardResearch = PopularCard["research"];
type CardProofData = LibraryCard["proof"];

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
function leadFact(research: CardResearch): { stat: string | null; text: string; source: string | null; usesPopularity: boolean } {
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
function ResearchBlock({ research, storeWins = 0 }: { research: CardResearch; storeWins?: number }) {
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

function TrendingChip() {
  return (
    <s-badge tone="caution" icon="chart-histogram-growth">
      Trending
    </s-badge>
  );
}

/** Shown when the proof is thin (see isEarlyEvidence): honest, not hidden. */
function EarlyEvidenceChip({ proof }: { proof: Pick<CardProofData, "wins" | "brands"> }) {
  if (!isEarlyEvidence(proof)) return null;
  const why =
    proof.brands <= 1
      ? `All ${proof.wins} winning tests come from one brand so far.`
      : `Only ${proof.wins} winning tests so far.`;
  return (
    <span className="pv-badgewrap" title={`${why} Promising, but the evidence is still early.`}>
      <s-badge tone="warning">Early evidence</s-badge>
    </span>
  );
}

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

/** A section in the library: live thumbnail, promise and its proof. */
export function SectionCard({
  entry,
  saved,
  onToggleSave,
  inUse = 0,
  device = "section",
  terms,
  matchExcerpt = null,
}: {
  entry: LibraryCard | PopularCard;
  saved?: boolean;
  onToggleSave?: () => void;
  inUse?: number;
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
  const href = `${base}/${entry.id}`;
  const [expanded, setExpanded] = useState(false);
  const [pageHtml, setPageHtml] = useState<string | null>(null);
  const mobile = device === "mobile";
  const page = device !== "section";
  const what = WHAT[entry.id] ?? entry.tagline;
  // Like Chopi: the stage is softly tinted with the section's own accent color.
  const { accent } = entry;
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
          <AloneThumb id={entry.id} title={entry.name} onHtml={setPageHtml} />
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
        {proof && <CardProof proof={proof} />}
        <s-stack direction="inline" gap="small-300">
          <s-badge>{goalLabel(entry.goal)}</s-badge>
          <s-badge>{pagesBadge(entry)}</s-badge>
          {proof && <EarlyEvidenceChip proof={proof} />}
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
      {expanded && pageHtml && (
        <Suspense fallback={null}>
          <FullPreview
            html={pageHtml}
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
        </Suspense>
      )}
    </article>
  );
}

/** Section-only thumbnails (home): one stage height so a row lines up; the white box hugs the section, up to it. */
const STAGE_HEIGHT = 150;

/**
 * Card previews, kept for the whole session: switching Desktop/Mobile
 * remounts the cards, and a fetcher's data didn't survive that (cards stayed
 * on the skeleton). One request per section, shared by both views. Keyed by the request's query.
 */
const THUMB_HTML = new Map<string, string>();
const THUMB_LOADING = new Map<string, Promise<string | null>>();
function loadThumb(query: string): Promise<string | null> {
  let pending = THUMB_LOADING.get(query);
  if (!pending) {
    pending = fetch(`/app/api/thumb?${query}`)
      .then((response) => (response.ok ? response.json() : { html: null }))
      .then(({ html }: { html: string | null }) => {
        if (html) THUMB_HTML.set(query, html);
        return html;
      })
      .catch(() => null)
      .finally(() => THUMB_LOADING.delete(query));
    THUMB_LOADING.set(query, pending);
  }
  return pending;
}

/** A card's preview, loaded when `ref` comes near the screen: the section on its demo page, or alone. */
function useThumb(ref: RefObject<HTMLElement>, id: string, alone: boolean, onHtml: (html: string) => void) {
  const query = `type=${encodeURIComponent(id)}${alone ? "&alone=1" : ""}`;
  const [html, setHtml] = useState<string | null>(() => THUMB_HTML.get(query) ?? null);
  useEffect(() => {
    const element = ref.current;
    if (!element || html) return;
    let alive = true;
    const observer = new IntersectionObserver(
      ([entry]) => {
        // rootMargin is ignored in the admin's cross-origin iframe, so also load cards just below the fold.
        if (!entry.isIntersecting && entry.boundingClientRect.top > window.innerHeight + 600) return;
        observer.disconnect();
        loadThumb(query).then((loaded) => alive && loaded && setHtml(loaded));
      },
      { rootMargin: "300px" },
    );
    observer.observe(element);
    return () => {
      alive = false;
      observer.disconnect();
    };
  }, [ref, query, html]);
  useEffect(() => {
    if (html) onHtml(html);
  }, [html, onHtml]);
  return html;
}

/** The section alone (home cards); an empty stage of the same height until it's there. */
function AloneThumb({ id, title, onHtml }: { id: string; title: string; onHtml: (html: string) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const html = useThumb(ref, id, true, onHtml);
  if (html) return <ThumbFrame html={html} title={`${title} preview`} width={390} height={STAGE_HEIGHT} lazy={false} fit />;
  return <div ref={ref} className="pv-thumbstage" style={{ height: STAGE_HEIGHT }} />;
}

/** The whole demo page in a phone or a browser window, scrolled to the highlighted section. */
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
  const html = useThumb(ref, id, false, onHtml);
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
function CardProof({ proof }: { proof: CardProofData }) {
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
            {proof.medianLift !== null ? <CountUp value={proof.medianLift} format={(value) => pct(value)} duration={700} /> : proof.wins}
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
