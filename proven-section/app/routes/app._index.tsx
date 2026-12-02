import { useEffect, useState } from "react";
import type { LoaderFunctionArgs } from "react-router";
import { Link, useLoaderData } from "react-router";
import { authenticate } from "../shopify.server";
import { shopWithWidgets } from "../services/shop-data.server";
import { previewError, sectionPreview, showcaseContext, storeContext, thumbStage } from "../services/preview.server";
import { libraryEntries, pct, SUMMARY } from "../sections/proof";
import { GOALS } from "../sections/catalog";
import { SectionCard } from "../sections/ui";
import { ReviewCard, SupportHub } from "../components/HomeSupport";
import { Icon } from "../components/Icon";
import { ElxLogo, ElxMark } from "../components/ElxLogo";
import { ElxChatDemo } from "../components/ElxChatDemo";
import { CountUp, WinTicker } from "../components/HeroMotion";
import { ElxBotStage } from "../components/ElxBot";
import { useActiveBlocks } from "../components/useActiveBlocks";
import { ResultsCard, type HomeResults } from "../components/ResultsCard";
import { getAnalyticsSummary } from "../services/analytics.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const [shop, context] = await Promise.all([
    shopWithWidgets(session.shop),
    storeContext(admin, session.shop),
  ]);
  // "Your results": the last 30 days, or null before any shopper saw a section.
  const results: HomeResults | null = await getAnalyticsSummary(shop.id, "30d")
    .then((summary) =>
      summary.hasData
        ? {
            revenue: summary.totals.revenue,
            orders: summary.totals.orders,
            views: summary.totals.views,
            currency: summary.currency,
          }
        : null,
    )
    .catch(() => null);
  const entries = libraryEntries();
  const trending = entries.filter((entry) => entry.trending).slice(0, 3);
  const thumbs = Object.fromEntries(
    await Promise.all(
      trending.map(async (entry) => [
        entry.id,
        await sectionPreview(entry.id, showcaseContext(), { stage: thumbStage(entry.id), highlight: false }),
      ]),
    ),
  );
  const leaders = [...entries]
    .sort((a, b) => (b.proof.medianLift ?? 0) - (a.proof.medianLift ?? 0))
    .slice(0, 6)
    .map((entry) => ({
      id: entry.id,
      name: entry.name,
      tagline: entry.tagline,
      wins: entry.proof.wins,
      brands: entry.proof.brands,
      median: entry.proof.medianLift,
      best: entry.proof.bestLift,
    }));
  const goals = GOALS.map((goal) => {
    const inGoal = entries.filter((entry) => entry.goal === goal);
    return {
      goal,
      count: inGoal.length,
      wins: inGoal.reduce((sum, entry) => sum + entry.proof.wins, 0),
    };
  });
  return {
    shopName: context.shop.name,
    widgets: shop.widgets.map((widget) => ({ id: widget.id, type: widget.type })),
    trending,
    thumbs,
    leaders,
    goals,
    summary: SUMMARY,
    // The hero's "most proven": the sections with the most winning tests.
    showcase: [...entries]
      .sort((a, b) => b.proof.wins - a.proof.wins)
      .slice(0, 3)
      .map((entry) => ({
        id: entry.id,
        name: entry.name,
        wins: entry.proof.wins,
        brands: entry.proof.brands,
        median: entry.proof.medianLift,
      })),
    // The hero ticker: each section's best winning test, by industry only.
    ticker: entries
      .flatMap((entry) =>
        entry.proof.examples
          .filter((example) => example.lift > 0)
          .slice(0, 2)
          .map((example) => ({ industry: example.industry, section: entry.name, lift: example.lift })),
      )
      .sort((a, b) => b.lift - a.lift)
      .slice(0, 16),
    sectionCount: entries.length,
    results,
    diagnostics: process.env.NODE_ENV === "development" ? previewError(session.shop) : null,
  };
};

function useGreeting() {
  const [greeting, setGreeting] = useState("Hello");
  useEffect(() => {
    const hour = new Date().getHours();
    setGreeting(hour < 5 ? "Good evening" : hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening");
  }, []);
  return greeting;
}

const GOAL_LOOK: Record<string, { icon: string; color: string }> = {
  "Build trust": { icon: "shield", color: "#fbe9e6" },
  "Remove doubt": { icon: "check-circle", color: "#fbe9e6" },
  "Create urgency": { icon: "clock", color: "#fbe9e6" },
  "Raise order value": { icon: "trend", color: "#fbe9e6" },
  "Help shoppers find": { icon: "search", color: "#fbe9e6" },
};

export default function Home() {
  const { shopName, widgets, trending, thumbs, leaders, goals, summary, showcase, ticker, diagnostics, sectionCount, results } =
    useLoaderData<typeof loader>();
  const greeting = useGreeting();
  const blocks = useActiveBlocks();
  const usedTypes = new Set(widgets.map((widget) => widget.type));
  const hasWidget = widgets.length > 0;
  const onTheme = blocks.onTheme;
  const steps = [
    {
      title: "Pick a proven section",
      text: "Browse the library and open any section to see the A/B tests it won.",
      done: hasWidget,
      action: { label: "Browse the library", href: "/app/library" },
    },
    {
      title: "Make it yours",
      text: "Set the texts, colors and layout in the editor, with a live preview of your store.",
      done: hasWidget,
      action: { label: "Open my sections", href: "/app/widgets" },
    },
    {
      title: "Add it to your theme",
      text: "Add to theme copies the section ID and opens your theme editor with the ELX Proven Section block. Paste the ID, save, and it's live.",
      done: onTheme,
      checking: blocks.state === "loading",
      action: { label: "Open my sections", href: "/app/widgets" },
    },
  ];
  const doneCount = steps.filter((step) => step.done).length;
  const next = steps.find((step) => !step.done);

  return (
    <s-page heading="ELX - Proven Section" inlineSize="large">
      <s-button slot="primary-action" variant="primary" href="/app/library">
        Browse sections
      </s-button>
      <div className="pv-home pv-home--top">
        {diagnostics && (
          <s-banner tone="warning" heading="Dev: store data for previews didn't load">
            <span data-qa="diagnostics" style={{ wordBreak: "break-word" }}>{diagnostics}</span>
          </s-banner>
        )}
        <section className="pv-hero2" aria-labelledby="pv-hero-title">
          <div className="pv-hero2__main">
            <div className="pv-hero2__copy">
              <ElxLogo height={24} />
              <span className="pv-hero2__hello">
                <i aria-hidden="true" />
                {greeting}
                {shopName ? `, ${shopName}` : ""}
              </span>
              <h2 id="pv-hero-title" className="pv-hero2__title">
                Add the sections that <span>already won</span> real A/B tests
              </h2>
              <p className="pv-hero2__lead">
                Every section comes from {summary.winningTests} winning experiments we ran for {summary.brands} online
                brands. Make it yours with a live preview, then add it to your theme in minutes.
              </p>
              <div className="pv-hero2__actions">
                <Link to="/app/library" className="pv-pill pv-pill--primary">
                  Explore proven sections <Icon name="arrow" size={15} />
                </Link>
                <Link to="/app/widgets" className="pv-pill pv-pill--secondary">
                  My sections{widgets.length ? ` (${widgets.length})` : ""}
                </Link>
              </div>
              <ul className="pv-hero2__trust">
                <li>
                  <Icon name="check" size={14} /> Every Online Store 2.0 theme
                </li>
                <li>
                  <Icon name="check" size={14} /> No code
                </li>
                <li>
                  <Icon name="check" size={14} /> Your theme stays untouched
                </li>
              </ul>
            </div>
            <div className="pv-hero2__stage">
              <ElxBotStage
                lines={[
                  { text: "Every section here won a real A/B test. Pick one and I'll show you the proof!", pose: "wave" },
                  ...(showcase[0]
                    ? [
                        {
                          text: `${showcase[0].name} is our most proven: it won ${showcase[0].wins} tests for ${showcase[0].brands} brands.`,
                          pose: "celebrate" as const,
                        },
                      ]
                    : []),
                  {
                    text: `A typical winning test lifted revenue per visitor by ${pct(summary.medianLift)}.`,
                    pose: "point",
                  },
                  {
                    text: `${summary.winningTests} winning tests from ${summary.brands} brands in ${summary.industries} industries. All anonymous.`,
                    pose: "cheer",
                  },
                  { text: "Not sure where to start? Pick a goal below and I'll show you what moved it.", pose: "think" },
                  { text: "No code needed, and your theme stays untouched. Remove a section any time.", pose: "jump" },
                ]}
              />
              {showcase.map((item, index) => (
                <Link
                  key={item.id}
                  to={`/app/library/${item.id}`}
                  className={`pv-hero2__chip pv-hero2__chip--${index + 1}`}
                >
                  <span className="pv-hero2__rank">{index + 1}</span>
                  <span className="pv-hero2__win">
                    <b>{item.name}</b>
                    <small>
                      Won {item.wins} tests · <em>{pct(item.median)}</em>
                    </small>
                  </span>
                </Link>
              ))}
            </div>
          </div>
          <dl className="pv-hero2__stats">
            <div>
              <dt>winning A/B tests</dt>
              <dd>
                <CountUp value={summary.winningTests} format={(n) => Math.round(n).toLocaleString("en-US")} />
              </dd>
            </div>
            <div>
              <dt>experiments since {summary.since}</dt>
              <dd>
                <CountUp value={summary.testsRun} format={(n) => Math.round(n).toLocaleString("en-US")} />
              </dd>
            </div>
            <div>
              <dt>brands in {summary.industries} industries</dt>
              <dd>
                <CountUp value={summary.brands} format={(n) => String(Math.round(n))} />
              </dd>
            </div>
            <div>
              <dt>typical revenue lift</dt>
              <dd className="is-green">
                <CountUp value={summary.medianLift} format={(n) => pct(n)} />
              </dd>
            </div>
          </dl>
          <WinTicker items={ticker} format={(n) => pct(n)} />
          <div className="pv-hero2__by">
            <span className="pv-hero2__by-badge">
              <ElxMark size={14} inverted />
            </span>
            <span>
              Built by <strong>Echologyx</strong>, the A/B testing, CRO and Shopify team behind experiments for fashion,
              beauty, home and nutrition brands.
            </span>
            <a href="https://echologyx.com" target="_blank" rel="noreferrer">
              Meet Echologyx <Icon name="external" size={12} />
            </a>
          </div>
        </section>
      </div>
      <div className="pv-stack pv-home pv-home--body">

        {hasWidget && <ResultsCard results={results} />}

        <s-section heading="Get your first winner live">
          <div className="pv-guide">
            <div className="pv-guide__progress">
              <span className="pv-guide__track">
                <i style={{ width: `${(doneCount / steps.length) * 100}%` }} />
              </span>
              <span className="pv-guide__count">
                {doneCount === steps.length ? "All set" : `${doneCount} of ${steps.length} done`}
              </span>
            </div>
            <s-stack gap="small">
              {steps.map((step, index) => (
                <s-stack key={step.title} gap="small">
                  {index > 0 && <s-divider />}
                  <s-grid gridTemplateColumns="auto minmax(0, 1fr) auto" gap="base" alignItems="center">
                    {step.checking ? (
                      <s-spinner size="base" accessibilityLabel="Checking your theme" />
                    ) : (
                      <s-icon
                        type={step.done ? "check-circle-filled" : "circle-dashed"}
                        tone={step.done ? "success" : "neutral"}
                      />
                    )}
                    <s-stack gap="none">
                      <s-text type={step === next ? "strong" : "generic"}>{step.title}</s-text>
                      <s-text color="subdued">{step.text}</s-text>
                    </s-stack>
                    {step === next && (
                      <s-button variant="primary" href={step.action.href}>
                        {step.action.label}
                      </s-button>
                    )}
                  </s-grid>
                </s-stack>
              ))}
            </s-stack>
          </div>
        </s-section>


        <div className="pv-head">
          <div>
            <span className="pv-head__eyebrow">
              <Icon name="fire" size={13} /> Trending
            </span>
            <h2 className="pv-head__title">Winning right now</h2>
            <p className="pv-head__sub">Winning most often in our latest experiments.</p>
          </div>
          <Link to="/app/library" className="pv-link">
            See all {sectionCount} <Icon name="arrow" size={15} />
          </Link>
        </div>
        <div className="pv-grid pv-grid--trio">
          {trending.map((entry, index) => (
            <SectionCard
              key={entry.id}
              entry={entry}
              thumb={thumbs[entry.id] ?? null}
              index={index}
              inUse={usedTypes.has(entry.id) ? 1 : 0}
            />
          ))}
        </div>

        <div className="pv-head">
          <div>
            <span className="pv-head__eyebrow">Your goal</span>
            <h2 className="pv-head__title">What do you want to improve?</h2>
            <p className="pv-head__sub">Start from your goal. We'll show the sections that moved it.</p>
          </div>
        </div>
        <div className="pv-goals">
          {goals.map(({ goal, count, wins }) => (
            <Link key={goal} to={`/app/library?goal=${encodeURIComponent(goal)}`} className="pv-goal">
              <span className="pv-goal__icon" style={{ background: GOAL_LOOK[goal].color }}>
                <Icon name={GOAL_LOOK[goal].icon} size={20} />
              </span>
              <span className="pv-goal__name">{goal}</span>
              <span className="pv-goal__meta">
                {count} {count === 1 ? "section" : "sections"} · {wins} winning tests
              </span>
            </Link>
          ))}
          <Link to="/app/library" className="pv-goal pv-goal--all">
            <span className="pv-goal__icon">
              <Icon name="layers" size={20} />
            </span>
            <span className="pv-goal__name">Not sure? See them all</span>
            <span className="pv-goal__meta">
              {sectionCount} sections · {summary.winningTests} winning tests
            </span>
          </Link>
        </div>

        <div className="pv-head">
          <div>
            <span className="pv-head__eyebrow">
              <Icon name="trophy" size={13} /> Leaderboard
            </span>
            <h2 className="pv-head__title">Biggest typical revenue lift</h2>
            <p className="pv-head__sub">Median lift in revenue per visitor across each section&apos;s winning tests.</p>
          </div>
        </div>
        <div className="pv-board">
          <div className="pv-board__row pv-board__row--head">
            <span>#</span>
            <span>Section</span>
            <span>Typical lift</span>
            <span>Tests won</span>
            <span>Best result</span>
            <span />
          </div>
          {leaders.map((leader, index) => (
            <Link key={leader.id} to={`/app/library/${leader.id}`} className="pv-board__row">
              <span className="pv-board__rank">{index + 1}</span>
              <span className="pv-board__name">
                {leader.name}
                <span>{leader.tagline}</span>
              </span>
              <span>
                <span className="pv-board__num is-green">{pct(leader.median)}</span>
                <span className="pv-board__bar">
                  <i style={{ width: `${Math.min(100, ((leader.median ?? 0) / (leaders[0].median ?? 1)) * 100)}%` }} />
                </span>
              </span>
              <span className="pv-board__num">{leader.wins}</span>
              <span className="pv-board__num">{pct(leader.best)}</span>
              <span className="pv-board__chev">
                <Icon name="arrow" size={16} />
              </span>
            </Link>
          ))}
        </div>

        <section className="pv-bot" aria-labelledby="pv-bot-title">
          <img className="pv-bot__deco" src="/brand/elx-chatbot-bubble.svg" alt="" width={113} height={79} />
          <div className="pv-bot__copy">
            <span className="pv-bot__eyebrow">Also from Echologyx</span>
            <img className="pv-bot__logo" src="/brand/elx-chatbot-logo.svg" alt="ELX Chatbot" width={239} height={24} />
            <h2 id="pv-bot-title" className="pv-bot__title">
              Your AI sales assistant, <span>24/7</span>
            </h2>
            <p className="pv-bot__lead">
              Proven sections bring shoppers to the buy button. ELX Chatbot answers the questions that still hold them
              back, right in a chat on your store.
            </p>
            <span className="pv-bot__rating">
              <span className="pv-bot__stars" aria-hidden="true">★★★★★</span>
              <b>5.0</b> on the Shopify App Store
            </span>
            <ul className="pv-bot__features">
              {[
                { icon: "sparkle", title: "Recommends products", text: "AI picks from your live catalog, mid-conversation." },
                { icon: "chat", title: "Answers questions", text: "Your FAQs answered instantly, day and night." },
                { icon: "truck", title: "Real-time order status", text: "Shoppers track orders without a support ticket." },
              ].map((feature) => (
                <li key={feature.title}>
                  <span className="pv-bot__feature-icon">
                    <Icon name={feature.icon} size={16} />
                  </span>
                  <b>{feature.title}</b>
                  <span>{feature.text}</span>
                </li>
              ))}
            </ul>
            <div className="pv-bot__actions">
              <a
                href="https://app.elxchatbot.ai/register/"
                target="_blank"
                rel="noreferrer"
                className="pv-bot__btn pv-bot__btn--primary"
              >
                Try it free <Icon name="arrow" size={15} />
              </a>
              <a
                href="https://apps.shopify.com/elx-chatbot"
                target="_blank"
                rel="noreferrer"
                className="pv-bot__btn pv-bot__btn--secondary"
              >
                View on Shopify App Store <Icon name="external" size={13} />
              </a>
            </div>
            <span className="pv-bot__note">No credit card required · Cancel anytime</span>
          </div>
          <ElxChatDemo />
        </section>

        <SupportHub />
        <ReviewCard />
      </div>
    </s-page>
  );
}
