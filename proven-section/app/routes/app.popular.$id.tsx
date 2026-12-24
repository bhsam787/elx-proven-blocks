/* Popular section page: the old-main layout, restored 2026-12-19 at the user's request, with today's CTAs (one "Add to my store"). */
import { useState } from "react";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import {
  Form,
  Link,
  redirect,
  useLoaderData,
  useNavigation,
} from "react-router";
import { authenticate } from "../shopify.server";
import { shopWithWidgets } from "../services/shop-data.server";
import { sectionPreview, showcaseContext } from "../services/preview.server";
import { createWidget, publishWidgets } from "../services/widgets.server";
import { findSection, goalLabel, isPopular } from "../sections/catalog";
import { pagesText } from "../sections/pages";
import { pct } from "../sections/proof";
import { loadProof } from "../services/store-proof.server";
import { researchFor, storeWinsText } from "../sections/research";
import {
  ClassicLevelChip as LevelChip,
  ClassicResearchPanel as ResearchPanel,
  ClassicTierChip as TierChip,
} from "../sections/ui-classic";
import { DevicePreview } from "../components/DevicePreview";
import { Icon } from "../components/Icon";
import { ElxBotTip } from "../components/PageHero";

export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  const section = findSection(params.id ?? "");
  const research = section ? researchFor(section.id) : null;
  if (!section || !research) throw new Response("Not found", { status: 404 });
  if (!isPopular(section)) throw redirect(`/app/library/${section.id}`);
  const { session } = await authenticate.admin(request);
  const [shop, proven] = await Promise.all([shopWithWidgets(session.shop), loadProof()]);
  const relatedSection = research.related
    ? findSection(research.related.id)
    : undefined;
  const relatedProof = relatedSection ? proven.proofFor(relatedSection.id) : null;
  return {
    section,
    research,
    storeWins: proven.proofFor(section.id).storeWins ?? 0,
    preview: await sectionPreview(section.id, showcaseContext(), {
      interactive: true,
    }),
    widgets: shop.widgets
      .filter((widget) => widget.type === section.id)
      .map((widget) => ({ id: widget.id, name: widget.name })),
    related:
      relatedSection && relatedProof && research.related
        ? {
            id: relatedSection.id,
            name: relatedSection.name,
            line: research.related.line,
            wins: relatedProof.wins,
            lift: relatedProof.medianLift,
          }
        : null,
  };
};

export const action = async ({ request, params }: ActionFunctionArgs) => {
  const section = findSection(params.id ?? "");
  if (!section) throw new Response("Not found", { status: 404 });
  const { admin, session } = await authenticate.admin(request);
  const shop = await shopWithWidgets(session.shop);
  const widget = await createWidget(shop.id, section.id);
  try {
    await publishWidgets(admin, shop.id);
  } catch (error) {
    // The editor saves again; the widget itself is safe in the database.
    console.error(`Publish after create failed for ${session.shop}`, error);
  }
  return redirect(`/app/widgets/${widget.id}?new=1`);
};

function CreateButton({ label, fill }: { label: string; fill?: boolean }) {
  const navigation = useNavigation();
  const creating =
    navigation.state !== "idle" && navigation.formMethod === "POST";
  return (
    <Form method="post">
      <s-button
        variant="primary"
        icon={fill ? undefined : "wand"}
        inlineSize={fill ? "fill" : undefined}
        loading={creating || undefined}
        onClick={(event) =>
          (event.currentTarget as HTMLElement).closest("form")?.requestSubmit()
        }
      >
        {label}
      </s-button>
    </Form>
  );
}

export default function PopularSection() {
  const { section, research, storeWins, preview, related } =
    useLoaderData<typeof loader>();
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  const backed = research.level === "research";

  return (
    <s-page heading={section.name} inlineSize="large">
      <s-link slot="breadcrumb-actions" href="/app/popular">
        Popular sections
      </s-link>
      <div className="pv-classic">
        <div className="pv-stack">
          <div className="pv-detail">
            <div className="pv-stack" style={{ padding: 0, gap: 20 }}>
              <section className="pv-panel pv-intro">
                <div className="pv-chips">
                  <LevelChip level={research.level} won={storeWins > 0} />
                  <span className="pv-chip pv-chip--hot">
                    <Icon name="fire" /> {research.popularity.stat} adds
                  </span>
                  <span className="pv-chip">{pagesText(section)}</span>
                  <span className="pv-chip">{goalLabel(section.goal)}</span>
                  <TierChip tier={section.tier} />
                </div>
                <h2 className="pv-intro__title">{research.hook}</h2>
                <p className="pv-intro__pitch">{section.pitch}</p>
                <div className="pv-hero__actions">
                  <CreateButton label="Add to my store" />
                </div>
                <div className="pv-intro__bot">
                  <ElxBotTip
                    pose={
                      backed
                        ? "celebrate"
                        : research.level === "insight"
                          ? "point"
                          : "think"
                    }
                    size={60}
                  >
                    {storeWins > 0 ? (
                      <>
                        This one <strong>{storeWinsText(storeWins)}</strong>.
                        Not one of our own tests, and still early: test it on
                        your store too.
                      </>
                    ) : backed ? (
                      <>
                        Merchants love this one, and{" "}
                        <strong>independent research backs the idea</strong>.
                        Sources are listed on this page. Try it, then watch it
                        in Analytics.
                      </>
                    ) : research.level === "insight" ? (
                      <>
                        A merchant favourite with{" "}
                        <strong>some research pointing the same way</strong>. I
                        set it up the way that research suggests.
                      </>
                    ) : (
                      <>
                        Honest note: this is a <strong>popular pick</strong>,
                        not a proven one. I built it to avoid the known
                        mistakes, and Analytics will show you how it does on
                        your store.
                      </>
                    )}
                  </ElxBotTip>
                </div>
              </section>

              <section className="pv-stage" aria-label="Preview">
                <div className="pv-stage__bar">
                  <div
                    className="pv-seg"
                    role="group"
                    aria-label="Preview size"
                  >
                    <button
                      type="button"
                      className={device === "desktop" ? "is-on" : ""}
                      onClick={() => setDevice("desktop")}
                    >
                      <Icon name="desktop" size={15} /> Desktop
                    </button>
                    <button
                      type="button"
                      className={device === "mobile" ? "is-on" : ""}
                      onClick={() => setDevice("mobile")}
                    >
                      <Icon name="phone" size={15} /> Mobile
                    </button>
                  </div>
                  <span className="pv-stage__hint">
                    <i /> Demo store: click around. Every setting can be changed
                    in the editor
                  </span>
                </div>
                {preview && (
                  <DevicePreview
                    html={preview}
                    device={device}
                    title={section.name}
                  />
                )}
              </section>

              <section className="pv-panel">
                <h2 className="pv-panel__title">Why merchants add it</h2>
                <div className="pv-ppop">
                  <b>{research.popularity.stat}</b>
                  <span>{research.popularity.label}</span>
                </div>
                <div className="pv-facts">
                  <div className="pv-fact">
                    <span className="pv-fact__label">The idea</span>
                    <span className="pv-fact__value">
                      <strong>{section.principle}.</strong> {section.why}
                    </span>
                  </div>
                  <div className="pv-fact">
                    <span className="pv-fact__label">Where it goes</span>
                    <span className="pv-fact__value">{section.placement}</span>
                  </div>
                </div>
              </section>

              <section className="pv-panel">
                <h2 className="pv-panel__title">Make it work</h2>
                <p className="pv-panel__sub">
                  What the research says to get right. The defaults already
                  follow it.
                </p>
                <ul className="pv-ptips">
                  {research.tips.map((tip) => (
                    <li key={tip}>
                      <Icon name="check" size={14} /> {tip}
                    </li>
                  ))}
                </ul>
              </section>
            </div>

            <aside className="pv-detail__side">
              <ResearchPanel research={research} won={storeWins > 0} />
              {related && (
                <section className="pv-panel pv-prelated">
                  <h2 className="pv-panel__title">Want it proven?</h2>
                  <p className="pv-panel__sub">{related.line}</p>
                  <Link
                    to={`/app/library/${related.id}`}
                    className="pv-test"
                    style={{ textDecoration: "none", color: "inherit" }}
                  >
                    <div>
                      <div className="pv-test__title">{related.name}</div>
                      <div className="pv-test__meta">
                        <Icon name="trophy" size={12} /> Won {related.wins} A/B
                        tests
                      </div>
                    </div>
                    {related.lift != null && related.lift > 0 && (
                      <span className="pv-test__lift">{pct(related.lift)}</span>
                    )}
                  </Link>
                </section>
              )}
              <section className="pv-panel">
                <h2 className="pv-panel__title">Live in three steps</h2>
                <ol className="pv-steps">
                  <li>
                    Click Add to my store: we fill it in with research-minded
                    defaults
                  </li>
                  {section.setup.slice(0, 1).map((step) => (
                    <li key={step}>
                      {step} in the editor, with a live preview
                    </li>
                  ))}
                  <li>
                    Click Add to theme: we copy its ID, you paste it into the
                    ELX Proven Section block and save
                  </li>
                </ol>
                <CreateButton label="Add to my store" fill />
              </section>
            </aside>
          </div>
        </div>
      </div>
    </s-page>
  );
}
