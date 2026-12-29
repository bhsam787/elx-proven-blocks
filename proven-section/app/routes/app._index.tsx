import { useEffect, useState } from "react";
import type { LoaderFunctionArgs } from "react-router";
import { Link, useLoaderData } from "react-router";
import { authenticate } from "../shopify.server";
import { shopOverview } from "../services/shop-overview.server";
import { previewError, storeContext } from "../services/preview.server";
import { pct } from "../sections/proof";
import { loadProof } from "../services/store-proof.server";
import { GOALS, goalLabel, SECTIONS } from "../sections/catalog";
import { libraryCard } from "../sections/cards.server";
import { SectionCard } from "../sections/ui";
import { ReviewCard, SupportHub } from "../components/HomeSupport";
import { Icon } from "../components/Icon";
import { ElxLogo, ElxMark } from "../components/ElxLogo";
import { ElxChatDemo } from "../components/ElxChatDemo";
import { CountUp, WinTicker } from "../components/HeroMotion";
import { ElxBotStage } from "../components/ElxBot";
import { useActiveBlocks } from "../components/useActiveBlocks";
import { HomeTools } from "../components/HomeTools";
import { ResultsCard, type HomeResults } from "../components/ResultsCard";
import { homeTools } from "../services/home.server";
import { getAnalyticsSummary } from "../services/analytics.server";
import { FreeSlotsCard } from "../components/Plan";
import { rememberPage } from "../utils/pageMemory";
import { WatchVideo } from "../components/WatchVideo";

/** Winning tests a section needs to be on the leaderboard. */
const LEADER_WINS = 5;

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin, session, redirect } = await authenticate.admin(request);
  // Back from Shopify's plan page: the Pricing page confirms the new plan.
  const { search, searchParams } = new URL(request.url);
  if (searchParams.has("plan_handle")) return redirect(`/app/pricing${search}`);
  const overview = shopOverview(session.shop);
  // The previews' store data (products, theme) can take seconds: read it ahead for the next pages, don't wait.
  void storeContext(admin, session.shop).catch(() => null);
  // "Your results": the last 30 days, or null before any shopper saw a section.
  const results = async (): Promise<HomeResults | null> => {
    const { id } = await overview;
    const summary = await getAnalyticsSummary(id, "30d").catch(() => null);
    return summary?.hasData ? { revenue: summary.totals.revenue, orders: summary.totals.orders, views: summary.totals.views, currency: summary.currency } : null;
  };
  const shopName = async (): Promise<string> => {
    try {
      const { data } = await (await admin.graphql(`#graphql
        query HomeShop { shop { name } }`)).json();
      return data?.shop?.name ?? "";
    } catch {
      return ""; // The greeting leaves the name out.
    }
  };
  const [shop, name, proven, homeResults, tools] = await Promise.all([
    overview,
    shopName(),
    loadProof(),
    results(),
    overview.then(({ id }) => homeTools(id)),
  ]);
  const entries = proven.libraryEntries();
  const trending = entries
    .filter((entry) => entry.trending)
    .sort((a, b) => b.trendScore - a.trendScore)
    .slice(0, 3)
    .map(libraryCard);
  // Enough wins to trust the typical lift: a section with 2 tests must not lead the list.
  const leaders = entries
    .filter((entry) => entry.proof.wins >= LEADER_WINS)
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
    shopName: name,
    inUse: shop.inUse,
    widgetCount: shop.widgets.length,
    trending,
    leaders,
    goals,
    tools,
    summary: proven.summary,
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
    popularCount: SECTIONS.filter((section) => section.collection === "popular").length,
    results: homeResults,
    diagnostics: process.env.NODE_ENV === "development" ? previewError(session.shop) : null,
  };
};

export const clientLoader = rememberPage;

function useGreeting() {
  const [greeting, setGreeting] = useState("Hello");
  useEffect(() => {
    const hour = new Date().getHours();
    setGreeting(hour < 5 ? "Good evening" : hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening");
  }, []);
  return greeting;
}

const GOAL_ICON: Record<string, "shield-check-mark" | "check-circle" | "clock" | "chart-line" | "search"> = {
  "Build trust": "shield-check-mark",
  "Remove doubt": "check-circle",
  "Create urgency": "clock",
  "Raise order value": "chart-line",
  "Help shoppers find": "search",
};

export default function Home() {
  const { shopName, inUse, widgetCount, trending, leaders, goals, tools, summary, showcase, ticker, diagnostics, sectionCount, popularCount, results } =
    useLoaderData<typeof loader>();
  const greeting = useGreeting();
  const blocks = useActiveBlocks();
  const hasWidget = widgetCount > 0;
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
  // Gone once the first section is on the store (or when the theme can't be checked).
  const showSteps = !hasWidget || (blocks.state === "ready" && !onTheme);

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
                Sell more with what <span>already won</span> real A/B tests
              </h2>
              <p className="pv-hero2__lead">
                {summary.stores
                  ? `Sections, a cart drawer and bundles, built on ${summary.winningTests} winning experiments for ${summary.brands} online brands, run by us and by stores using this app.`
                  : `Sections, a cart drawer and bundles, built on ${summary.winningTests} winning experiments we ran for ${summary.brands} online brands.`}{" "}
                Make them yours with a live preview, then add them to your theme in minutes.
              </p>
              <div className="pv-hero2__actions">
                <s-button variant="primary" href="/app/library" icon="arrow-right">
                  Explore proven sections
                </s-button>
                <s-button href="/app/widgets">My sections{widgetCount ? ` (${widgetCount})` : ""}</s-button>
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
                    text: `${summary.winningTests} winning tests from ${summary.brands} brands in ${summary.industries}${summary.stores ? "+" : ""} industries. All anonymous.`,
                    pose: "cheer",
                  },
                  { text: "I also do cart drawers and bundles now. Have a look right below!", pose: "cheer" },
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
              <dt>{summary.latestYear ? `experiments, ${summary.since} to ${summary.latestYear}` : `experiments since ${summary.since}`}</dt>
              <dd>
                <CountUp value={summary.testsRun} format={(n) => Math.round(n).toLocaleString("en-US")} />
              </dd>
            </div>
            <div>
              {/* A store's industry isn't known, so with store wins the number is a minimum. */}
              <dt>brands in {summary.industries}{summary.stores ? "+" : ""} industries</dt>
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

        <HomeTools
          tools={tools}
          sections={widgetCount}
          proven={sectionCount}
          popular={popularCount}
          winningTests={summary.winningTests}
          blocks={blocks}
        />
        {hasWidget && <ResultsCard results={results} />}
        <FreeSlotsCard />

        {showSteps && (
          <s-section heading="Get your first winner live" subheading="Three steps to your first proven section on your store.">
            <WatchVideo slot="secondary-actions" id="add-section" />
            <s-text slot="supplemental" color="subdued">
              {`${doneCount} of ${steps.length} steps completed`}
            </s-text>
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
                      {!step.done && <s-text color="subdued">{step.text}</s-text>}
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
          </s-section>
        )}

        <s-section heading="Winning right now" subheading={`Ranked by ${summary.stores ? "the" : "our"} newest winning tests. The list changes as new results come in.`}>
          <s-button slot="secondary-actions" href="/app/library">
            See all {sectionCount}
          </s-button>
          <div className="pv-grid pv-grid--trio">
            {trending.map((entry) => (
              <SectionCard key={entry.id} entry={entry} inUse={inUse[entry.id]} />
            ))}
          </div>
        </s-section>

        <s-section heading="Winning sections leaderboard" subheading={`Biggest typical lift in revenue per visitor, from sections with at least ${LEADER_WINS} winning tests.`}>
          <s-table>
            <s-table-header-row>
              <s-table-header listSlot="primary">Section</s-table-header>
              <s-table-header listSlot="labeled" format="numeric">Typical lift</s-table-header>
              <s-table-header listSlot="labeled" format="numeric">Tests won</s-table-header>
              <s-table-header listSlot="labeled" format="numeric">Best result</s-table-header>
            </s-table-header-row>
            <s-table-body>
              {leaders.map((leader, index) => (
                <s-table-row key={leader.id} clickDelegate={`pv-lead-${leader.id}`}>
                  <s-table-cell>
                    <s-stack gap="none">
                      <s-link id={`pv-lead-${leader.id}`} href={`/app/library/${leader.id}`}>
                        {`${index + 1}. ${leader.name}`}
                      </s-link>
                      <s-text color="subdued">{leader.tagline}</s-text>
                    </s-stack>
                  </s-table-cell>
                  <s-table-cell>
                    <s-text tone="success">{pct(leader.median)}</s-text>
                  </s-table-cell>
                  <s-table-cell>{leader.wins}</s-table-cell>
                  <s-table-cell>{pct(leader.best)}</s-table-cell>
                </s-table-row>
              ))}
            </s-table-body>
          </s-table>
        </s-section>

        <s-section heading="What do you want to improve?" subheading="Start from your goal. We'll show the sections that moved it.">
          <s-grid gridTemplateColumns="@container (inline-size <= 560px) 1fr, 1fr 1fr 1fr" gap="base">
            {goals.map(({ goal, count, wins }) => (
              <s-clickable
                key={goal}
                href={`/app/library?goal=${encodeURIComponent(goal)}`}
                border="base"
                borderRadius="base"
                padding="base"
                accessibilityLabel={`${goalLabel(goal)}: ${count} sections`}
              >
                <s-stack gap="small-200">
                  <s-icon type={GOAL_ICON[goal] ?? "target"} />
                  <s-heading>{goalLabel(goal)}</s-heading>
                  <s-text color="subdued">
                    {count} {count === 1 ? "section" : "sections"} · {wins} winning tests
                  </s-text>
                </s-stack>
              </s-clickable>
            ))}
            <s-clickable href="/app/library" border="base" borderRadius="base" padding="base" background="subdued">
              <s-stack gap="small-200">
                <s-icon type="layout-section" />
                <s-heading>Not sure? See them all</s-heading>
                <s-text color="subdued">
                  {sectionCount} sections · {summary.winningTests} winning tests
                </s-text>
              </s-stack>
            </s-clickable>
          </s-grid>
        </s-section>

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
              <s-button variant="primary" href="https://app.elxchatbot.ai/register/" target="_blank" icon="arrow-right">
                Try it free
              </s-button>
              <s-button href="https://apps.shopify.com/elx-chatbot" target="_blank" icon="external">
                View on Shopify App Store
              </s-button>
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
