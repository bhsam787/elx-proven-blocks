import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { Link, redirect, useFetcher, useLoaderData, useNavigation, useRevalidator } from "react-router";
import { authenticate } from "../shopify.server";
import { shopIdOf } from "../services/cart.server";
import {
  bundleSetupStatus,
  createBundle,
  deleteBundle,
  duplicateBundle,
  listBundles,
  liveReach,
  overlapsOf,
  setBundleStatus,
  showBundleFirst,
} from "../services/bundles.server";
import { defaultBundle } from "../../packages/bundle-core/src/defaults";
import { bundleTemplate, bundleTemplates, type BundleTemplate } from "../../packages/bundle-core/src/templates";
import type { BundleKind } from "../../packages/bundle-core/src/types";
import { previewPool } from "../bundles/products.server";
import { BundlePreview } from "../bundles/BundlePreview";
import { KIND_INFO, KINDS, formatMoney, provenHeadline } from "../bundles/lib";
import { blockDeepLink } from "../bundles/links";
import { ElxBot } from "../components/ElxBot";
import { Ago } from "../cart/Ago";
import { Segmented } from "../widgets/SettingsForm";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const shopId = await shopIdOf(session.shop);
  const [bundles, setup, pool, overlaps] = await Promise.all([
    listBundles(shopId).catch((error) => {
      console.error(`Bundles list failed for ${session.shop}`, error);
      return null;
    }),
    bundleSetupStatus(admin, session.shop).catch(() => ({ scope: false, discount: "error" as const, message: "Couldn't check the discount." })),
    previewPool(admin, session.shop),
    liveReach(admin, shopId)
      .then(overlapsOf)
      .catch((error) => {
        console.error(`Bundle overlaps failed for ${session.shop}`, error);
        return {} as ReturnType<typeof overlapsOf>;
      }),
  ]);
  return {
    bundles,
    overlaps,
    setup,
    pool,
    templates: bundleTemplates(),
    blockUrl: blockDeepLink(session.shop, process.env.SHOPIFY_API_KEY || ""),
    shop: session.shop,
  };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const shopId = await shopIdOf(session.shop);
  const form = await request.formData();
  const intent = String(form.get("intent") ?? "");
  const id = String(form.get("id") ?? "");
  try {
    switch (intent) {
      case "create": {
        const start = String(form.get("start") ?? "");
        const blank = /^blank:(tiers|set|bxgy|box)$/.exec(start);
        const template = blank ? null : bundleTemplate(start);
        if (!blank && !template) return { ok: false as const, error: "That template doesn't exist any more." };
        const bundle = blank ? defaultBundle(blank[1] as BundleKind) : template!.bundle;
        const created = await createBundle(shopId, { bundle, name: blank ? undefined : template!.name });
        return redirect(`/app/bundles/${created.id}?new=1`);
      }
      case "duplicate":
        await duplicateBundle(shopId, id);
        return { ok: true as const, message: "Bundle duplicated" };
      case "delete": {
        const result = await deleteBundle(admin, session.shop, id);
        return result.ok ? { ok: true as const, message: "Bundle deleted" } : { ok: false as const, error: result.error };
      }
      case "front": {
        const result = await showBundleFirst(admin, session.shop, id);
        return result.ok ? { ok: true as const, message: "Product pages now show this bundle" } : { ok: false as const, error: result.error };
      }
      case "activate":
      case "pause": {
        const result = await setBundleStatus(admin, session.shop, id, intent === "activate" ? "active" : "paused");
        if (!result.ok) return { ok: false as const, error: result.error };
        return { ok: true as const, message: intent === "activate" ? "Bundle is active" : "Bundle paused. Shoppers don't see it now." };
      }
    }
  } catch (error) {
    console.error(`Bundle ${intent} failed for ${session.shop}`, error);
    return { ok: false as const, error: "Something went wrong. Please try again." };
  }
  return { ok: false as const, error: "Unknown action" };
};

type Data = ReturnType<typeof useLoaderData<typeof loader>>;
type Row = NonNullable<Data["bundles"]>[number];
type Filter = "all" | "proven" | BundleKind;

const STATUS: Record<string, { label: string; tone?: "success" | "warning" | "info" | "caution" }> = {
  active: { label: "Active", tone: "success" },
  paused: { label: "Paused", tone: "warning" },
  scheduled: { label: "Scheduled", tone: "info" },
  draft: { label: "Draft" },
};

function Sparkle({ className }: { className: string }) {
  return (
    <svg className={`chm-hero__sparkle ${className}`} viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M12 1.5c.6 4.9 2.7 7.1 7.5 7.6v.1c-4.8.5-6.9 2.7-7.5 7.6h-.1c-.5-4.9-2.7-7.1-7.5-7.6v-.1C9.3 8.6 11.4 6.4 12 1.5Z"
        fill="currentColor"
      />
    </svg>
  );
}

/** Discount engine + product page block. */
function StatusCard({ setup, blockUrl, onGranted }: { setup: Data["setup"]; blockUrl: string; onGranted: () => void }) {
  const [asking, setAsking] = useState(false);
  const ask = async () => {
    setAsking(true);
    try {
      const answer = await shopify.scopes.request(["write_discounts"]);
      if (answer.result === "granted-all") {
        shopify.toast.show("Permission approved. Bundle prices now apply at checkout.");
        onGranted();
      }
    } catch {
      shopify.toast.show("Couldn't ask for the permission. Reload the app and try again.", { isError: true });
    } finally {
      setAsking(false);
    }
  };
  const discount = setup.discount;
  return (
    <s-section heading="Status">
      <div className="pvc-status">
        <s-box padding="base" borderWidth="base" borderRadius="base">
          <s-stack gap="small-200">
            <s-stack direction="inline" gap="small-200" alignItems="center">
              <s-text type="strong">Bundle prices at checkout</s-text>
              {!setup.scope ? (
                <s-badge tone="warning">Needs permission</s-badge>
              ) : discount === "active" ? (
                <s-badge tone="success" icon="check">
                  On
                </s-badge>
              ) : discount === "missing" ? (
                <s-badge>Not set up yet</s-badge>
              ) : discount === "inactive" ? (
                <s-badge tone="warning">Off</s-badge>
              ) : (
                <s-badge tone="critical">Problem</s-badge>
              )}
            </s-stack>
            <s-paragraph color="subdued">
              {!setup.scope
                ? "Approve the discounts permission so the price shoppers see on the bundle is the price they pay at checkout."
                : discount === "active"
                  ? "The automatic “ELX Bundles” discount is on: bundle prices apply in the cart and at checkout."
                  : discount === "missing"
                    ? "Publish your first bundle and we create the automatic “ELX Bundles” discount for you."
                    : discount === "inactive"
                      ? "The “ELX Bundles” discount is turned off in Discounts. Turn it on, or publish a bundle again to restart it."
                      : (setup.message ?? "We couldn't check the discount. Reload the page in a moment.")}
            </s-paragraph>
            {!setup.scope ? (
              <div>
                <s-button variant="primary" loading={asking || undefined} onClick={() => void ask()}>
                  Approve the new permission
                </s-button>
              </div>
            ) : discount === "inactive" ? (
              <div>
                <s-button href="shopify://admin/discounts" target="_top" icon="external">
                  Open Discounts
                </s-button>
              </div>
            ) : null}
          </s-stack>
        </s-box>
        <s-box padding="base" borderWidth="base" borderRadius="base">
          <s-stack gap="small-200">
            <s-stack direction="inline" gap="small-200" alignItems="center">
              <s-text type="strong">“ELX Bundle” block</s-text>
            </s-stack>
            <s-paragraph color="subdued">
              Add the block to your product page once, then drag it right above the Add to cart button (themes put new blocks at the
              end). It shows the right active bundle on every product it applies to.
            </s-paragraph>
            <div>
              <s-button href={blockUrl} target="_blank" icon="external">
                Add to product page
              </s-button>
            </div>
          </s-stack>
        </s-box>
      </div>
    </s-section>
  );
}

function BundlesTable({ rows, overlaps, currency, moneyFormat, onAction, onDelete }: {
  rows: Row[];
  overlaps: Data["overlaps"];
  currency: string;
  moneyFormat: string;
  onAction: (intent: string, id: string) => void;
  onDelete: (row: Row) => void;
}) {
  return (
    <s-section padding="none" heading="My bundles">
      <s-table>
        <s-table-header-row>
          <s-table-header listSlot="primary">Bundle</s-table-header>
          <s-table-header listSlot="inline">Status</s-table-header>
          <s-table-header listSlot="labeled" format="numeric">
            Views (7 days)
          </s-table-header>
          <s-table-header listSlot="labeled" format="numeric">
            Adds
          </s-table-header>
          <s-table-header listSlot="labeled" format="numeric">
            Orders
          </s-table-header>
          <s-table-header listSlot="labeled" format="currency">
            Revenue
          </s-table-header>
          <s-table-header listSlot="labeled">Edited</s-table-header>
          <s-table-header listSlot="secondary">
            <span className="pm-visually-hidden">Actions</span>
          </s-table-header>
        </s-table-header-row>
        <s-table-body>
          {rows.map((row) => {
            const menuId = `bundle-more-${row.id}`;
            const status = STATUS[row.status] ?? STATUS.draft;
            const live = row.status === "active" || row.status === "scheduled";
            const others = overlaps[row.id] ?? [];
            const behind = others.some((other) => other.shown);
            return (
              <s-table-row key={row.id}>
                <s-table-cell>
                  <s-stack direction="inline" gap="small-200" alignItems="center">
                    <Link to={`/app/bundles/${row.id}`} className="pvc-tablelink">
                      {row.name}
                    </Link>
                    <s-badge>{KIND_INFO[row.kind as BundleKind]?.short ?? row.kind}</s-badge>
                    {others.length > 0 && <s-badge tone="warning">Overlaps</s-badge>}
                  </s-stack>
                  {others.length > 0 && (
                    <s-text color="subdued">
                      Shares products with {others.map((other) => `“${other.name}”`).join(", ")}.{" "}
                      {behind ? "Those product pages show the other bundle." : "Those product pages show this one."}
                    </s-text>
                  )}
                </s-table-cell>
                <s-table-cell>
                  <s-badge tone={status.tone}>{row.changed && live ? `${status.label} · changes not published` : status.label}</s-badge>
                </s-table-cell>
                <s-table-cell>{row.stats7d.views.toLocaleString("en-US")}</s-table-cell>
                <s-table-cell>{row.stats7d.adds.toLocaleString("en-US")}</s-table-cell>
                <s-table-cell>{row.stats7d.orders.toLocaleString("en-US")}</s-table-cell>
                <s-table-cell>{formatMoney(row.stats7d.revenue, moneyFormat, currency)}</s-table-cell>
                <s-table-cell>
                  <s-text color="subdued">
                    <Ago iso={row.updatedAt} />
                  </s-text>
                </s-table-cell>
                <s-table-cell>
                  <s-stack direction="inline" gap="small-200" alignItems="center" justifyContent="end">
                    <s-button href={`/app/bundles/${row.id}`} icon="edit">
                      Edit
                    </s-button>
                    <s-button variant="tertiary" icon="menu-horizontal" commandFor={menuId} accessibilityLabel={`More actions for ${row.name}`} />
                    <s-menu id={menuId} accessibilityLabel={`Actions for ${row.name}`}>
                      {behind && (
                        <s-button icon="arrow-up" onClick={() => onAction("front", row.id)}>
                          Show this one on product pages
                        </s-button>
                      )}
                      {live ? (
                        <s-button icon="pause-circle" onClick={() => onAction("pause", row.id)}>
                          Pause
                        </s-button>
                      ) : (
                        <s-button icon="play-circle" onClick={() => onAction("activate", row.id)}>
                          {row.publishedAt ? "Activate" : "Publish and activate"}
                        </s-button>
                      )}
                      <s-button icon="duplicate" onClick={() => onAction("duplicate", row.id)}>
                        Duplicate
                      </s-button>
                      <s-button icon="delete" tone="critical" onClick={() => onDelete(row)}>
                        Delete
                      </s-button>
                    </s-menu>
                  </s-stack>
                </s-table-cell>
              </s-table-row>
            );
          })}
        </s-table-body>
      </s-table>
    </s-section>
  );
}

/** Template first, or a blank bundle of each kind. */
function StartChoices({ pending, onTemplates, onBlank }: { pending: string; onTemplates: () => void; onBlank: (kind: BundleKind) => void }) {
  return (
    <s-section
      heading="How do you want to start?"
      subheading="Pick a template (quickest: proven layouts rebuild our A/B test winners), or start blank with one of the four bundle types."
    >
      <div className="pvb-starts">
        <div className="pvb-start pvb-start--recommended">
          <span className="pvb-start__level">Easiest · Recommended</span>
          <span className="pvb-start__title">Start from a template</span>
          <p className="pvb-start__text">Filled in and styled. Pick your products, check the price, publish.</p>
          <div className="pvb-start__action">
            <s-button variant="primary" inlineSize="fill" onClick={onTemplates}>
              Browse templates
            </s-button>
          </div>
        </div>
        {KINDS.map((kind) => (
          <div key={kind} className="pvb-start">
            <span className="pvb-start__icon" aria-hidden="true">
              <s-icon type={KIND_INFO[kind].icon as never} />
            </span>
            <span className="pvb-start__title">Blank: {KIND_INFO[kind].label.toLowerCase()}</span>
            <p className="pvb-start__text">{KIND_INFO[kind].text}</p>
            <div className="pvb-start__action">
              <s-button
                inlineSize="fill"
                loading={pending === `blank:${kind}` || undefined}
                disabled={(Boolean(pending) && pending !== `blank:${kind}`) || undefined}
                onClick={() => onBlank(kind)}
              >
                Start blank
              </s-button>
            </div>
          </div>
        ))}
      </div>
      <p className="chm-starts__tip">
        <strong>Good to know:</strong> nothing shows on your store until you publish, and the bundle price is the checkout price: we
        apply it with Shopify&apos;s own automatic discount.
      </p>
    </s-section>
  );
}

const TINT: Record<BundleKind, string> = { tiers: "#2c8ae8", set: "#29845a", bxgy: "#e08a1e", box: "#8051ff" };
function TemplateCard({ template, data, busy, disabled, onPreview, onUse }: {
  template: BundleTemplate;
  data: Data;
  busy: boolean;
  disabled: boolean;
  onPreview: () => void;
  onUse: () => void;
}) {
  const proof = template.group === "proven" ? provenHeadline(template) : null;
  return (
    <div className="chm-look chm-look--live">
      <div className="chm-look__stage">
        <button
          type="button"
          className="chm-stage pvb-stage"
          style={{ "--chm-stage-tint": template.bundle.design.accent ?? TINT[template.kind] } as CSSProperties}
          onClick={onPreview}
          aria-label={`Preview ${template.name}`}
        >
          <div className="pvb-card">
            <BundlePreview
              bundle={template.bundle}
              catalog={data.pool.products}
              device="phone"
              moneyFormat={data.pool.moneyFormat}
              currency={data.pool.currency}
              lazy
              label={`${template.name} preview`}
            />
          </div>
        </button>
        <span className={`chm-look__ribbon${proof ? " is-proven" : ""}`}>{proof ? `🏆 A/B winner · ${proof}` : KIND_INFO[template.kind].label}</span>
      </div>
      <div className="chm-look__info">
        <span className="chm-look__name">{template.name}</span>
        <span className="chm-look__tagline">{template.tagline}</span>
        <span className="chm-look__best">Best for {template.bestFor.charAt(0).toLowerCase() + template.bestFor.slice(1)}</span>
        <span className="chm-look__chips">
          <span className="chm-look__chip">{KIND_INFO[template.kind].label}</span>
          {template.group === "proven" && <span className="chm-look__chip">Proven layout</span>}
        </span>
        <div className="chm-look__actions">
          <s-button variant="primary" inlineSize="fill" loading={busy || undefined} disabled={(disabled && !busy) || undefined} onClick={onUse}>
            Use template
          </s-button>
          <s-button icon="maximize" accessibilityLabel={`Preview ${template.name} larger`} onClick={onPreview}>
            Preview
          </s-button>
        </div>
      </div>
    </div>
  );
}

export default function BundlesHome() {
  const data = useLoaderData<typeof loader>();
  const fetcher = useFetcher<typeof action>();
  const create = useFetcher<typeof action>();
  const navigation = useNavigation();
  const revalidator = useRevalidator();
  const [deleting, setDeleting] = useState<Row | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [previewing, setPreviewing] = useState<string | null>(null);
  const [previewDevice, setPreviewDevice] = useState<"desktop" | "phone">("desktop");
  const deleteModal = useRef<HTMLElementTagNameMap["s-modal"]>(null);
  const previewModal = useRef<HTMLElementTagNameMap["s-modal"]>(null);
  const creating = create.state !== "idle" || navigation.state === "loading" ? String(create.formData?.get("start") ?? "") : "";

  useEffect(() => {
    if (fetcher.state !== "idle" || !fetcher.data) return;
    if (fetcher.data.ok) {
      deleteModal.current?.hideOverlay();
      shopify.toast.show(fetcher.data.message);
    } else shopify.toast.show(fetcher.data.error, { isError: true });
  }, [fetcher.state, fetcher.data]);
  useEffect(() => {
    if (create.state !== "idle" || !create.data) return;
    if (!create.data.ok) shopify.toast.show(create.data.error, { isError: true });
  }, [create.state, create.data]);

  const act = (intent: string, id: string) => fetcher.submit({ intent, id }, { method: "post" });
  const start = (value: string) => create.submit({ intent: "create", start: value }, { method: "post" });
  const toTemplates = () => document.getElementById("bundle-templates")?.scrollIntoView({ behavior: "smooth", block: "start" });

  const templates = data.templates;
  const matches = (template: BundleTemplate, key: Filter) => (key === "all" ? true : key === "proven" ? template.group === "proven" : template.kind === key);
  const shown = templates.filter((template) => matches(template, filter));
  const filters = [
    { key: "all" as Filter, label: "All" },
    { key: "proven" as Filter, label: "🏆 Proven" },
    ...KINDS.map((kind) => ({ key: kind as Filter, label: KIND_INFO[kind].label })),
  ]
    .map((item) => ({ ...item, count: templates.filter((template) => matches(template, item.key)).length }))
    .filter((item) => item.key === "all" || item.count > 0);

  const current = templates.find((template) => template.id === previewing) ?? null;
  const index = current ? shown.indexOf(current) : -1;
  const openPreview = (id: string) => {
    setPreviewing(id);
    window.setTimeout(() => previewModal.current?.showOverlay(), 0);
  };
  const flip = (step: number) => {
    if (!shown.length) return;
    const next = shown[(index + step + shown.length) % shown.length];
    setPreviewing(next.id);
  };

  return (
    <s-page heading="Bundles" inlineSize="large">
      <s-button slot="primary-action" variant="primary" onClick={toTemplates}>
        New bundle
      </s-button>
      <s-stack gap="large-400" paddingBlock="large large-400">
        <section className="chm-hero" aria-labelledby="pvb-title">
          <div className="chm-hero__main">
            <div className="chm-hero__copy">
              <span className="chm-hero__eyebrow">Bundles · {templates.length} templates</span>
              <h2 id="pvb-title" className="chm-hero__title">
                Bundles that <span className="chm-hero__brand">really sell</span>
              </h2>
              <p className="chm-hero__lead">
                Quantity tiers, sets, buy X get Y and build-your-own boxes, built on what won our own A/B tests. The price on the
                bundle is the price at checkout, with no codes and no fake products.
              </p>
            </div>
            <div className="chm-hero__stage">
              <p className="chm-hero__say">
                <strong>Hi, I&apos;m ELX!</strong> Cards that show the price per item won 8 of our tests. Not sure? Start with
                “Small step up”.
              </p>
              <div className="chm-hero__spot">
                <Sparkle className="chm-hero__sparkle--a" />
                <Sparkle className="chm-hero__sparkle--b" />
                <Sparkle className="chm-hero__sparkle--c" />
                <ElxBot pose="wave" size={120} />
              </div>
            </div>
          </div>
        </section>

        <StatusCard setup={data.setup} blockUrl={data.blockUrl} onGranted={() => revalidator.revalidate()} />

        {data.bundles === null ? (
          <s-banner tone="warning" heading="Your bundles couldn't load">
            The bundle tables may not exist yet. Restart the app (shopify app dev) so the database update runs, then reload this page.
          </s-banner>
        ) : (
          data.bundles.length > 0 && (
            <BundlesTable
            overlaps={data.overlaps}
              rows={data.bundles}
              currency={data.pool.currency}
              moneyFormat={data.pool.moneyFormat}
              onAction={act}
              onDelete={(row) => {
                setDeleting(row);
                deleteModal.current?.showOverlay();
              }}
            />
          )
        )}

        <StartChoices pending={creating} onTemplates={toTemplates} onBlank={(kind) => start(`blank:${kind}`)} />

        <div id="bundle-templates" className="chm-anchor">
          <s-section heading="Choose a template" subheading="Every card is the real widget. Open the preview to click through it, then use it as your start.">
            <s-text slot="supplemental" color="subdued">
              {shown.length} of {templates.length}
            </s-text>
            <div className="chm-looks pvb-gallery">
              <div className="chm-filters" role="group" aria-label="Filter templates">
                {filters.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    className="chm-filter"
                    aria-pressed={filter === item.key}
                    onClick={() => setFilter((now) => (now === item.key && item.key !== "all" ? "all" : item.key))}
                  >
                    {item.label}
                    <span className="chm-filter__count">{item.count}</span>
                  </button>
                ))}
              </div>
              <div className="chm-looks__grid chm-looks__grid--gallery">
                {shown.map((template) => (
                  <TemplateCard
                    key={template.id}
                    template={template}
                    data={data}
                    busy={creating === template.id}
                    disabled={Boolean(creating)}
                    onPreview={() => openPreview(template.id)}
                    onUse={() => start(template.id)}
                  />
                ))}
              </div>
            </div>
          </s-section>
        </div>
      </s-stack>

      <s-modal id="bundle-template-preview" heading={current?.name ?? "Template"} size="large-100" ref={previewModal}>
        {current && (
          <div className="pvb-tpl">
            <div className="pvb-tpl__stage">
              <div className="pvb-tpl__bar">
                <Segmented
                  toolbar
                  label="Preview size"
                  value={previewDevice}
                  onValue={(next) => setPreviewDevice(next as "desktop" | "phone")}
                  options={[
                    { value: "desktop", icon: "desktop", title: "Desktop", label: <span className="pve-lbl">Desktop</span> },
                    { value: "phone", icon: "mobile", title: "Phone", label: <span className="pve-lbl">Phone</span> },
                  ]}
                />
                <s-stack direction="inline" gap="small-200">
                  <s-button variant="tertiary" icon="chevron-left" accessibilityLabel="Previous template" onClick={() => flip(-1)} />
                  <s-button variant="tertiary" icon="chevron-right" accessibilityLabel="Next template" onClick={() => flip(1)} />
                </s-stack>
              </div>
              <div className={`pvb-tpl__frame is-${previewDevice}`}>
                <BundlePreview
                  key={`${current.id}:${previewDevice}`}
                  bundle={current.bundle}
                  catalog={data.pool.products}
                  device={previewDevice}
                  moneyFormat={data.pool.moneyFormat}
                  currency={data.pool.currency}
                  interactive
                  label={`${current.name} preview`}
                />
              </div>
              <s-text color="subdued">Sample products from your store. You pick the real ones after choosing the template.</s-text>
            </div>
            <div className="pvb-tpl__info">
              <s-stack gap="base">
                <s-stack direction="inline" gap="small-200">
                  <s-badge>{KIND_INFO[current.kind].label}</s-badge>
                  {current.group === "proven" && <s-badge tone="success">Proven layout</s-badge>}
                </s-stack>
                <s-paragraph>{current.tagline}</s-paragraph>
                <s-paragraph color="subdued">Best for {current.bestFor.charAt(0).toLowerCase() + current.bestFor.slice(1)}.</s-paragraph>
                {current.proven?.length ? (
                  <s-box padding="base" borderWidth="base" borderRadius="base" background="subdued">
                    <s-stack gap="small-200">
                      <s-text type="strong">What our A/B tests found</s-text>
                      <ul className="pvb-proof">
                        {current.proven.map((line) => (
                          <li key={line}>{line}</li>
                        ))}
                      </ul>
                      <s-text color="subdued">Results from other stores; yours may differ. Run an A/B test on the bundle to know.</s-text>
                    </s-stack>
                  </s-box>
                ) : (
                  <s-paragraph color="subdued">A style template: no A/B test of its own yet. Use the A/B test tab to check it on your store.</s-paragraph>
                )}
              </s-stack>
            </div>
          </div>
        )}
        <s-button
          slot="primary-action"
          variant="primary"
          loading={(current && creating === current.id) || undefined}
          onClick={() => {
            if (!current) return;
            previewModal.current?.hideOverlay();
            start(current.id);
          }}
        >
          Use this template
        </s-button>
        <s-button slot="secondary-actions" commandFor="bundle-template-preview" command="--hide">
          Close
        </s-button>
      </s-modal>

      <s-modal id="bundle-delete" heading={deleting ? `Delete “${deleting.name}”?` : "Delete bundle?"} ref={deleteModal}>
        <s-paragraph>
          {deleting && (deleting.status === "active" || deleting.status === "scheduled")
            ? "This bundle is live: it disappears from your store and its price stops applying at checkout. "
            : ""}
          You can&apos;t undo this.
        </s-paragraph>
        <s-button
          slot="primary-action"
          variant="primary"
          tone="critical"
          loading={fetcher.state !== "idle" || undefined}
          onClick={() => deleting && act("delete", deleting.id)}
        >
          Delete bundle
        </s-button>
        <s-button slot="secondary-actions" commandFor="bundle-delete" command="--hide">
          Cancel
        </s-button>
      </s-modal>
    </s-page>
  );
}
