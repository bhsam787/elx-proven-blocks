import { useEffect, useState } from "react";
import type { LoaderFunctionArgs } from "react-router";
import { Link, useLoaderData } from "react-router";
import { authenticate } from "../shopify.server";
import { shopWithWidgets } from "../services/shop-data.server";
import { previewError, sectionPreview, showcaseContext, storeContext, thumbStage } from "../services/preview.server";
import { libraryEntries, pct, SUMMARY } from "../sections/proof";
import { GOALS } from "../sections/catalog";
import { SectionCard } from "../sections/ui";
import { Icon } from "../components/Icon";
import { ElxLogo, ElxMark } from "../components/ElxLogo";
import { useActiveBlocks } from "../components/useActiveBlocks";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const [shop, context] = await Promise.all([
    shopWithWidgets(session.shop),
    storeContext(admin, session.shop),
  ]);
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
    showcase: leaders.slice(0, 3),
    sectionCount: entries.length,
    diagnostics: process.env.NODE_ENV === "development" ? previewError(session.shop) : null,
  };
};

export const STORE_KEY = "elx-proven:store";

/** "What do you sell?": previews across the app use a matching sample store. */
function StorePicker() {
  const [store, setStore] = useState<string | null>(null);
  useEffect(() => {
    try {
      setStore(localStorage.getItem(STORE_KEY));
    } catch {
      // No storage: the picker just doesn't remember.
    }
  }, []);
  const choose = (id: string) => {
    setStore(id);
    try {
      localStorage.setItem(STORE_KEY, id);
    } catch {
      // Not remembered; links below still carry the choice.
    }
  };
  const options = [
    { id: "fashion", label: "Fashion & apparel", icon: "tag" },
    { id: "beauty", label: "Beauty & care", icon: "sparkle" },
    { id: "home", label: "Home & living", icon: "box" },
  ];
  return (
    <section className="pv-picker" aria-labelledby="pv-picker-title">
      <div>
        <h2 id="pv-picker-title" className="pv-head__title" style={{ fontSize: 16 }}>
          What do you sell?
        </h2>
        <p className="pv-head__sub">We&apos;ll preview every section on a store like yours.</p>
      </div>
      <div className="pv-picker__options" role="radiogroup" aria-label="Your store type">
        {options.map((option) => (
          <button
            key={option.id}
            type="button"
            role="radio"
            aria-checked={store === option.id}
            className={`pv-picker__option${store === option.id ? " is-on" : ""}`}
            onClick={() => choose(option.id)}
          >
            <Icon name={option.icon} size={16} />
            {option.label}
          </button>
        ))}
      </div>
      {store && (
        <Link to={`/app/library${store === "fashion" ? "" : `?store=${store}`}`} className="pv-link">
          See sections on your kind of store <Icon name="arrow" size={15} />
        </Link>
      )}
    </section>
  );
}

function useGreeting() {
  const [greeting, setGreeting] = useState("Hello");
  useEffect(() => {
    const hour = new Date().getHours();
    setGreeting(hour < 5 ? "Good evening" : hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening");
  }, []);
  return greeting;
}

const GOAL_LOOK: Record<string, { icon: string; color: string }> = {
  "Build trust": { icon: "shield", color: "linear-gradient(140deg,#ff6f43,#fc4c02)" },
  "Remove doubt": { icon: "check-circle", color: "linear-gradient(140deg,#66bb6a,#43a047)" },
  "Create urgency": { icon: "clock", color: "linear-gradient(140deg,#ffb74d,#ff9800)" },
  "Raise order value": { icon: "trend", color: "linear-gradient(140deg,#475569,#1e293b)" },
  "Help shoppers find": { icon: "search", color: "linear-gradient(140deg,#38bdf8,#0084cc)" },
};

export default function Home() {
  const { shopName, widgets, trending, thumbs, leaders, goals, summary, showcase, diagnostics, sectionCount } =
    useLoaderData<typeof loader>();
  const greeting = useGreeting();
  const blocks = useActiveBlocks();
  const usedTypes = new Set(widgets.map((widget) => widget.type));
  const hasWidget = widgets.length > 0;
  const onTheme = blocks.active.size > 0;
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
      text: "One click opens your theme editor with the section ready to place. Save the theme and it's live.",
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
      <div className="pv-stack">
        {diagnostics && (
          <s-banner tone="warning" heading="Dev: store data for previews didn't load">
            <span data-qa="diagnostics" style={{ wordBreak: "break-word" }}>{diagnostics}</span>
          </s-banner>
        )}
        <section className="pv-hero" aria-labelledby="pv-hero-title">
          <div className="pv-hero__main">
            <div className="pv-hero__copy">
              <ElxLogo height={22} />
              <span className="pv-eyebrow">
                <span className="pv-eyebrow__dot" />
                {greeting}
                {shopName ? `, ${shopName}` : ""} · Welcome to ELX - Proven Section
              </span>
              <h2 id="pv-hero-title" className="pv-hero__title">
                Add the sections that <span className="pv-serif">already won</span>{" "}
                <span className="pv-brand">real A/B tests</span>
              </h2>
              <p className="pv-hero__lead">
                Every section here comes from {summary.winningTests} winning experiments we ran for{" "}
                {summary.brands} online brands. Pick one, make it yours with a live preview of your store,
                and add it to your theme in a click. No code, no guesswork.
              </p>
              <div className="pv-hero__actions">
                <Link to="/app/library" className="pv-btn pv-btn--primary">
                  Explore proven sections <Icon name="arrow" size={16} />
                </Link>
                <Link to="/app/widgets" className="pv-btn">
                  My sections{widgets.length ? ` (${widgets.length})` : ""}
                </Link>
              </div>
              <span className="pv-hero__note">
                <Icon name="shield" size={16} /> Works with any Online Store 2.0 theme. Your theme code stays untouched.
              </span>
            </div>
            <div className="pv-proofstack" aria-hidden="true">
              <div className="pv-proofstack__glow" />
              {showcase.map((item) => (
                <div className="pv-pcard" key={item.id}>
                  <span className="pv-pcard__icon">
                    <Icon name="trophy" size={18} />
                  </span>
                  <span>
                    <span className="pv-pcard__name">{item.name}</span>
                    <br />
                    <span className="pv-pcard__meta">
                      Won {item.wins} tests · {item.brands} brands
                    </span>
                  </span>
                  <span className="pv-pcard__lift">{pct(item.median)}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="pv-hero__by">
            <span className="pv-hero__by-badge">
              <ElxMark size={16} inverted />
            </span>
            <span>
              Built by <strong>Echologyx</strong>, the A/B testing, CRO and Shopify development team behind experimentation
              for brands like Diptyque, Douglas and Wax London.
            </span>
            <a href="https://echologyx.com" target="_blank" rel="noreferrer" className="pv-link">
              Meet Echologyx <Icon name="external" size={13} />
            </a>
          </div>
          <div className="pv-hero__stats">
            <div className="pv-stat">
              <span className="pv-stat__value">{summary.winningTests}</span>
              <span className="pv-stat__label">winning A/B tests behind the library</span>
            </div>
            <div className="pv-stat">
              <span className="pv-stat__value">{summary.testsRun.toLocaleString("en-US")}</span>
              <span className="pv-stat__label">experiments run since {summary.since}</span>
            </div>
            <div className="pv-stat">
              <span className="pv-stat__value">{summary.brands}</span>
              <span className="pv-stat__label">brands in {summary.industries} industries</span>
            </div>
            <div className="pv-stat">
              <span className="pv-stat__value is-green">{pct(summary.medianLift)}</span>
              <span className="pv-stat__label">typical revenue lift per winning test</span>
            </div>
            <div className="pv-stat">
              <span className="pv-stat__value">{sectionCount}</span>
              <span className="pv-stat__label">ready-made sections, more every month</span>
            </div>
          </div>
        </section>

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

        <StorePicker />

        <div className="pv-head">
          <div>
            <h2 className="pv-head__title">
              <Icon name="fire" size={20} style={{ color: "#fc4c02" }} /> Trending proven sections
            </h2>
            <p className="pv-head__sub">Winning most often in our latest experiments.</p>
          </div>
          <Link to="/app/library" className="pv-link">
            See all {sectionCount} <Icon name="arrow" size={15} />
          </Link>
        </div>
        <div className="pv-grid">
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
                {count} sections · {wins} winning tests
              </span>
            </Link>
          ))}
        </div>

        <div className="pv-head">
          <div>
            <h2 className="pv-head__title">
              <Icon name="trophy" size={20} style={{ color: "#ff9800" }} /> Leaderboard
            </h2>
            <p className="pv-head__sub">The sections with the biggest typical revenue lift.</p>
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
          <div className="pv-bot__copy">
            <span className="pv-bot__eyebrow">
              <ElxMark size={16} inverted /> Also from Echologyx
            </span>
            <h2 id="pv-bot-title" className="pv-bot__title">
              Meet <span className="pv-serif">ELX Chatbot</span>: your AI sales assistant, 24/7
            </h2>
            <p className="pv-bot__lead">
              Proven sections get shoppers to the buy button. ELX Chatbot answers everything that still stands in the way:
              it recommends the right products, answers your FAQs instantly and tells customers where their order is,
              in real time.
            </p>
            <ul className="pv-bot__points">
              <li>
                <Icon name="sparkle" size={16} /> AI product recommendations from your live inventory
              </li>
              <li>
                <Icon name="chat" size={16} /> Instant answers from your FAQ pages, set up in minutes
              </li>
              <li>
                <Icon name="truck" size={16} /> Real-time order status, without a support ticket
              </li>
            </ul>
            <div className="pv-hero__actions">
              <a href="https://www.elxchatbot.ai/" target="_blank" rel="noreferrer" className="pv-btn pv-btn--primary">
                Try ELX Chatbot free <Icon name="external" size={14} />
              </a>
              <span className="pv-bot__note">No credit card required · Works with Shopify</span>
            </div>
          </div>
          <div className="pv-bot__chat" aria-hidden="true">
            <div className="pv-bot__head">
              <ElxMark size={22} />
              <span>
                <strong>ELX Chatbot</strong>
                <small>
                  <i /> Online now
                </small>
              </span>
            </div>
            <div className="pv-bot__msgs">
              <p className="pv-bot__msg pv-bot__msg--me">Is the merino hoodie warm enough for winter hikes?</p>
              <p className="pv-bot__msg">
                Yes! Merino keeps you warm even when it&apos;s damp, and it breathes on the way up. Most customers pair it
                with these:
              </p>
              <div className="pv-bot__recs">
                <span>
                  <b>Merino Beanie</b> €29
                </span>
                <span>
                  <b>Wool Socks 3-pack</b> €19
                </span>
              </div>
              <p className="pv-bot__msg pv-bot__msg--me">Great, and when would it arrive?</p>
              <p className="pv-bot__msg pv-bot__typing">
                <i />
                <i />
                <i />
              </p>
            </div>
          </div>
        </section>

        <div className="pv-method" aria-label="How the sections are proven">
          {[
            { icon: "flask", title: "Real experiments", text: "Every section is a pattern that won controlled A/B tests on live stores, not a design trend." },
            { icon: "users", title: "Real shoppers", text: "Tests ran for about six weeks each, on tens of thousands of visitors per store." },
            { icon: "trend", title: "Revenue first", text: "We measure revenue per visitor, not clicks. A winner has to make the store more money." },
            { icon: "shield", title: "Private by design", text: "Results are shown by industry only. Brand names and store data never leave our test log." },
          ].map((item) => (
            <div key={item.title} className="pv-method__item">
              <span className="pv-method__icon">
                <Icon name={item.icon} size={18} />
              </span>
              <span className="pv-method__title">{item.title}</span>
              <span className="pv-method__text">{item.text}</span>
            </div>
          ))}
        </div>
      </div>
    </s-page>
  );
}
