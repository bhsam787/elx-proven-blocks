/**
 * A/B test of offers as a step-by-step guide: make a second version, change
 * one thing in it, split the shoppers, start. Then the results in plain words.
 * Variants are edited in the Offer and Design tabs ("Editing Variant B").
 */
import type { CSSProperties } from "react";
import type { Bundle, BundleTest } from "../../packages/bundle-core/src/types";
import { Step, Steps, stepStates } from "../components/Steps";
import { PolarisField } from "../widgets/SettingsForm";
import { newId, PATCH_LABEL } from "./lib";
import type { Change } from "./OfferTab";
import { MIN_ORDERS, MIN_VIEWS, byVariant, verdict, ZERO, type StatDay } from "./stats";

const EMPTY: BundleTest = { status: "off", variants: [], holdout: 0 };

export const testOf = (bundle: Bundle): BundleTest => bundle.test ?? EMPTY;
const usedShare = (test: BundleTest) => test.holdout + test.variants.reduce((sum, variant) => sum + variant.share, 0);
/** What's left for the main offer: the variants and the "no bundle" group come first (as on the storefront). */
const mainShare = (test: BundleTest) => Math.max(0, 100 - usedShare(test));

const LETTERS = "BCDEFG";
/** One colour per version, the same in the list and the traffic bar. */
const COLORS = ["#303030", "#2c8ae8", "#8051ff", "#29845a"];
const HOLDOUT_COLOR = "#b5b5b5";
const tint = (color: string) => ({ "--v": color }) as CSSProperties;

export function TestTab({ bundle, change, editing, onEdit, onGo, onRun, busy, problems, live, liveTest, stats, loading, format, published }: {
  bundle: Bundle;
  change: Change;
  editing: string;
  /** Shows and edits this version ("main" or a variant id). */
  onEdit: (variant: string) => void;
  /** Opens a tab (to change the version being edited). */
  onGo: (tab: "offer" | "design") => void;
  /** Saves and publishes the bundle with this test. */
  onRun: (next: Bundle) => void;
  busy: boolean;
  /** What still keeps the bundle from being published. */
  problems: string[];
  live: boolean;
  /** The published bundle is running this test. */
  liveTest: boolean;
  stats: StatDay[] | null;
  loading: boolean;
  format: (minor: number) => string;
  published: boolean;
}) {
  const test = testOf(bundle);
  const withTest = (patch: Partial<BundleTest>): Bundle => ({ ...bundle, test: { ...test, ...patch } });
  const setTest = (patch: Partial<BundleTest>, key: string) => change(withTest(patch), `test:${key}`);
  const running = test.status === "running" && liveTest;
  const addVariant = () => {
    const taken = new Set(test.variants.map((variant) => variant.name));
    const letter = [...LETTERS].find((one) => !taken.has(`Variant ${one}`)) ?? String(test.variants.length + 2);
    const share = Math.floor((100 - test.holdout) / (test.variants.length + 2));
    const id = newId("v");
    setTest({ variants: [...test.variants.map((variant) => ({ ...variant, share })), { id, name: `Variant ${letter}`, share, patch: {} }] }, "add");
    onEdit(id);
  };
  const splitEvenly = () => {
    const share = Math.floor((100 - test.holdout) / (test.variants.length + 1));
    setTest({ variants: test.variants.map((variant) => ({ ...variant, share })) }, "even");
  };
  const results = stats ? byVariant(stats) : null;
  const main = results?.main ?? ZERO;
  const split = mainShare(test);
  const over = usedShare(test) > 100;

  const versions = [
    { id: "main", name: "Main offer", letter: "A", color: COLORS[0], share: split },
    ...test.variants.map((variant, index) => ({
      id: variant.id,
      name: variant.name || `Variant ${LETTERS[index]}`,
      letter: LETTERS[index] ?? "?",
      color: COLORS[index + 1] ?? COLORS[3],
      share: variant.share,
    })),
  ];
  const groups = [...versions, ...(test.holdout ? [{ id: "holdout", name: "No bundle", letter: "–", color: HOLDOUT_COLOR, share: test.holdout }] : [])];
  const changesOf = (variant: BundleTest["variants"][number]) => Object.keys(variant.patch).map((key) => PATCH_LABEL[key as keyof typeof PATCH_LABEL] ?? key);
  const same = test.variants.filter((variant) => !changesOf(variant).length);

  const hasGroups = test.variants.length > 0 || test.holdout > 0;
  const changed = hasGroups && same.length === 0;
  const splitOk = changed && !over && split >= 10;
  const states = stepStates([hasGroups, changed, splitOk, running]);
  const ready = splitOk && problems.length === 0;

  const resultsSection = (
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
  );

  return (
    <>
      {running && resultsSection}
      <s-section heading="A/B test this offer" subheading="Show two versions to different shoppers. The one that earns more per visitor wins.">
        <Steps label="Set up the A/B test">
          <Step n={1} state={states[0]} title="Make a second version" text="Your bundle as it is now is the main offer. Add a copy of it to test against.">
            <div className="pvb-versions">
              {versions.map((version) => {
                const variant = test.variants.find((one) => one.id === version.id);
                const shown = editing === version.id;
                return (
                  <div key={version.id} className={`pvb-version${shown ? " is-shown" : ""}`} style={tint(version.color)}>
                    <span className="pvb-version__letter" aria-hidden="true">
                      {version.letter}
                    </span>
                    <div className="pvb-version__name">
                      {variant ? (
                        <PolarisField
                          label={`Name of version ${version.letter}`}
                          hideLabel
                          value={variant.name}
                          onValue={(name) => setTest({ variants: test.variants.map((other) => (other.id === variant.id ? { ...other, name } : other)) }, `name:${variant.id}`)}
                        />
                      ) : (
                        <>
                          <strong>Main offer</strong>
                          <span>Your bundle as set up</span>
                        </>
                      )}
                    </div>
                    <div className="pvb-version__tools">
                      {shown ? (
                        <s-badge tone="info" icon="view">
                          In the preview
                        </s-badge>
                      ) : (
                        <s-button variant="tertiary" icon="view" accessibilityLabel={`Show ${version.name} in the preview`} onClick={() => onEdit(version.id)}>
                          Show
                        </s-button>
                      )}
                      {variant && (
                        <s-button
                          variant="tertiary"
                          icon="delete"
                          accessibilityLabel={`Remove ${version.name}`}
                          onClick={() => {
                            if (shown) onEdit("main");
                            setTest({ variants: test.variants.filter((other) => other.id !== variant.id) }, "remove");
                          }}
                        />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            {test.variants.length < 3 && (
              <div>
                <s-button icon="plus" variant={test.variants.length || test.holdout ? "secondary" : "primary"} onClick={addVariant}>
                  {test.variants.length ? "Add another version" : "Add a second version"}
                </s-button>
              </div>
            )}
          </Step>

          <Step
            n={2}
            state={states[1]}
            title="Change one thing in it"
            text="For example a bigger discount, other pack sizes or another look. Only one, so you know what made the difference."
          >
            {test.variants.length > 0 && (
              <div className="pvb-versions">
                {test.variants.map((variant, index) => {
                  const changes = changesOf(variant);
                  const edit = (tab: "offer" | "design") => {
                    onEdit(variant.id);
                    onGo(tab);
                  };
                  return (
                    <div key={variant.id} className="pvb-version" style={tint(COLORS[index + 1] ?? COLORS[3])}>
                      <span className="pvb-version__letter" aria-hidden="true">
                        {LETTERS[index]}
                      </span>
                      <div className="pvb-version__name">
                        <strong>{variant.name || `Variant ${LETTERS[index]}`}</strong>
                        <span className={changes.length ? undefined : "is-missing"}>{changes.length ? `Changed: ${changes.join(", ").toLowerCase()}` : "Still the same as the main offer"}</span>
                      </div>
                      <div className="pvb-version__tools">
                        <s-button icon="discount" onClick={() => edit("offer")}>
                          Change offer
                        </s-button>
                        <s-button icon="paint-brush-flat" onClick={() => edit("design")}>
                          Change look
                        </s-button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Step>

          <Step n={3} state={states[2]} title="Split your shoppers" text="Who sees what. An even split gives an answer fastest; each shopper keeps the same version on every visit.">
            <div className="pvb-split" role="img" aria-label={groups.map((group) => `${group.name} ${group.share}%`).join(", ")}>
              {groups
                .filter((group) => group.share > 0)
                .map((group) => (
                  <span key={group.id} style={{ ...tint(group.color), flexGrow: group.share }}>
                    {group.share >= 8 ? `${group.share}%` : ""}
                  </span>
                ))}
            </div>
            <div className="pvb-shares">
              <div className="pvb-sharebox" style={tint(COLORS[0])}>
                <span className="pvb-sharebox__label">Main offer</span>
                <span className="pvb-sharebox__rest">
                  <strong>{split}%</strong> the rest
                </span>
              </div>
              {test.variants.map((variant, index) => (
                <div key={variant.id} className="pvb-sharebox" style={tint(COLORS[index + 1] ?? COLORS[3])}>
                  <span className="pvb-sharebox__label">{variant.name || `Variant ${LETTERS[index]}`}</span>
                  <PolarisField
                    kind="number"
                    label={`${variant.name}: % of shoppers`}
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
              ))}
              <div className="pvb-sharebox" style={tint(HOLDOUT_COLOR)}>
                <span className="pvb-sharebox__label">No bundle (optional)</span>
                <PolarisField
                  kind="number"
                  label="No bundle: % of shoppers"
                  hideLabel
                  min={0}
                  max={50}
                  value={String(test.holdout)}
                  onValue={(raw) => setTest({ holdout: Math.max(0, Math.min(50, Math.round(Number(raw) || 0))) }, "holdout")}
                />
              </div>
            </div>
            <p className="pvb-steptip">“No bundle” shoppers see no bundle at all, to learn if having one pays off. 10–20% is enough, 0 = off.</p>
            {over ? (
              <s-banner tone="critical">These add up to {usedShare(test)}%. Lower them to stay under 100%.</s-banner>
            ) : (
              hasGroups && split < 10 && <s-banner tone="warning">The main offer needs at least 10% of shoppers. Lower the others.</s-banner>
            )}
            {test.variants.length > 0 && (
              <div>
                <s-button onClick={splitEvenly}>Split evenly</s-button>
              </div>
            )}
          </Step>

          <Step
            n={4}
            state={states[3]}
            title={running ? "Your test is running" : "Start the test"}
            text={
              running
                ? `Since ${test.startedAt ? new Date(test.startedAt).toLocaleDateString() : "you published"}. Leave the offers as they are until you have a result: changes make it hard to read.`
                : `${test.status === "ended" ? "The last test has ended and everyone sees the main offer. " : ""}Starting publishes the bundle to your store with your latest changes.`
            }
          >
            {running ? (
              <div>
                <s-button
                  tone="critical"
                  loading={busy || undefined}
                  onClick={() => (live ? onRun(withTest({ status: "ended" })) : setTest({ status: "ended" }, "stop"))}
                >
                  Stop the test
                </s-button>
              </div>
            ) : (
              <>
                {!ready && (
                  <ul className="pvb-todo">
                    {!hasGroups && <li>Add a second version (step 1).</li>}
                    {same.map((variant) => (
                      <li key={variant.id}>Change something in {variant.name || "the new version"} (step 2).</li>
                    ))}
                    {changed && !splitOk && <li>Fix the split (step 3).</li>}
                    {problems.map((problem) => (
                      <li key={problem}>
                        {problem}{" "}
                        <s-link
                          onClick={() => {
                            onEdit("main");
                            onGo("offer");
                          }}
                        >
                          Open the Offer tab
                        </s-link>
                      </li>
                    ))}
                  </ul>
                )}
                <div>
                  <s-button
                    variant="primary"
                    icon="play-circle"
                    disabled={!ready || busy || undefined}
                    loading={(ready && busy) || undefined}
                    onClick={() => onRun(withTest({ status: "running", startedAt: new Date().toISOString() }))}
                  >
                    {test.status === "ended" ? "Start a new test and publish" : "Start test and publish"}
                  </s-button>
                </div>
              </>
            )}
          </Step>
        </Steps>
      </s-section>
      {!running && published && resultsSection}
    </>
  );
}
