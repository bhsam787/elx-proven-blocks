import { useEffect, useState } from "react";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { Form, Link, redirect, useLoaderData, useNavigation, useSearchParams } from "react-router";
import { authenticate } from "../shopify.server";
import { shopWithWidgets } from "../services/shop-data.server";
import { SAMPLE_STORE_LIST, sectionPreview, showcaseContext, storeParam } from "../services/preview.server";
import { createWidget, publishWidgets } from "../services/widgets.server";
import { findSection } from "../sections/catalog";
import { libraryEntries, pct, proofFor } from "../sections/proof";
import { ProofPanel, TierChip, TrendingChip } from "../sections/ui";
import { PreviewFrame } from "../components/PreviewFrame";
import { Icon } from "../components/Icon";

export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  const section = findSection(params.id ?? "");
  if (!section) throw new Response("Not found", { status: 404 });
  const { session } = await authenticate.admin(request);
  const shop = await shopWithWidgets(session.shop);
  const sampleStore = storeParam(new URL(request.url).searchParams.get("store"));
  const context = showcaseContext(sampleStore);
  const entry = libraryEntries().find((item) => item.id === section.id)!;
  const related = libraryEntries()
    .filter((item) => item.goal === section.goal && item.id !== section.id)
    .slice(0, 3)
    .map((item) => ({ id: item.id, name: item.name, tagline: item.tagline, lift: item.proof.medianLift }));
  return {
    section,
    trending: entry.trending,
    proof: proofFor(section.id),
    preview: await sectionPreview(section.id, context),
    widgets: shop.widgets
      .filter((widget) => widget.type === section.id)
      .map((widget) => ({ id: widget.id, name: widget.name, code: widget.code })),
    related,
    sampleStore,
    stores: SAMPLE_STORE_LIST,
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

export default function SectionDetail() {
  const { section, trending, proof, preview, widgets, related, sampleStore, stores } = useLoaderData<typeof loader>();
  const [params, setParams] = useSearchParams();
  useEffect(() => {
    if (params.get("store")) return;
    try {
      const remembered = localStorage.getItem("elx-proven:store");
      if (remembered === "beauty" || remembered === "home") setParams({ store: remembered }, { replace: true, preventScrollReset: true });
    } catch {
      // No storage.
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const navigation = useNavigation();
  const creating = navigation.state !== "idle" && navigation.formMethod === "POST";
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");

  return (
    <s-page heading={section.name} inlineSize="large">
      <s-link slot="breadcrumb-actions" href="/app/library">
        Section library
      </s-link>
      <div className="pv-stack">
        <div className="pv-detail">
          <div className="pv-stack" style={{ padding: 0, gap: 20 }}>
            <section className="pv-panel pv-intro">
              <div className="pv-chips">
                {trending && <TrendingChip />}
                <span className="pv-chip pv-chip--winner">
                  <Icon name="trophy" /> Won {proof.wins} A/B tests
                </span>
                <span className="pv-chip">{section.page}</span>
                <span className="pv-chip">{section.goal}</span>
                <TierChip tier={section.tier} />
              </div>
              <h2 className="pv-intro__title">{section.tagline}</h2>
              <p className="pv-intro__pitch">{section.pitch}</p>
              <div className="pv-hero__actions">
                <Form method="post">
                  <button type="submit" className="pv-btn pv-btn--primary" disabled={creating}>
                    <Icon name="wand" size={16} />
                    {creating ? "Creating…" : widgets.length ? "Create another one" : "Customize & add to my store"}
                  </button>
                </Form>
                {widgets[0] && (
                  <Link to={`/app/widgets/${widgets[0].id}`} className="pv-btn">
                    Edit “{widgets[0].name}”
                  </Link>
                )}
              </div>
            </section>

            <section className="pv-stage" aria-label="Preview">
              <div className="pv-stage__bar">
                <div className="pv-seg" role="group" aria-label="Preview size">
                  <button type="button" className={device === "desktop" ? "is-on" : ""} onClick={() => setDevice("desktop")}>
                    <Icon name="desktop" size={15} /> Desktop
                  </button>
                  <button type="button" className={device === "mobile" ? "is-on" : ""} onClick={() => setDevice("mobile")}>
                    <Icon name="phone" size={15} /> Mobile
                  </button>
                </div>
                <div className="pv-seg" role="group" aria-label="Sample store">
                  {stores.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className={sampleStore === item.id ? "is-on" : ""}
                      onClick={() => setParams(item.id === "fashion" ? {} : { store: item.id }, { preventScrollReset: true, replace: true })}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
                <span className="pv-stage__hint">
                  <i /> Sample store. See it with your own products in the editor
                </span>
              </div>
              {preview &&
                (device === "desktop" ? (
                  <div className="pv-browser">
                    <div className="pv-browser__bar">
                      <span className="pv-browser__dots">
                        <i />
                        <i />
                        <i />
                      </span>
                      <span className="pv-browser__url">your-store.com</span>
                    </div>
                    <PreviewFrame html={preview} width={1180} title={`${section.name} on desktop`} />
                  </div>
                ) : (
                  <div className="pv-phone">
                    <div className="pv-phone__screen">
                      <PreviewFrame html={preview} width={366} fit={false} title={`${section.name} on mobile`} />
                    </div>
                  </div>
                ))}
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
                  A selection, one per industry. Brand names are kept private.{" "}
                  <Link to={`/app/tests?section=${section.id}`} className="pv-link">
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
                <li>Click Customize: we set it up with proven defaults</li>
                {section.setup.slice(0, 1).map((step) => (
                  <li key={step}>{step} in the editor, with a live preview</li>
                ))}
                <li>Add it to your theme in one click and save</li>
              </ol>
              <Form method="post">
                <button type="submit" className="pv-btn pv-btn--dark pv-btn--block" disabled={creating}>
                  {creating ? "Creating…" : "Customize & add to my store"}
                </button>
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
                    <Link key={item.id} to={`/app/library/${item.id}`} className="pv-test" style={{ textDecoration: "none", color: "inherit" }}>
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
    </s-page>
  );
}
