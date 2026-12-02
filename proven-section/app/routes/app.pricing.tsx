import type { LoaderFunctionArgs } from "react-router";
import { useLoaderData } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { SECTIONS } from "../sections/catalog";
import { SUMMARY } from "../sections/proof";
import { Icon } from "../components/Icon";
import { PageHero } from "../components/PageHero";

/**
 * Plans (UI only for now). Billing isn't wired up: during early access every
 * section is unlocked, and the plan buttons say so.
 */
export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shop = await prisma.shop.findUniqueOrThrow({ where: { shop: session.shop } });
  return {
    plan: shop.plan,
    freeSections: SECTIONS.filter((section) => section.tier === "FREE").map((section) => section.name),
    total: SECTIONS.length,
    summary: SUMMARY,
  };
};

const TRIAL_DAYS = 14;

interface PlanCard {
  key: "FREE" | "GROWTH" | "SCALE";
  name: string;
  price: string;
  per: string;
  tagline: string;
  features: { text: string; soon?: boolean; muted?: boolean }[];
  featured?: boolean;
}

const QUESTIONS = [
  {
    q: "What does “proven” mean here?",
    a: "Every section is a pattern that won a controlled A/B test on a live online store: the version with it made more revenue per visitor than the version without. The library shows how many tests each one won and by how much.",
  },
  {
    q: "Will I get the same lift on my store?",
    a: "Maybe more, maybe less. Every store and audience is different, which is why we show the spread of results, not just the best one. These patterns won often and across industries, so they're a much safer bet than a guess.",
  },
  {
    q: "Does the app change my theme code?",
    a: "No. Sections are theme app blocks: you place them in the theme editor like any other section, and removing the app removes them cleanly.",
  },
  {
    q: "Can I use a section more than once?",
    a: "Yes. Create as many versions as you like (for example a different delivery message for two product types), and show each one with its ID.",
  },
  {
    q: "When do paid plans start?",
    a: "Soon. During early access everything is unlocked, so you can use the full library on your live store today. We'll tell you before anything changes.",
  },
];

export default function Pricing() {
  const { plan, freeSections, total, summary } = useLoaderData<typeof loader>();
  const plans: PlanCard[] = [
    {
      key: "FREE",
      name: "Starter",
      price: "$0",
      per: "forever",
      tagline: `${freeSections.length} proven sections, free for every store`,
      features: [
        ...freeSections.slice(0, 5).map((name) => ({ text: name })),
        ...(freeSections.length > 5 ? [{ text: `+ ${freeSections.length - 5} more free sections` }] : []),
        { text: "Live preview editor and translations" },
        { text: "Unlimited versions of each section" },
        { text: `The other ${total - freeSections.length} sections`, muted: true },
      ],
    },
    {
      key: "GROWTH",
      name: "Growth",
      price: "$19",
      per: "per month",
      tagline: "The full library of proven winners",
      featured: true,
      features: [
        { text: `All ${total} proven sections` },
        { text: "New winning sections every month" },
        { text: "Unlimited versions, every page" },
        { text: "Translations for every language" },
        { text: "Priority email support" },
      ],
    },
    {
      key: "SCALE",
      name: "Scale",
      price: "$49",
      per: "per month",
      tagline: "Measure and test, with Echologyx experts",
      features: [
        { text: "Everything in Growth" },
        { text: "Section analytics: views, clicks, revenue" },
        { text: "A/B test any section on your own traffic" },
        { text: "Early access to new winners" },
        { text: "Monthly call with an Echologyx CRO expert" },
      ],
    },
  ];

  return (
    <s-page heading="Pricing">
      <s-link slot="breadcrumb-actions" href="/app">
        Home
      </s-link>
      <div className="pv-stack">
        <PageHero
          id="pv-pricing-title"
          eyebrow="Early access: everything unlocked"
          title={
            <>
              Pay for sections that <em>already pay for themselves</em>
            </>
          }
          lead={`The patterns in this library won ${summary.winningTests} A/B tests, with a typical lift of ${(summary.medianLift * 100).toFixed(1)}% in revenue per visitor. On a store making $20,000 a month, one winner like that covers a year of Growth in weeks.`}
          lines={[
            { text: "Right now everything is unlocked. Try every section for free!", pose: "celebrate" },
            { text: "One proven winner can pay for a whole year of Growth.", pose: "rocket" },
            { text: "No surprises: you can change or cancel your plan any time.", pose: "salute" },
          ]}
        />

        <div className="pv-plans">
          {plans.map((card) => {
            const current = plan === card.key;
            return (
              <div key={card.key} className={`pv-plan${card.featured ? " pv-plan--featured" : ""}`}>
                {card.featured && <span className="pv-plan__badge">Most popular</span>}
                <div>
                  <div className="pv-plan__name">{card.name}</div>
                  <div className="pv-plan__tagline">{card.tagline}</div>
                </div>
                <div className="pv-plan__price">
                  <span className="pv-plan__amount">{card.price}</span>
                  <span className="pv-plan__per">{card.per}</span>
                </div>
                <div className="pv-plan__divider" />
                <ul className="pv-plan__features">
                  {card.features.map((feature) => (
                    <li key={feature.text} className={feature.muted ? "is-muted" : ""}>
                      <Icon name={feature.muted ? "lock" : "check"} size={16} />
                      <span>
                        {feature.text}
                        {feature.soon && (
                          <span className="pv-chip pv-chip--growth" style={{ marginLeft: 6, padding: "0 7px", fontSize: 10.5 }}>
                            Soon
                          </span>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
                <div className="pv-plan__action">
                  <s-button
                    type="button"
                    variant={card.featured ? "primary" : "secondary"}
                    inlineSize="fill"
                    disabled={current || undefined}
                    onClick={() => shopify.toast.show("Paid plans launch soon. During early access everything is unlocked.")}
                  >
                    {current ? "Your current plan" : card.key === "FREE" ? "Switch to Starter" : `Start ${TRIAL_DAYS}-day free trial`}
                  </s-button>
                  {!current && card.key !== "FREE" && <p className="pv-plan__soon">Billing opens soon. No charge today.</p>}
                </div>
              </div>
            );
          })}
        </div>
        <s-text color="subdued">
          Prices in USD, billed through Shopify every 30 days. Cancel any time from this page.
        </s-text>

        <s-section heading="Questions, answered">
          <div className="pv-faq">
            {QUESTIONS.map(({ q, a }) => (
              <details key={q}>
                <summary>{q}</summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </s-section>
      </div>
    </s-page>
  );
}
