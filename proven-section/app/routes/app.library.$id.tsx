/* Single section page: the classic (pre-Polaris) layout from the `old-main` branch, restored 2026-12-19 at the user's request. */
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
import { findSection, goalLabel, isPopular, isRetired } from "../sections/catalog";
import { pagesText } from "../sections/pages";
import {
  isEarlyEvidence,
  pct,
} from "../sections/proof";
import { loadProof } from "../services/store-proof.server";
import {
  ClassicEarlyEvidenceChip as EarlyEvidenceChip,
  ClassicProofPanel as ProofPanel,
  ClassicTierChip as TierChip,
  ClassicTrendingChip as TrendingChip,
} from "../sections/ui-classic";
import { DevicePreview } from "../components/DevicePreview";
import { Icon } from "../components/Icon";
import { ElxBotTip } from "../components/PageHero";

export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  const section = findSection(params.id ?? "");
  if (!section) throw new Response("Not found", { status: 404 });
  if (isPopular(section)) throw redirect(`/app/popular/${section.id}`);
  // Retired (Bundle picker): Bundles replaces it, so its old page goes there.
  if (isRetired(section.id)) throw redirect("/app/bundles");
  const { session } = await authenticate.admin(request);
  const [shop, proven] = await Promise.all([shopWithWidgets(session.shop), loadProof()]);
  const context = showcaseContext();
  const entries = proven.libraryEntries();
  const entry = entries.find((item) => item.id === section.id)!;
  const related = entries
    .filter((item) => item.goal === section.goal && item.id !== section.id)
    .slice(0, 3)
    .map((item) => ({
      id: item.id,
      name: item.name,
      tagline: item.tagline,
      lift: item.proof.medianLift,
    }));
  return {
    section,
    trending: entry.trending,
    proof: entry.proof,
    preview: await sectionPreview(section.id, context, { interactive: true }),
    widgets: shop.widgets
      .filter((widget) => widget.type === section.id)
      .map((widget) => ({
        id: widget.id,
        name: widget.name,
        code: widget.code,
      })),
    related,
  };
};

export const action = async ({ request, params }: ActionFunctionArgs) => {
  const section = findSection(params.id ?? "");
  if (!section) throw new Response("Not found", { status: 404 });
  if (isRetired(section.id)) throw redirect("/app/bundles");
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

export default function SectionDetail() {
  const { section, trending, proof, preview, related } =
    useLoaderData<typeof loader>();
  const navigation = useNavigation();
  const creating =
    navigation.state !== "idle" && navigation.formMethod === "POST";
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  const early = isEarlyEvidence(proof);

  return (
    <s-page heading={section.name} inlineSize="large">
      <s-link slot="breadcrumb-actions" href="/app/library">
        Section library
      </s-link>
      <div className="pv-classic">
        <div className="pv-stack">
          <div className="pv-detail">
            <div className="pv-stack" style={{ padding: 0, gap: 20 }}>
              <section className="pv-panel pv-intro">
                <div className="pv-chips">
                  {trending && <TrendingChip />}
                  <span className="pv-chip pv-chip--winner">
                    <Icon name="trophy" /> Won {proof.wins} A/B tests
                  </span>
                  <span className="pv-chip">{pagesText(section)}</span>
                  <span className="pv-chip">{goalLabel(section.goal)}</span>
                  <TierChip tier={section.tier} />
                  <EarlyEvidenceChip proof={proof} />
                </div>
                <h2 className="pv-intro__title">{section.tagline}</h2>
                <p className="pv-intro__pitch">{section.pitch}</p>
                <div className="pv-hero__actions">
                  <Form method="post">
                    <s-button
                      variant="primary"
                      icon="wand"
                      loading={creating || undefined}
                      onClick={(event) =>
                        (event.currentTarget as HTMLElement)
                          .closest("form")
                          ?.requestSubmit()
                      }
                    >
                      Add to my store
                    </s-button>
                  </Form>
                </div>
                <div className="pv-intro__bot">
                  <ElxBotTip
                    pose={
                      early
                        ? "think"
                        : proof.medianLift && proof.medianLift > 0.03
                          ? "celebrate"
                          : "point"
                    }
                    size={60}
                  >
                    {early ? (
                      <>
                        Honest note: this one has{" "}
                        <strong>
                          {proof.wins} winning test{proof.wins === 1 ? "" : "s"}
                        </strong>{" "}
                        so far. Early, but the idea behind it keeps winning
                        elsewhere. Try it and watch it in Analytics.
                      </>
                    ) : (
                      <>
                        This one won <strong>{proof.wins} tests</strong> for{" "}
                        <strong>{proof.brands} brands</strong>
                        {proof.medianLift != null && proof.medianLift > 0 ? (
                          <>
                            , with a typical revenue lift of{" "}
                            <strong>{pct(proof.medianLift)}</strong>
                          </>
                        ) : null}
                        . Click around the demo below, it works like a real
                        store!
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
                    <i /> Demo store: click around, pick a size, add to cart.
                    See it with your own products in the editor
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
                <h2 className="pv-panel__title">Why it works</h2>
                <div className="pv-facts">
                  <div className="pv-fact">
                    <span className="pv-fact__label">The psychology</span>
                    <span className="pv-fact__value">
                      <strong>{section.principle}.</strong> {section.why}
                    </span>
                  </div>
                  <div className="pv-fact">
                    <span className="pv-fact__label">Where it goes</span>
                    <span className="pv-fact__value">{section.placement}</span>
                  </div>
                </div>
                {proof.hypotheses.length > 0 && (
                  <>
                    <h3 className="pv-panel__title" style={{ fontSize: 14 }}>
                      From our test log
                    </h3>
                    <p className="pv-panel__sub" style={{ marginTop: -10 }}>
                      The hypotheses we tested. Each one won.
                    </p>
                    {proof.hypotheses.map((text) => (
                      <blockquote key={text} className="pv-quote">
                        {text}
                      </blockquote>
                    ))}
                  </>
                )}
              </section>

              {proof.examples.length > 0 && (
                <section className="pv-panel">
                  <h2 className="pv-panel__title">Winning tests behind it</h2>
                  <p className="pv-panel__sub">
                    {proof.storeWins
                      ? `A selection of our own tests, one per industry. ${proof.storeWins} more ${proof.storeWins === 1 ? "win comes" : "wins come"} from stores using this app.`
                      : "A selection, one per industry."}{" "}
                    Brand names are kept private.{" "}
                    <Link
                      to={`/app/tests?section=${section.id}`}
                      className="pv-link"
                    >
                      See all {proof.wins}
                    </Link>
                  </p>
                  <div className="pv-tests">
                    {proof.examples.map((test) => (
                      <div key={test.title + test.industry} className="pv-test">
                        <div>
                          <div className="pv-test__title">{test.title}</div>
                          <div className="pv-test__meta">
                            {test.industry} brand · {test.device}
                            {test.days ? ` · ran ${test.days} days` : ""}
                            {test.year ? ` · ${test.year}` : ""}
                          </div>
                        </div>
                        <span className="pv-test__lift">{pct(test.lift)}</span>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </div>

            <aside className="pv-detail__side">
              <ProofPanel proof={proof} />
              <section className="pv-panel">
                <h2 className="pv-panel__title">Live in three steps</h2>
                <ol className="pv-steps">
                  <li>Click Add to my store: we fill it in with proven defaults</li>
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
                <Form method="post">
                  <s-button
                    variant="primary"
                    inlineSize="fill"
                    loading={creating || undefined}
                    onClick={(event) =>
                      (event.currentTarget as HTMLElement)
                        .closest("form")
                        ?.requestSubmit()
                    }
                  >
                    Add to my store
                  </s-button>
                </Form>
              </section>
              {proof.industries.length > 0 && (
                <section className="pv-panel">
                  <h2 className="pv-panel__title">Won in these industries</h2>
                  <div className="pv-chips">
                    {proof.industries.map((industry) => (
                      <span key={industry} className="pv-chip">
                        {industry}
                      </span>
                    ))}
                  </div>
                </section>
              )}
              {related.length > 0 && (
                <section className="pv-panel">
                  <h2 className="pv-panel__title">Pairs well with</h2>
                  <div className="pv-tests">
                    {related.map((item) => (
                      <Link
                        key={item.id}
                        to={`/app/library/${item.id}`}
                        className="pv-test"
                        style={{ textDecoration: "none", color: "inherit" }}
                      >
                        <div>
                          <div className="pv-test__title">{item.name}</div>
                          <div className="pv-test__meta">{item.tagline}</div>
                        </div>
                        <span className="pv-test__lift">{pct(item.lift)}</span>
                      </Link>
                    ))}
                  </div>
                </section>
              )}
            </aside>
          </div>
        </div>
      </div>
    </s-page>
  );
}
