import { Fragment, useState, type ReactNode } from "react";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { Form, redirect, useLoaderData, useNavigation } from "react-router";
import { authenticate } from "../shopify.server";
import { shopWithWidgets } from "../services/shop-data.server";
import { sectionPreview, showcaseContext } from "../services/preview.server";
import { createWidget, publishWidgets } from "../services/widgets.server";
import { findSection, isPopular } from "../sections/catalog";
import { pct, proofFor } from "../sections/proof";
import { researchFor } from "../sections/research";
import { ResearchPanel } from "../sections/popular-ui";
import { LevelChip, TierChip } from "../sections/ui";
import { DevicePreview } from "../components/DevicePreview";
import { ElxBotTip } from "../components/PageHero";

export const loader = async ({ request, params }: LoaderFunctionArgs) => {
  const section = findSection(params.id ?? "");
  const research = section ? researchFor(section.id) : null;
  if (!section || !research) throw new Response("Not found", { status: 404 });
  if (!isPopular(section)) throw redirect(`/app/library/${section.id}`);
  const { session } = await authenticate.admin(request);
  const shop = await shopWithWidgets(session.shop);
  const relatedSection = research.related
    ? findSection(research.related.id)
    : undefined;
  const relatedProof = relatedSection ? proofFor(relatedSection.id) : null;
  return {
    section,
    research,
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
        icon="wand"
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

/** A labelled row in a card: label on top, value below. */
function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <s-stack gap="small-300">
      <s-text color="subdued">{label}</s-text>
      <s-text>{children}</s-text>
    </s-stack>
  );
}

export default function PopularSection() {
  const { section, research, preview, widgets, related } =
    useLoaderData<typeof loader>();
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  const backed = research.level === "research";
  const isCount = /^\d[\d,.]*\+?$/.test(research.popularity.stat);

  return (
    <s-page heading={section.name} inlineSize="large">
      <s-link slot="breadcrumb-actions" href="/app/popular">
        Popular sections
      </s-link>
      <s-query-container>
        <s-grid
          gridTemplateColumns="@container (inline-size <= 960px) 1fr, 1.55fr 1fr"
          gap="base"
          alignItems="start"
        >
          <s-stack gap="base">
            <s-section accessibilityLabel="About this section">
              <s-stack gap="base">
                <s-stack direction="inline" gap="small-200" alignItems="center">
                  <LevelChip level={research.level} />
                  <s-badge>{section.page}</s-badge>
                  <s-badge>{section.goal}</s-badge>
                  <TierChip tier={section.tier} />
                </s-stack>
                <s-heading>{research.hook}</s-heading>
                <s-paragraph>{section.pitch}</s-paragraph>
                <s-stack direction="inline" gap="small-200">
                  <CreateButton
                    label={
                      widgets.length
                        ? "Create another one"
                        : "Customize & add to my store"
                    }
                  />
                  {widgets[0] && (
                    <s-button href={`/app/widgets/${widgets[0].id}`}>
                      Edit “{widgets[0].name}”
                    </s-button>
                  )}
                </s-stack>
                <div className="pv-ptip">
                  <ElxBotTip
                    pose={
                      backed
                        ? "celebrate"
                        : research.level === "insight"
                          ? "point"
                          : "think"
                    }
                    size={60}
                    tone="white"
                  >
                    {backed ? (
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
              </s-stack>
            </s-section>

            <s-section heading="Preview">
              <s-stack gap="base">
                <s-stack
                  direction="inline"
                  gap="base"
                  alignItems="center"
                  justifyContent="space-between"
                >
                  <s-button-group accessibilityLabel="Preview size">
                    {(["desktop", "mobile"] as const).map((item) => (
                      <s-press-button
                        key={item}
                        slot="secondary-actions"
                        icon={item}
                        pressed={device === item || undefined}
                        onClick={() => setDevice(item)}
                      >
                        {item === "desktop" ? "Desktop" : "Mobile"}
                      </s-press-button>
                    ))}
                  </s-button-group>
                  <s-text color="subdued">
                    Demo store: click around. Every setting can be changed in
                    the editor
                  </s-text>
                </s-stack>
                {preview && (
                  <DevicePreview
                    html={preview}
                    device={device}
                    title={section.name}
                  />
                )}
              </s-stack>
            </s-section>

            <s-section heading="Why merchants add it">
              <s-stack gap="base">
                <Fact label="The idea">
                  <s-text type="strong">{section.principle}.</s-text>{" "}
                  {section.why}
                </Fact>
                <s-divider />
                <Fact label="Where it goes">{section.placement}</Fact>
              </s-stack>
            </s-section>

            <s-section heading="Make it work">
              <s-stack gap="base">
                <s-text color="subdued">
                  What the research says to get right. The defaults already
                  follow it.
                </s-text>
                <s-stack gap="small">
                  {research.tips.map((tip) => (
                    <s-grid
                      key={tip}
                      gridTemplateColumns="auto minmax(0, 1fr)"
                      gap="small-200"
                      alignItems="start"
                    >
                      <s-icon type="check" tone="success" size="small" />
                      <s-text>{tip}</s-text>
                    </s-grid>
                  ))}
                </s-stack>
              </s-stack>
            </s-section>
          </s-stack>

          <s-stack gap="base">
            <ResearchPanel research={research} />

            <s-section heading="Popularity">
              <s-stack gap="small-200">
                <s-grid
                  gridTemplateColumns="auto 1fr"
                  gap="small-200"
                  alignItems="start"
                >
                  <s-icon type="chart-popular" color="subdued" />
                  <s-text>
                    <s-text type="strong">{research.popularity.stat}</s-text>{" "}
                    {research.popularity.label}
                  </s-text>
                </s-grid>
                <s-text color="subdued">
                  {isCount ? "Install counts" : "This"} show how popular the
                  idea is with merchants, not that it lifts sales. The evidence
                  is under “What the research says”.
                </s-text>
              </s-stack>
            </s-section>

            {related && (
              <s-section heading="Want it proven?">
                <s-stack gap="base">
                  <s-text color="subdued">{related.line}</s-text>
                  <s-clickable
                    href={`/app/library/${related.id}`}
                    border="base"
                    borderRadius="base"
                    padding="base"
                  >
                    <s-grid
                      gridTemplateColumns="minmax(0, 1fr) auto"
                      gap="base"
                      alignItems="center"
                    >
                      <s-stack gap="small-300">
                        <s-text type="strong">{related.name}</s-text>
                        <s-stack
                          direction="inline"
                          gap="small-300"
                          alignItems="center"
                        >
                          <s-icon type="reward" color="subdued" size="small" />
                          <s-text color="subdued">
                            Won {related.wins} A/B tests
                          </s-text>
                        </s-stack>
                      </s-stack>
                      {related.lift != null && related.lift > 0 && (
                        <s-badge tone="success">{pct(related.lift)}</s-badge>
                      )}
                    </s-grid>
                  </s-clickable>
                </s-stack>
              </s-section>
            )}

            <s-section heading="Live in three steps">
              <s-stack gap="base">
                <s-ordered-list>
                  <s-list-item>
                    Click Customize: we set it up with research-minded defaults
                  </s-list-item>
                  {section.setup.slice(0, 1).map((step) => (
                    <Fragment key={step}>
                      <s-list-item>
                        {step} in the editor, with a live preview
                      </s-list-item>
                    </Fragment>
                  ))}
                  <s-list-item>
                    Click Add to theme: we copy its ID, you paste it into the
                    ELX Proven Section block and save
                  </s-list-item>
                </s-ordered-list>
                <CreateButton label="Customize & add to my store" fill />
              </s-stack>
            </s-section>
          </s-stack>
        </s-grid>
      </s-query-container>
    </s-page>
  );
}
