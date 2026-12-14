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
import { TemplateCard, type TemplateItem } from "../components/cart-gallery";
import { Ago } from "../cart/Ago";
import { PolarisField, Segmented } from "../widgets/SettingsForm";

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
type Filter = "proven" | "style" | "all";
type MaxModal = HTMLElement & { src?: string; show?: () => Promise<void>; hide?: () => Promise<void> };
const PREVIEW_MODAL = "cart-template-preview";
type DrawerItem = Data["drawers"][number];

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
                  <Link to={`/app/cart/${drawer.id}`} className="pvc-tablelink">
                    {drawer.name}
                  </Link>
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
  const create = useFetcher();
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

  const act = (intent: string, id: string, extra: Record<string, string> = {}) => fetcher.submit({ intent, id, ...extra }, { method: "post" });
  const start = (value: string) => create.submit({ intent: "create", start: value }, { method: "post" });
  const gallery = data.templates.filter((template) => template.id !== "canvas");
  const hasProven = gallery.some((template) => template.group === "proven");
  const [filter, setFilter] = useState<Filter>(hasProven ? "proven" : "all");
  const shown = gallery.filter((template) => filter === "all" || template.group === filter);
  const [previewing, setPreviewing] = useState<string | null>(null);
  const previewingRef = useRef(previewing);
  previewingRef.current = previewing;
  const previewName = data.templates.find((template) => template.id === previewing)?.name ?? "Template";

  const openPreview = (id: string) => {
    setPreviewing(id);
    const modal = document.getElementById(PREVIEW_MODAL) as MaxModal | null;
    if (!modal) return;
    modal.src = `/app/cart-template/${encodeURIComponent(id)}?filter=${filter}`;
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
      <s-button slot="primary-action" variant="primary" onClick={() => start(data.templates[0]?.id ?? "blank")}>
        New drawer
      </s-button>
      <s-stack gap="base">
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
        <s-section heading={data.drawers.length ? "Start a new drawer" : "Start your cart drawer"}>
          <div className="pcg">
            <div className="pcg__bar">
              <s-paragraph color="subdued">
                {filter === "proven"
                  ? "Each layout rebuilds a cart that won a real A/B test in our client work."
                  : filter === "style"
                    ? "Original looks, each built on the proven basics. Every color, block and text is editable."
                    : "Pick one, then make it yours. Nothing goes live until you publish."}
              </s-paragraph>
              {hasProven && (
                <Segmented
                  label="Template type"
                  value={filter}
                  onValue={(value) => setFilter(value as Filter)}
                  options={[
                    { value: "proven", label: "Proven layouts" },
                    { value: "style", label: "Style templates" },
                    { value: "all", label: "All" },
                  ]}
                />
              )}
            </div>
            <div className="pcg-grid">
              {shown.map((template) => (
                <TemplateCard
                  key={template.id}
                  item={template}
                  currency={data.currency}
                  busy={creating === template.id}
                  onPreview={() => openPreview(template.id)}
                  onUse={() => start(template.id)}
                />
              ))}
            </div>
            <div className="pcg-starts">
              <div className="pcg-start">
                <span className="pcg-start__icon" aria-hidden="true">
                  <s-icon type="layout-sidebar-right" />
                </span>
                <div className="pcg-start__text">
                  <s-text type="strong">Start blank</s-text>
                  <s-text color="subdued">The clean basics: rewards bar, items, totals, checkout.</s-text>
                </div>
                <s-button loading={creating === "blank" || undefined} onClick={() => start("blank")}>
                  Start blank
                </s-button>
              </div>
              <div className="pcg-start">
                <span className="pcg-start__icon" aria-hidden="true">
                  <s-icon type="paint-brush-flat" />
                </span>
                <div className="pcg-start__text">
                  <s-text type="strong">Start on canvas</s-text>
                  <s-text color="subdued">Place text, images and shapes freely above the proven footer.</s-text>
                </div>
                <s-button loading={creating === "canvas" || undefined} onClick={() => start("canvas")}>
                  Open canvas
                </s-button>
              </div>
            </div>
          </div>
        </s-section>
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
