import { useEffect, useRef, useState } from "react";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { Link, redirect, useFetcher, useLoaderData, useNavigation } from "react-router";
import { authenticate } from "../shopify.server";
import {
  createDrawer,
  deleteDrawer,
  duplicateDrawer,
  embedDeepLink,
  embedStatus,
  getDrawer,
  listDrawers,
  publishDrawer,
  renameDrawer,
  shopIdOf,
  storeProducts,
  unpublishDrawer,
} from "../services/cart.server";
import { cartTemplates, changedSincePublish } from "../cart/design";
import { FEATURE_LABELS, StartChoices, TemplateCard, templateFeatures, type Feature, type TemplateItem } from "../components/cart-gallery";
import { ElxBot } from "../components/ElxBot";
import { Ago } from "../cart/Ago";
import { PolarisField } from "../widgets/SettingsForm";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const shopId = await shopIdOf(session.shop);
  const [drawers, status, store] = await Promise.all([listDrawers(shopId), embedStatus(admin), storeProducts(admin, session.shop)]);
  const templates = cartTemplates().map((template) => ({
    id: template.id,
    name: template.name,
    tagline: template.tagline,
    vertical: template.vertical,
    group: template.group === "proven" ? ("proven" as const) : ("style" as const),
    proven: Array.isArray(template.proven) ? template.proven.filter((line) => typeof line === "string") : [],
    design: template.design,
  })) satisfies TemplateItem[];
  return {
    drawers: drawers.map((drawer) => ({
      id: drawer.id,
      name: drawer.name,
      isLive: drawer.isLive,
      publishedAt: drawer.publishedAt,
      updatedAt: drawer.updatedAt,
      changed: drawer.isLive && changedSincePublish(drawer.draft, drawer.published),
      blocks: drawer.draft.body.length + drawer.draft.footer.length,
      /** Canvas sections (free-form blocks), first one opened by "Edit with canvas". */
      canvases: [...drawer.draft.body, ...drawer.draft.footer, ...(drawer.draft.empty ?? [])].filter((block) => block.type === "canvas").map((block) => block.id),
    })),
    templates,
    status,
    enableUrl: embedDeepLink(session.shop, process.env.SHOPIFY_API_KEY || ""),
    currency: store.currency || "USD",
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
        const start = String(form.get("start") ?? "blank");
        const newId = await createDrawer(shopId, start, String(form.get("name") ?? ""));
        if (start === "canvas") {
          const drawer = await getDrawer(shopId, newId);
          const canvas = drawer?.draft.body.find((block) => block.type === "canvas");
          return redirect(`/app/cart/${newId}${canvas ? `?canvas=${canvas.id}` : ""}`);
        }
        return redirect(`/app/cart/${newId}?new=1`);
      }
      case "duplicate":
        await duplicateDrawer(shopId, id);
        return { ok: true as const, message: "Drawer duplicated" };
      case "rename": {
        const name = await renameDrawer(shopId, id, String(form.get("name") ?? ""));
        return name ? { ok: true as const, message: "Drawer renamed" } : { ok: false as const, error: "Enter a name." };
      }
      case "delete":
        await deleteDrawer(admin, shopId, id);
        return { ok: true as const, message: "Drawer deleted" };
      case "publish": {
        const result = await publishDrawer(admin, shopId, id);
        return result.ok ? { ok: true as const, message: "Drawer is live" } : { ok: false as const, error: result.error };
      }
      case "unpublish":
        await unpublishDrawer(admin, shopId, id);
        return { ok: true as const, message: "Drawer unpublished. Your theme's cart shows again." };
    }
  } catch (error) {
    console.error(`Cart drawer ${intent} failed for ${session.shop}`, error);
    return { ok: false as const, error: "Something went wrong. Please try again." };
  }
  return { ok: false as const, error: "Unknown action" };
};

type Data = ReturnType<typeof useLoaderData<typeof loader>>;
type Filter = "all" | "proven" | "style" | Feature;
type MaxModal = HTMLElement & { src?: string; show?: () => Promise<void>; hide?: () => Promise<void> };
const PREVIEW_MODAL = "cart-template-preview";
type DrawerItem = Data["drawers"][number];

/** A four-point sparkle on the hero stage (as in Chopi). */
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

function StatusCard({ data }: { data: Data }) {
  const live = data.drawers.find((drawer) => drawer.isLive);
  const enabled = data.status.enabled;
  return (
    <s-section heading="Status">
      <div className="pvc-status">
        <s-box padding="base" borderWidth="base" borderRadius="base">
          <s-stack gap="small-200">
            <s-stack direction="inline" gap="small-200" alignItems="center">
              <s-text type="strong">App embed</s-text>
              {enabled === true ? (
                <s-badge tone="success" icon="check">
                  On
                </s-badge>
              ) : enabled === false ? (
                <s-badge tone="warning">Off</s-badge>
              ) : (
                <s-badge>Unknown</s-badge>
              )}
            </s-stack>
            <s-paragraph color="subdued">
              {enabled === true
                ? `“ELX Cart Drawer” is on in ${data.status.themeName ?? "your live theme"}.`
                : enabled === false
                  ? "Turn on “ELX Cart Drawer” in your theme's App embeds, then save the theme."
                  : "Make sure “ELX Cart Drawer” is on in your theme's App embeds."}
            </s-paragraph>
            <div>
              <s-button href={data.enableUrl} target="_blank" icon="external" variant={enabled === true ? "secondary" : "primary"}>
                {enabled === true ? "Open theme editor" : "Turn on the app embed"}
              </s-button>
            </div>
          </s-stack>
        </s-box>
        <s-box padding="base" borderWidth="base" borderRadius="base">
          <s-stack gap="small-200">
            <s-stack direction="inline" gap="small-200" alignItems="center">
              <s-text type="strong">Live drawer</s-text>
              {live ? <s-badge tone="success">Live</s-badge> : <s-badge>None</s-badge>}
            </s-stack>
            <s-paragraph color="subdued">
              {live
                ? (
                    <>
                      “{live.name}” replaces your theme&apos;s cart{live.publishedAt && <Ago iso={live.publishedAt} prefix=", published " />}.
                      {live.changed ? " It has unpublished changes." : ""}
                    </>
                  )
                : "No drawer is published: your theme's own cart shows. Publish one from the editor."}
            </s-paragraph>
            {live && (
              <div>
                <s-button href={`/app/cart/${live.id}`} icon="edit">
                  Edit live drawer
                </s-button>
              </div>
            )}
          </s-stack>
        </s-box>
      </div>
    </s-section>
  );
}

function DrawersTable({ drawers, onAction, onDelete, onRename }: {
  drawers: DrawerItem[];
  onAction: (intent: string, id: string) => void;
  onDelete: (drawer: DrawerItem) => void;
  onRename: (drawer: DrawerItem) => void;
}) {
  return (
    <s-section padding="none" heading="My drawers">
      <s-table>
        <s-table-header-row>
          <s-table-header listSlot="primary">Drawer</s-table-header>
          <s-table-header listSlot="inline">Status</s-table-header>
          <s-table-header listSlot="labeled">Blocks</s-table-header>
          <s-table-header listSlot="labeled">Edited</s-table-header>
          <s-table-header listSlot="secondary">
            <span className="pm-visually-hidden">Actions</span>
          </s-table-header>
        </s-table-header-row>
        <s-table-body>
          {drawers.map((drawer) => {
            const menuId = `cart-more-${drawer.id}`;
            return (
              <s-table-row key={drawer.id}>
                <s-table-cell>
                  <s-stack direction="inline" gap="small-200" alignItems="center">
                    <Link to={`/app/cart/${drawer.id}`} className="pvc-tablelink">
                      {drawer.name}
                    </Link>
                    {drawer.canvases.length > 0 && (
                      <s-badge tone="info" icon="layout-block">
                        {drawer.canvases.length > 1 ? `Canvas · ${drawer.canvases.length}` : "Canvas"}
                      </s-badge>
                    )}
                  </s-stack>
                </s-table-cell>
                <s-table-cell>
                  {drawer.isLive ? (
                    <s-badge tone="success">{drawer.changed ? "Live · changes not published" : "Live"}</s-badge>
                  ) : drawer.publishedAt ? (
                    <s-badge>Unpublished</s-badge>
                  ) : (
                    <s-badge>Draft</s-badge>
                  )}
                </s-table-cell>
                <s-table-cell>
                  <s-text color="subdued">{drawer.blocks}</s-text>
                </s-table-cell>
                <s-table-cell>
                  <s-text color="subdued">
                    <Ago iso={drawer.updatedAt} />
                  </s-text>
                </s-table-cell>
                <s-table-cell>
                  <s-stack direction="inline" gap="small-200" alignItems="center" justifyContent="end">
                    <s-button href={`/app/cart/${drawer.id}`} icon="edit">
                      Edit
                    </s-button>
                    <s-button variant="tertiary" icon="menu-horizontal" commandFor={menuId} accessibilityLabel={`More actions for ${drawer.name}`} />
                    <s-menu id={menuId} accessibilityLabel={`Actions for ${drawer.name}`}>
                      <s-button icon="layout-block" href={`/app/cart/${drawer.id}?canvas=${drawer.canvases[0] ?? "new"}`}>
                        {drawer.canvases.length ? "Edit canvas" : "Edit with canvas"}
                      </s-button>
                      {drawer.isLive ? (
                        <s-button icon="hide" onClick={() => onAction("unpublish", drawer.id)}>
                          Unpublish
                        </s-button>
                      ) : (
                        <s-button icon="upload" onClick={() => onAction("publish", drawer.id)}>
                          Publish
                        </s-button>
                      )}
                      <s-button icon="edit" onClick={() => onRename(drawer)}>
                        Rename
                      </s-button>
                      <s-button icon="duplicate" onClick={() => onAction("duplicate", drawer.id)}>
                        Duplicate
                      </s-button>
                      <s-button icon="delete" tone="critical" onClick={() => onDelete(drawer)}>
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

export default function CartHome() {
  const data = useLoaderData<typeof loader>();
  const fetcher = useFetcher<typeof action>();
  const navigation = useNavigation();
  const create = useFetcher<typeof action>();
  const [deleting, setDeleting] = useState<DrawerItem | null>(null);
  const [renaming, setRenaming] = useState<DrawerItem | null>(null);
  const [name, setName] = useState("");
  const deleteModal = useRef<HTMLElementTagNameMap["s-modal"]>(null);
  const renameModal = useRef<HTMLElementTagNameMap["s-modal"]>(null);
  const creating = create.state !== "idle" || navigation.state === "loading" ? String(create.formData?.get("start") ?? "") : "";

  useEffect(() => {
    if (fetcher.state !== "idle" || !fetcher.data) return;
    if (fetcher.data.ok) {
      deleteModal.current?.hideOverlay();
      renameModal.current?.hideOverlay();
      shopify.toast.show(fetcher.data.message);
    } else shopify.toast.show(fetcher.data.error, { isError: true });
  }, [fetcher.state, fetcher.data]);

  // Creating redirects to the editor; anything else back here is an error: say so (it used to fail silently).
  useEffect(() => {
    if (create.state !== "idle" || !create.data) return;
    if (!create.data.ok) shopify.toast.show(create.data.error, { isError: true });
  }, [create.state, create.data]);

  const act = (intent: string, id: string, extra: Record<string, string> = {}) => fetcher.submit({ intent, id, ...extra }, { method: "post" });
  const start = (value: string) => create.submit({ intent: "create", start: value }, { method: "post" });
  const gallery = data.templates.filter((template) => template.id !== "canvas");
  const [filter, setFilter] = useState<Filter>("all");
  const matches = (template: TemplateItem, key: Filter) =>
    key === "all" ? true : key === "proven" || key === "style" ? template.group === key : templateFeatures(template.design).includes(key);
  const shown = gallery.filter((template) => matches(template, filter));
  const featureFilters = (Object.keys(FEATURE_LABELS) as Feature[])
    .map((feature) => ({ key: feature, label: FEATURE_LABELS[feature], count: gallery.filter((template) => matches(template, feature)).length }))
    // A chip that keeps (almost) every template filters nothing.
    .filter((item) => item.count > 0 && item.count < gallery.length * 0.85);
  const filters: { key: Filter; label: string; count: number }[] = [
    { key: "all" as Filter, label: "All", count: gallery.length },
    { key: "proven" as Filter, label: "🏆 Proven layouts", count: gallery.filter((template) => template.group === "proven").length },
    { key: "style" as Filter, label: "Style templates", count: gallery.filter((template) => template.group === "style").length },
    ...featureFilters,
  ].filter((item) => item.key === "all" || item.count > 0);
  const toTemplates = () => document.getElementById("cart-templates")?.scrollIntoView({ behavior: "smooth", block: "start" });
  const [previewing, setPreviewing] = useState<string | null>(null);
  const previewingRef = useRef(previewing);
  previewingRef.current = previewing;
  const previewName = data.templates.find((template) => template.id === previewing)?.name ?? "Template";

  const openPreview = (id: string) => {
    setPreviewing(id);
    const modal = document.getElementById(PREVIEW_MODAL) as MaxModal | null;
    if (!modal) return;
    modal.src = `/app/cart-template/${encodeURIComponent(id)}?filter=${filter === "proven" || filter === "style" ? filter : "all"}`;
    if (modal.show) void modal.show();
    else void shopify.modal.show(PREVIEW_MODAL);
  };
  const chooseFromPreview = (id: string | null) => {
    if (!id) return;
    const modal = document.getElementById(PREVIEW_MODAL) as MaxModal | null;
    void modal?.hide?.();
    start(id);
  };
  const chooseFromPreviewRef = useRef(chooseFromPreview);
  chooseFromPreviewRef.current = chooseFromPreview;

  // The preview modal tells us which template it shows (its arrows flip through them).
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const message = event.data as { type?: string; id?: string } | null;
      if (message?.type === "elx:cart-template-view" && message.id) setPreviewing(message.id);
      if (message?.type === "elx:cart-template-use" && message.id) chooseFromPreviewRef.current(message.id);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  return (
    <s-page heading="Cart drawer" inlineSize="large">
      <s-button slot="primary-action" variant="primary" onClick={toTemplates}>
        New drawer
      </s-button>
      <s-stack gap="large-400" paddingBlock="large large-400">
        <section className="chm-hero" aria-labelledby="pvc-cart-title">
          <div className="chm-hero__main">
            <div className="chm-hero__copy">
              <span className="chm-hero__eyebrow">Cart drawer · {gallery.length} designs</span>
              <h2 id="pvc-cart-title" className="chm-hero__title">
                Find your <span className="chm-hero__brand">perfect cart</span>
              </h2>
              <p className="chm-hero__lead">
                Start from a ready-made template, a blank drawer or a free-form canvas. Every template comes filled in and works just like
                on your store, so open the preview and try the rewards bar, the gift and the checkout right here.
              </p>
            </div>
            <div className="chm-hero__stage">
              <p className="chm-hero__say">
                <strong>Hi, I&apos;m ELX!</strong> Not sure where to start? Pick a proven layout: each one won a real A/B test.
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

        <StatusCard data={data} />
        {data.drawers.length > 0 && (
          <DrawersTable
            drawers={data.drawers}
            onAction={act}
            onDelete={(drawer) => {
              setDeleting(drawer);
              deleteModal.current?.showOverlay();
            }}
            onRename={(drawer) => {
              setRenaming(drawer);
              setName(drawer.name);
              renameModal.current?.showOverlay();
            }}
          />
        )}

        <StartChoices pending={creating} onTemplates={toTemplates} onBlank={() => start("blank")} onCanvas={() => start("canvas")} />

        <div id="cart-templates" className="chm-anchor">
          <s-section heading="Choose a template" subheading="Filter by what you need, open the preview to try it, then use it as your starting point.">
            <s-text slot="supplemental" color="subdued">
              {shown.length} of {gallery.length}
            </s-text>
            <div className="chm-looks">
              <div className="chm-filters" role="group" aria-label="Filter templates">
                {filters.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    className="chm-filter"
                    aria-pressed={filter === item.key}
                    onClick={() => setFilter((current) => (current === item.key && item.key !== "all" ? "all" : item.key))}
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
                    item={template}
                    currency={data.currency}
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

      <ui-modal id={PREVIEW_MODAL} variant="max">
        <ui-title-bar title={previewName}>
          <button {...({ variant: "primary" } as object)} onClick={() => chooseFromPreview(previewingRef.current)}>
            Use this template
          </button>
        </ui-title-bar>
      </ui-modal>

      <s-modal id="cart-delete" heading={deleting ? `Delete “${deleting.name}”?` : "Delete drawer?"} ref={deleteModal}>
        <s-paragraph>
          {deleting?.isLive ? "This drawer is live: deleting it brings your theme's own cart back. " : ""}You can&apos;t undo this.
        </s-paragraph>
        <s-button
          slot="primary-action"
          variant="primary"
          tone="critical"
          loading={fetcher.state !== "idle" || undefined}
          onClick={() => deleting && act("delete", deleting.id)}
        >
          Delete drawer
        </s-button>
        <s-button slot="secondary-actions" commandFor="cart-delete" command="--hide">
          Cancel
        </s-button>
      </s-modal>

      <s-modal id="cart-rename" heading="Rename drawer" ref={renameModal}>
        <PolarisField label="Name (only you see it)" value={name} maxLength={80} onValue={setName} />
        <s-button
          slot="primary-action"
          variant="primary"
          disabled={!name.trim() || undefined}
          loading={fetcher.state !== "idle" || undefined}
          onClick={() => renaming && act("rename", renaming.id, { name })}
        >
          Save
        </s-button>
        <s-button slot="secondary-actions" commandFor="cart-rename" command="--hide">
          Cancel
        </s-button>
      </s-modal>
    </s-page>
  );
}
