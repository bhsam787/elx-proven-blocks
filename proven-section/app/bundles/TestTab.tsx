/**
 * A/B test of offers: variants that change tiers / deals / design / words,
 * a traffic split, an optional holdout, and the results in plain words.
 * Variants are edited in the Offer and Design tabs ("Editing: Variant B").
 */
import type { Bundle, BundleTest } from "../../packages/bundle-core/src/types";
import { PolarisField } from "../widgets/SettingsForm";
import { ProofNote } from "./fields";
import { newId, PATCH_LABEL } from "./lib";
import type { Change } from "./OfferTab";
import { MIN_ORDERS, MIN_VIEWS, byVariant, verdict, ZERO, type StatDay } from "./stats";

const EMPTY: BundleTest = { status: "off", variants: [], holdout: 0 };

export const testOf = (bundle: Bundle): BundleTest => bundle.test ?? EMPTY;
export const mainShare = (test: BundleTest) => Math.max(0, 100 - test.variants.reduce((sum, variant) => sum + variant.share, 0));

const LETTERS = "BCDEFG";

export function TestTab({ bundle, change, editing, onEdit, stats, loading, format, published }: {
  bundle: Bundle;
  change: Change;
  editing: string;
  onEdit: (variant: string) => void;
  stats: StatDay[] | null;
  loading: boolean;
  format: (minor: number) => string;
  published: boolean;
}) {
  const test = testOf(bundle);
  const setTest = (patch: Partial<BundleTest>, key: string) => change({ ...bundle, test: { ...test, ...patch } }, `test:${key}`);
  const running = test.status === "running";
  const addVariant = () => {
    const name = `Variant ${LETTERS[test.variants.length] ?? test.variants.length + 2}`;
    const count = test.variants.length + 2;
    const share = Math.floor(100 / count);
    const id = newId("v");
    setTest({ variants: [...test.variants.map((variant) => ({ ...variant, share })), { id, name, share, patch: {} }] }, "add");
    onEdit(id);
  };
  const results = stats ? byVariant(stats) : null;
  const main = results?.main ?? ZERO;
  const split = mainShare(test);

  return (
    <>
      <s-section heading="A/B test this offer" subheading="Show different offers to different shoppers and see which earns more per visitor.">
        <s-stack gap="base">
          <s-banner tone={running ? "success" : "info"}>
            {running
              ? `Running since ${test.startedAt ? new Date(test.startedAt).toLocaleDateString() : "publish"}. Changes to the offers reset nothing, but they make results harder to read.`
              : test.status === "ended"
                ? "This test has ended. Shoppers see the main offer only."
                : "Add a variant, change its tiers, deals, look or words in the other tabs, then start the test and publish."}
          </s-banner>
          <s-table>
            <s-table-header-row>
              <s-table-header listSlot="primary">Offer</s-table-header>
              <s-table-header listSlot="labeled" format="numeric">
                Traffic %
              </s-table-header>
              <s-table-header listSlot="labeled">Changes</s-table-header>
              <s-table-header listSlot="secondary">
                <span className="pm-visually-hidden">Actions</span>
              </s-table-header>
            </s-table-header-row>
            <s-table-body>
              <s-table-row>
                <s-table-cell>
                  <s-stack direction="inline" gap="small-200" alignItems="center">
                    <s-text type="strong">Main offer</s-text>
                    {editing === "main" && <s-badge tone="info">Editing main offer</s-badge>}
                  </s-stack>
                </s-table-cell>
                <s-table-cell>{split}%</s-table-cell>
                <s-table-cell>
                  <s-text color="subdued">The bundle as set up</s-text>
                </s-table-cell>
                <s-table-cell>
                  <s-button variant="tertiary" icon="edit" disabled={editing === "main" || undefined} onClick={() => onEdit("main")}>
                    Edit
                  </s-button>
                </s-table-cell>
              </s-table-row>
              {test.variants.map((variant) => {
                const changes = Object.keys(variant.patch);
                return (
                  <s-table-row key={variant.id}>
                    <s-table-cell>
                      <s-stack direction="inline" gap="small-200" alignItems="center">
                        <div className="pvb-vname">
                          <PolarisField
                            label="Variant name"
                            hideLabel
                            value={variant.name}
                            onValue={(name) => setTest({ variants: test.variants.map((other) => (other.id === variant.id ? { ...other, name } : other)) }, `name:${variant.id}`)}
                          />
                        </div>
                        {editing === variant.id && <s-badge tone="info">Editing {variant.name || "this variant"}</s-badge>}
                      </s-stack>
                    </s-table-cell>
                    <s-table-cell>
                      <div className="pvb-share">
                        <PolarisField
                          kind="number"
                          label="Traffic %"
                          hideLabel
                          min={1}
                          max={90}
                          value={String(variant.share)}
                          onValue={(raw) =>
                            setTest(
                              { variants: test.variants.map((other) => (other.id === variant.id ? { ...other, share: Math.max(1, Math.min(90, Math.round(Number(raw) || 1))) } : other)) },
                              `share:${variant.id}`,
                            )
                          }
                        />
                      </div>
                    </s-table-cell>
                    <s-table-cell>
                      <s-text color="subdued">{changes.length ? changes.map((key) => PATCH_LABEL[key as keyof typeof PATCH_LABEL] ?? key).join(", ") : "Nothing yet: edit it"}</s-text>
                    </s-table-cell>
                    <s-table-cell>
                      <s-stack direction="inline" gap="small-100" justifyContent="end">
                        <s-button variant="tertiary" icon="edit" disabled={editing === variant.id || undefined} onClick={() => onEdit(variant.id)}>
                          Edit
                        </s-button>
                        <s-button
                          variant="tertiary"
                          icon="delete"
                          accessibilityLabel={`Remove ${variant.name}`}
                          onClick={() => {
                            if (editing === variant.id) onEdit("main");
                            setTest({ variants: test.variants.filter((other) => other.id !== variant.id) }, "remove");
                          }}
                        />
                      </s-stack>
                    </s-table-cell>
                  </s-table-row>
                );
              })}
            </s-table-body>
          </s-table>
          {split < 10 && test.variants.length > 0 && <s-banner tone="warning">The main offer gets less than 10% of shoppers. Lower the variants&apos; traffic.</s-banner>}
          <s-stack direction="inline" gap="small-200">
            <s-button icon="plus" disabled={test.variants.length >= 3 || undefined} onClick={addVariant}>
              Add variant
            </s-button>
          </s-stack>
          <PolarisField
            kind="number"
            label="Holdout: shoppers who see no bundle (%)"
            min={0}
            max={50}
            value={String(test.holdout)}
            details="Compares the bundle with no bundle at all. 0 = off. 10–20% is enough."
            onValue={(raw) => setTest({ holdout: Math.max(0, Math.min(50, Math.round(Number(raw) || 0))) }, "holdout")}
          />
          <s-stack direction="inline" gap="small-200">
            {running ? (
              <s-button tone="critical" onClick={() => setTest({ status: "ended" }, "stop")}>
                Stop test
              </s-button>
            ) : (
              <s-button
                variant="primary"
                disabled={(test.variants.length === 0 && test.holdout === 0) || undefined}
                onClick={() => setTest({ status: "running", startedAt: new Date().toISOString() }, "start")}
              >
                {test.status === "ended" ? "Start a new run" : "Start test"}
              </s-button>
            )}
          </s-stack>
          {(running || test.status === "ended") && <s-text color="subdued">Save and publish to {running ? "start" : "stop"} it on your store.</s-text>}
          <ProofNote tone="caution">Each shopper keeps the same offer on every visit. Test one change at a time to know what made the difference.</ProofNote>
        </s-stack>
      </s-section>

      <s-section heading="Results" subheading="Last 30 days. Revenue per visitor = bundle revenue ÷ shoppers who saw the offer.">
        {loading && !stats ? (
          <s-text color="subdued">Loading results…</s-text>
        ) : !published ? (
          <s-text color="subdued">Results appear after you publish and shoppers see the bundle.</s-text>
        ) : !results || Object.keys(results).length === 0 ? (
          <s-text color="subdued">No visits yet.</s-text>
        ) : (
          <s-stack gap="base">
            <s-table>
              <s-table-header-row>
                <s-table-header listSlot="primary">Offer</s-table-header>
                <s-table-header listSlot="labeled" format="numeric">
                  Views
                </s-table-header>
                <s-table-header listSlot="labeled" format="numeric">
                  Orders
                </s-table-header>
                <s-table-header listSlot="labeled" format="numeric">
                  Order rate
                </s-table-header>
                <s-table-header listSlot="labeled" format="currency">
                  Revenue / visitor
                </s-table-header>
                <s-table-header listSlot="inline">Verdict</s-table-header>
              </s-table-header-row>
              <s-table-body>
                {[{ id: "main", name: "Main offer" }, ...test.variants, ...(results.holdout ? [{ id: "holdout", name: "No bundle (holdout)" }] : [])].map((row) => {
                  const data = results[row.id] ?? ZERO;
                  const say = row.id === "main" ? null : verdict(main, data, row.name);
                  return (
                    <s-table-row key={row.id}>
                      <s-table-cell>{row.name}</s-table-cell>
                      <s-table-cell>{data.views.toLocaleString("en-US")}</s-table-cell>
                      <s-table-cell>{data.orders.toLocaleString("en-US")}</s-table-cell>
                      <s-table-cell>{data.views ? `${((data.orders / data.views) * 100).toFixed(1)}%` : "–"}</s-table-cell>
                      <s-table-cell>{data.views ? format(Math.round(data.revenue / data.views)) : "–"}</s-table-cell>
                      <s-table-cell>{say ? <s-badge tone={say.tone}>{say.label}</s-badge> : <s-text color="subdued">Baseline</s-text>}</s-table-cell>
                    </s-table-row>
                  );
                })}
              </s-table-body>
            </s-table>
            {[...test.variants, ...(results.holdout ? [{ id: "holdout", name: "No bundle" }] : [])].map((row) => {
              const say = verdict(main, results[row.id] ?? ZERO, row.name);
              return (
                <s-paragraph key={row.id}>
                  <s-text type="strong">{row.name}:</s-text> {say.text}
                </s-paragraph>
              );
            })}
            <s-text color="subdued">
              We call a result only with {MIN_VIEWS}+ views per offer, {MIN_ORDERS}+ orders and 95% certainty.
            </s-text>
          </s-stack>
        )}
      </s-section>
    </>
  );
}
