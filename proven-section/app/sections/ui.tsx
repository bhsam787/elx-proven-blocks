import { useEffect, useRef, useState } from "react";
import { useNavigation, useSubmit } from "react-router";
import { WHAT } from "./what";
import { defaultSettings } from "../widgets/registry";
import { ThumbFrame } from "../components/ThumbFrame";
import { FullPreview } from "../components/FullPreview";
import { isEarlyEvidence, pct, type LibraryEntry, type Proof } from "./proof";
import { LEVEL_LABEL, LEVEL_NOTE, type EvidenceLevel, type PopularEntry, type Research } from "./research";

const LEVEL_ICON = { research: "book-open", insight: "lightbulb", popular: "chart-popular" } as const;
const LEVEL_TONE = { research: "info", insight: "neutral", popular: "caution" } as const;

/** The honest evidence label of a popular section. */
export function LevelChip({ level }: { level: EvidenceLevel }) {
  return (
    <span className="pv-badgewrap" title={LEVEL_NOTE[level]}>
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
function ResearchBlock({ research }: { research: Research }) {
  const fact = leadFact(research);
  const pop = research.popularity;
  let foot: string;
  if (research.level === "popular") foot = "Not A/B tested by us yet · track it in Analytics";
  else if (!fact.usesPopularity) foot = isCount(pop.stat) ? `Popularity: ${pop.stat} installs on the top section store` : `Popularity: ${pop.label}`;
  else foot = "Sources linked on the section page";
  return (
    <s-box padding="small-100" borderRadius="base" background="subdued">
      <div className="pv-cardproof" title={LEVEL_NOTE[research.level]}>
        <s-stack direction="inline" gap="small-300" alignItems="center">
          <s-icon type={LEVEL_ICON[research.level]} size="small" color="subdued" />
          <s-text color="subdued">{LEVEL_LABEL[research.level]}</s-text>
        </s-stack>
        <span className="pv-cardproof__head">
          {fact.stat ? (
            <>
              <b className="pv-cardproof__num">{fact.stat}</b>
              {fact.source && <s-text color="subdued">{fact.source}</s-text>}
            </>
          ) : fact.source ? (
            <s-text type="strong">{fact.source}</s-text>
          ) : (
            <s-text type="strong">“{research.hook}”</s-text>
          )}
        </span>
        <span className="pv-cardproof__text">
          <s-text>{fact.text}</s-text>
        </span>
        <s-text color="subdued">{foot}</s-text>
      </div>
    </s-box>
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
export function SectionCard({
  entry,
  thumb,
  saved,
  onToggleSave,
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
    <article className="pv-card">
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
          {"trending" in entry && entry.trending && <TrendingChip />}
          {inUse > 0 && <s-badge tone="success">In use</s-badge>}
        </div>
        {onToggleSave && (
          <span className="pv-card__save">
            <s-button
              icon={saved ? "star-filled" : "star"}
              accessibilityLabel={saved ? "Remove from saved" : "Save for later"}
              onClick={onToggleSave}
            />
          </span>
        )}
      </div>
      <div className="pv-card__info">
        <s-stack gap="small-300">
          <s-link href={href}>
            <s-heading>{entry.name}</s-heading>
          </s-link>
          <span className="pv-card__tagline">
            <s-paragraph color="subdued">{what}</s-paragraph>
          </span>
        </s-stack>
        {research && <ResearchBlock research={research} />}
        {proof && (
          <s-box padding="small-100" borderRadius="base" background="subdued">
            <div className="pv-cardproof" title="From our winning A/B tests">
              <s-stack direction="inline" gap="small-300" alignItems="center">
                <s-icon type="reward" size="small" color="subdued" />
                <s-text color="subdued">Proven in A/B tests</s-text>
              </s-stack>
              <span className="pv-cardproof__head">
                <b className="pv-cardproof__num is-lift">
                  {proof.medianLift !== null ? <CountUp value={proof.medianLift} /> : proof.wins}
                </b>
                <s-text color="subdued">
                  {proof.medianLift !== null ? "typical revenue lift" : proof.wins === 1 ? "A/B test won" : "A/B tests won"}
                </s-text>
              </span>
              <s-text>
                <s-text type="strong">{proof.wins}</s-text> {proof.wins === 1 ? "test won" : "tests won"} ·{" "}
                <s-text type="strong">{proof.brands}</s-text> {proof.brands === 1 ? "brand" : "brands"}
              </s-text>
            </div>
          </s-box>
        )}
        <s-stack direction="inline" gap="small-300">
          <s-badge>{entry.goal}</s-badge>
          <s-badge>{entry.page}</s-badge>
          <TierChip tier={entry.tier} />
          {proof && <EarlyEvidenceChip proof={proof} short />}
        </s-stack>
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
