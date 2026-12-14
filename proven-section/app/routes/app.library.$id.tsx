import { useState } from "react";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { Form, redirect, useLoaderData, useNavigation } from "react-router";
import { authenticate } from "../shopify.server";
import { shopWithWidgets } from "../services/shop-data.server";
import { sectionPreview, showcaseContext } from "../services/preview.server";
import { createWidget, publishWidgets } from "../services/widgets.server";
import { findSection, isPopular } from "../sections/catalog";
import { isEarlyEvidence, libraryEntries, pct, proofFor } from "../sections/proof";
import { EarlyEvidenceChip, ProofPanel, TierChip, TrendingChip } from "../sections/ui";
import { DevicePreview } from "../components/DevicePreview";
import { ElxBotTip } from "../components/PageHero";

export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  const section = findSection(params.id ?? "");
  if (!section) throw new Response("Not found", { status: 404 });
  if (isPopular(section)) throw redirect(`/app/popular/${section.id}`);
  const { session } = await authenticate.admin(request);
  const shop = await shopWithWidgets(session.shop);
  const context = showcaseContext();
  const entry = libraryEntries().find((item) => item.id === section.id)!;
  const related = libraryEntries()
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
    proof: proofFor(section.id),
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
  const { section, trending, proof, preview, widgets, related } = useLoaderData<typeof loader>();
  const navigation = useNavigation();
  const creating = navigation.state !== "idle" && navigation.formMethod === "POST";
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  const early = isEarlyEvidence(proof);

  const submitForm = (event: Event) => (event.currentTarget as HTMLElement).closest("form")?.requestSubmit();

  return (
    <s-page heading={section.name}>
      <s-link slot="breadcrumb-actions" href="/app/library">
        Section library
      </s-link>

      <s-section accessibilityLabel="About this section">
        <s-stack gap="base">
          <s-stack direction="inline" gap="small-200" alignItems="center">
            {trending && <TrendingChip />}
            <s-badge tone="success" icon="reward">{`Won ${proof.wins} A/B tests`}</s-badge>
            <s-badge>{section.page}</s-badge>
            <s-badge>{section.goal}</s-badge>
            <TierChip tier={section.tier} />
            <EarlyEvidenceChip proof={proof} />
          </s-stack>
          <s-stack gap="small-200">
            <s-heading>{section.tagline}</s-heading>
            <s-paragraph>{section.pitch}</s-paragraph>
          </s-stack>
          <s-stack direction="inline" gap="small-200" alignItems="center">
            <Form method="post">
              <s-button variant="primary" icon="wand" loading={creating || undefined} onClick={submitForm}>
                {widgets.length ? "Create another one" : "Customize & add to my store"}
              </s-button>
            </Form>
            {widgets[0] && <s-button href={`/app/widgets/${widgets[0].id}`}>Edit “{widgets[0].name}”</s-button>}
          </s-stack>
          <div className="pv-libtip">
            <ElxBotTip
              tone="white"
              pose={early ? "think" : proof.medianLift && proof.medianLift > 0.03 ? "celebrate" : "point"}
              size={60}
            >
              {early ? (
                <>
                  Honest note: this one has{" "}
                  <strong>
                    {proof.wins} winning test{proof.wins === 1 ? "" : "s"}
                  </strong>{" "}
                  so far. Early, but the idea behind it keeps winning elsewhere. Try it and watch it in Analytics.
                </>
              ) : (
                <>
                  This one won <strong>{proof.wins} tests</strong> for <strong>{proof.brands} brands</strong>
                  {proof.medianLift != null && proof.medianLift > 0 ? (
                    <>
                      , with a typical revenue lift of <strong>{pct(proof.medianLift)}</strong>
                    </>
                  ) : null}
                  . Click around the demo below, it works like a real store!
                </>
              )}
            </ElxBotTip>
          </div>
        </s-stack>
      </s-section>

      <s-section
        heading="Preview"
        subheading="Demo store: click around, pick a size, add to cart. See it with your own products in the editor."
      >
        <s-stack gap="base">
          <s-button-group gap="none" accessibilityLabel="Preview size">
            <s-press-button
              slot="secondary-actions"
              icon="desktop"
              pressed={device === "desktop"}
              onClick={() => setDevice("desktop")}
            >
              Desktop
            </s-press-button>
            <s-press-button
              slot="secondary-actions"
              icon="mobile"
              pressed={device === "mobile"}
              onClick={() => setDevice("mobile")}
            >
              Mobile
            </s-press-button>
          </s-button-group>
          <div className="pv-libpreview">
            {preview && <DevicePreview html={preview} device={device} title={section.name} />}
          </div>
        </s-stack>
      </s-section>

      <s-section heading="Why it works">
        <s-stack gap="base">
          <s-query-container>
            <s-grid gridTemplateColumns="@container (inline-size <= 560px) 1fr, 1fr 1fr" gap="base">
              <s-stack gap="small-300">
                <s-text color="subdued">The psychology</s-text>
                <s-paragraph>
                  <s-text type="strong">{section.principle}.</s-text> {section.why}
                </s-paragraph>
              </s-stack>
              <s-stack gap="small-300">
                <s-text color="subdued">Where it goes</s-text>
                <s-paragraph>{section.placement}</s-paragraph>
              </s-stack>
            </s-grid>
          </s-query-container>
          {proof.hypotheses.length > 0 && (
            <>
              <s-divider />
              <s-stack gap="small-300">
                <s-heading>From our test log</s-heading>
                <s-text color="subdued">The hypotheses we tested. Each one won.</s-text>
              </s-stack>
              <s-stack gap="small-200">
                {proof.hypotheses.map((text) => (
                  <s-box key={text} padding="small-200 base" background="subdued" borderRadius="base">
                    <s-paragraph>{text}</s-paragraph>
                  </s-box>
                ))}
              </s-stack>
            </>
          )}
        </s-stack>
      </s-section>

      {proof.examples.length > 0 && (
        <s-section
          heading="Winning tests behind it"
          subheading="A selection, one per industry. Brand names are kept private."
        >
          <s-button slot="secondary-actions" href={`/app/tests?section=${section.id}`}>
            See all {proof.wins}
          </s-button>
          <s-stack gap="small-200">
            {proof.examples.map((test, index) => (
              <s-stack key={test.title + test.industry} gap="small-200">
                {index > 0 && <s-divider />}
                <s-grid gridTemplateColumns="1fr auto" gap="base" alignItems="center">
                  <s-stack gap="none">
                    <s-text type="strong">{test.title}</s-text>
                    <s-text color="subdued">
                      {test.industry} brand · {test.device}
                      {test.days ? ` · ran ${test.days} days` : ""}
                      {test.year ? ` · ${test.year}` : ""}
                    </s-text>
                  </s-stack>
                  <s-badge tone={test.lift < 0 ? "critical" : "success"}>{pct(test.lift)}</s-badge>
                </s-grid>
              </s-stack>
            ))}
          </s-stack>
        </s-section>
      )}

      <ProofPanel proof={proof} slot="aside" />
      <s-section slot="aside" heading="Live in three steps">
        <s-stack gap="base">
          <s-ordered-list>
            <s-list-item>Click Customize: we set it up with proven defaults</s-list-item>
            {section.setup.slice(0, 1).map((step) => (
              <s-list-item key={step}>{step} in the editor, with a live preview</s-list-item>
            ))}
            <s-list-item>
              Click Add to theme: we copy its ID, you paste it into the ELX Proven Section block and save
            </s-list-item>
          </s-ordered-list>
          <Form method="post">
            <s-button variant="primary" inlineSize="fill" loading={creating || undefined} onClick={submitForm}>
              Customize & add to my store
            </s-button>
          </Form>
        </s-stack>
      </s-section>
      {proof.industries.length > 0 && (
        <s-section slot="aside" heading="Won in these industries">
          <s-stack direction="inline" gap="small-200">
            {proof.industries.map((industry) => (
              <s-badge key={industry}>{industry}</s-badge>
            ))}
          </s-stack>
        </s-section>
      )}
      {related.length > 0 && (
        <s-section slot="aside" heading="Pairs well with">
          <s-stack gap="small-200">
            {related.map((item, index) => (
              <s-stack key={item.id} gap="small-200">
                {index > 0 && <s-divider />}
                <s-grid gridTemplateColumns="1fr auto" gap="base" alignItems="center">
                  <s-stack gap="none">
                    <s-link href={`/app/library/${item.id}`}>{item.name}</s-link>
                    <s-text color="subdued">{item.tagline}</s-text>
                  </s-stack>
                  <s-badge tone={item.lift != null && item.lift < 0 ? "critical" : "success"}>{pct(item.lift)}</s-badge>
                </s-grid>
              </s-stack>
            ))}
          </s-stack>
        </s-section>
      )}
    </s-page>
  );
}
