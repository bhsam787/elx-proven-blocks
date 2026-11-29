import { useEffect, useRef, useState } from "react";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { Link, useFetcher, useLoaderData } from "react-router";
import { authenticate } from "../shopify.server";
import { shopWithWidgets } from "../services/shop-data.server";
import { sectionPreview, showcaseContext, thumbStage } from "../services/preview.server";
import {
  deleteWidget,
  duplicateWidget,
  makeDefault,
  publishWidgets,
} from "../services/widgets.server";
import { addToThemeUrl, findSection } from "../sections/catalog";
import { PreviewFrame } from "../components/PreviewFrame";
import { Icon } from "../components/Icon";
import { useActiveBlocks } from "../components/useActiveBlocks";
import type { Settings } from "../widgets/registry";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shop = await shopWithWidgets(session.shop);
  const context = showcaseContext();
  const widgets = await Promise.all(
    shop.widgets.map(async (widget) => {
      const section = findSection(widget.type);
      return {
        id: widget.id,
        code: widget.code,
        name: widget.name,
        type: widget.type,
        typeName: section?.name ?? widget.type,
        isDefault: widget.isDefault,
        updatedAt: widget.updatedAt.toISOString(),
        addUrl: section ? addToThemeUrl(session.shop, process.env.SHOPIFY_API_KEY || "", section) : null,
        thumb: await sectionPreview(widget.type, context, {
          stage: thumbStage(widget.type),
          highlight: false,
          settings: widget.settings as Settings,
        }),
      };
    }),
  );
  return { widgets };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const shop = await shopWithWidgets(session.shop);
  const form = await request.formData();
  const id = String(form.get("id") ?? "");
  const intent = form.get("intent");
  if (intent === "delete") await deleteWidget(shop.id, id);
  else if (intent === "duplicate") await duplicateWidget(shop.id, id);
  else if (intent === "default") await makeDefault(shop.id, id);
  else return { ok: false as const, error: "Unknown action" };
  try {
    await publishWidgets(admin, shop.id);
  } catch (error) {
    console.error(`Publish failed for ${session.shop}`, error);
    return { ok: false as const, error: "Saved, but your store couldn't be updated. Please try again." };
  }
  return {
    ok: true as const,
    message: intent === "delete" ? "Section deleted" : intent === "duplicate" ? "Section duplicated" : "Default updated",
  };
};

function timeAgo(iso: string) {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function CopyCode({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="pv-code"
      title="Copy widget ID"
      onClick={() => {
        navigator.clipboard?.writeText(code).then(() => {
          setCopied(true);
          shopify.toast.show(`Copied ${code}`);
          setTimeout(() => setCopied(false), 1600);
        });
      }}
    >
      {code}
      <Icon name={copied ? "check" : "copy"} size={14} />
    </button>
  );
}

export default function Widgets() {
  const { widgets } = useLoaderData<typeof loader>();
  const fetcher = useFetcher<typeof action>();
  const blocks = useActiveBlocks();
  const [deleting, setDeleting] = useState<(typeof widgets)[number] | null>(null);
  const modal = useRef<HTMLElementTagNameMap["s-modal"]>(null);

  useEffect(() => {
    if (fetcher.state !== "idle" || !fetcher.data) return;
    if (fetcher.data.ok) {
      modal.current?.hideOverlay();
      shopify.toast.show(fetcher.data.message);
    } else shopify.toast.show(fetcher.data.error, { isError: true });
  }, [fetcher.state, fetcher.data]);

  const submit = (intent: string, id: string) => fetcher.submit({ intent, id }, { method: "post" });

  return (
    <s-page heading="My sections" inlineSize="large">
      <s-button slot="primary-action" variant="primary" href="/app/library">
        Add a section
      </s-button>
      <div className="pv-stack">
        {widgets.length === 0 ? (
          <div className="pv-hero" style={{ padding: 0 }}>
            <div className="pv-hero__main" style={{ gridTemplateColumns: "minmax(0,1fr)" }}>
              <div className="pv-hero__copy">
                <span className="pv-eyebrow">
                  <span className="pv-eyebrow__dot" /> Nothing here yet
                </span>
                <h2 className="pv-hero__title">
                  Your first <span className="pv-serif">proven</span> <span className="pv-brand">winner</span> is a click away
                </h2>
                <p className="pv-hero__lead">
                  Pick a section from the library. We set it up with the defaults that won, you make it yours, then add it
                  to your theme.
                </p>
                <div className="pv-hero__actions">
                  <Link to="/app/library" className="pv-btn pv-btn--primary">
                    Browse the library <Icon name="arrow" size={16} />
                  </Link>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <>
            <s-banner tone="info">
              Each section has an ID. A theme block with no ID shows your <strong>default</strong> section of that type,
              so most stores never need it. To show a different one, paste its ID into the block&apos;s “Widget ID” field
              in the theme editor.
            </s-banner>
            <div className="pv-wlist">
              {widgets.map((widget, index) => {
                const onTheme = blocks.active.has(widget.type);
                return (
                  <article key={widget.id} className="pv-witem" style={{ animationDelay: `${index * 40}ms` }}>
                    <Link to={`/app/widgets/${widget.id}`} className="pv-witem__thumb" aria-label={`Edit ${widget.name}`}>
                      {widget.thumb && <PreviewFrame html={widget.thumb} width={560} className="pv-frame--thumb" />}
                    </Link>
                    <div className="pv-witem__main">
                      <div className="pv-chips">
                        <span className="pv-chip">{widget.typeName}</span>
                        {widget.isDefault && <span className="pv-chip pv-chip--growth">Default</span>}
                        {blocks.state === "ready" &&
                          (onTheme ? (
                            <span className="pv-chip pv-chip--live">On your theme</span>
                          ) : (
                            <span className="pv-chip">Not on theme yet</span>
                          ))}
                      </div>
                      <Link to={`/app/widgets/${widget.id}`} className="pv-witem__name">
                        {widget.name}
                      </Link>
                      <div className="pv-witem__meta">
                        <CopyCode code={widget.code} />
                        <span>Edited {timeAgo(widget.updatedAt)}</span>
                      </div>
                    </div>
                    <div className="pv-witem__actions">
                      <Link to={`/app/widgets/${widget.id}`} className="pv-btn pv-btn--sm pv-btn--dark">
                        Edit
                      </Link>
                      {widget.addUrl && (
                        <a
                          href={widget.addUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="pv-btn pv-btn--sm"
                          onClick={() => {
                            if (widget.isDefault) return;
                            navigator.clipboard?.writeText(widget.code).catch(() => {});
                            shopify.toast.show(`ID ${widget.code} copied: paste it into the block's Widget ID field`, {
                              duration: 8000,
                            });
                          }}
                        >
                          Add to theme <Icon name="external" size={14} />
                        </a>
                      )}
                      <s-button variant="tertiary" icon="menu-horizontal" commandFor={`more-${widget.id}`} accessibilityLabel="More actions" />
                      <s-popover id={`more-${widget.id}`}>
                        <s-stack gap="none">
                          <s-button variant="tertiary" onClick={() => submit("duplicate", widget.id)}>
                            Duplicate
                          </s-button>
                          {!widget.isDefault && (
                            <s-button variant="tertiary" onClick={() => submit("default", widget.id)}>
                              Make default
                            </s-button>
                          )}
                          <s-button
                            variant="tertiary"
                            tone="critical"
                            onClick={() => {
                              setDeleting(widget);
                              modal.current?.showOverlay();
                            }}
                          >
                            Delete
                          </s-button>
                        </s-stack>
                      </s-popover>
                    </div>
                  </article>
                );
              })}
            </div>
          </>
        )}
      </div>

      <s-modal id="delete-widget" heading={deleting ? `Delete “${deleting.name}”?` : "Delete section?"} ref={modal}>
        <s-paragraph>
          Theme blocks showing this section ({deleting?.code}) will show nothing
          {deleting?.isDefault ? ", or your next section of this type if you have one" : ""}. You can&apos;t undo this.
        </s-paragraph>
        <s-button
          slot="primary-action"
          variant="primary"
          tone="critical"
          loading={fetcher.state !== "idle"}
          onClick={() => deleting && submit("delete", deleting.id)}
        >
          Delete section
        </s-button>
        <s-button slot="secondary-actions" commandFor="delete-widget" command="--hide">
          Cancel
        </s-button>
      </s-modal>
    </s-page>
  );
}
