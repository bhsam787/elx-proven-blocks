/**
 * Top of the Bundles page: one line with the one thing to know or do now
 * (nothing at all while no bundle is active: making one comes first).
 */
import { useEffect, useState, type ReactNode } from "react";
import { useRevalidator } from "react-router";

export interface BundleSetup {
  scope: boolean;
  discount: "active" | "inactive" | "missing" | "error";
  message?: string;
}

interface Props {
  setup: BundleSetup;
  /** Bundles shoppers can get now. */
  active: number;
  /** The block is on the live theme's product page; null = we couldn't read the theme. */
  placed: boolean | null;
  themeName: string | null;
  blockUrl: string;
  /** A product page that shows a bundle. */
  viewUrl: string;
  /** A new check of the live theme is on its way. */
  looking: boolean;
}

function Row({ icon, title, badge, text, children }: { icon: "package" | "discount"; title: string; badge?: ReactNode; text: string; children: ReactNode }) {
  return (
    <s-section accessibilityLabel="Bundles on your store">
      <div className="pvc-live">
        <span className="pvc-live__icon" aria-hidden="true">
          <s-icon type={icon} />
        </span>
        <div className="pvc-live__text">
          <s-stack direction="inline" gap="small-200" alignItems="center">
            <s-heading>{title}</s-heading>
            {badge}
          </s-stack>
          <s-paragraph color="subdued">{text}</s-paragraph>
        </div>
        <div className="pvc-live__actions">{children}</div>
      </div>
    </s-section>
  );
}

export function BundleStatus({ setup, active, placed, themeName, blockUrl, viewUrl, looking }: Props) {
  const revalidator = useRevalidator();
  const checking = looking || revalidator.state !== "idle";
  const [asking, setAsking] = useState(false);
  const [opened, setOpened] = useState(false);
  // A failed check says nothing about the permission.
  const needsScope = !setup.scope && setup.discount !== "error";
  const theme = themeName ?? "your live theme";

  // Back from the theme editor: look again by itself.
  useEffect(() => {
    if (!opened || placed) return;
    const onShow = () => {
      if (document.visibilityState === "visible") void revalidator.revalidate();
    };
    document.addEventListener("visibilitychange", onShow);
    return () => document.removeEventListener("visibilitychange", onShow);
  }, [opened, placed, revalidator]);

  const ask = async () => {
    setAsking(true);
    try {
      const answer = await shopify.scopes.request(["write_discounts"]);
      if (answer.result === "granted-all") {
        shopify.toast.show("Permission approved. Bundle prices now apply at checkout.");
        void revalidator.revalidate();
      }
    } catch {
      shopify.toast.show("Couldn't ask for the permission. Reload the app and try again.", { isError: true });
    } finally {
      setAsking(false);
    }
  };

  // Shoppers would see a bundle price they don't pay: this comes before anything else.
  const priceProblem =
    setup.discount === "error" || (!needsScope && active > 0 && setup.discount !== "active") ? (
      <s-banner tone={setup.discount === "error" ? "warning" : "critical"} heading={setup.discount === "error" ? "We couldn't check the bundle discount" : "Bundle prices don't apply at checkout"}>
        <s-paragraph>
          {setup.discount === "inactive"
            ? "The automatic “ELX Bundles” discount is turned off, so shoppers pay the full price. Turn it on in Discounts."
            : setup.discount === "missing"
              ? "The automatic “ELX Bundles” discount is gone, so shoppers pay the full price. Open a bundle and publish it again to bring it back."
              : "Reload the page in a moment."}
        </s-paragraph>
        {setup.discount === "inactive" && (
          <s-button slot="secondary-actions" href="shopify://admin/discounts" target="_top">
            Open Discounts
          </s-button>
        )}
      </s-banner>
    ) : null;

  const bundles = active === 1 ? "1 bundle is active" : `${active} bundles are active`;
  let row: ReactNode = null;
  if (needsScope)
    row = (
      <Row icon="discount" title="Allow bundle prices at checkout" badge={<s-badge tone="warning">Needs permission</s-badge>} text="Approve the discounts permission, so shoppers pay the price they see on the bundle.">
        <s-button variant="primary" loading={asking || undefined} onClick={() => void ask()}>
          Approve permission
        </s-button>
      </Row>
    );
  else if (active > 0 && placed === false)
    row = (
      <Row
        icon="package"
        title={active === 1 ? "Shoppers can't see your active bundle yet" : `Shoppers can't see your ${active} active bundles yet`}
        text={
          opened
            ? `Drag “ELX Bundle” above the Add to cart button and press Save. It isn't saved in ${theme} yet.`
            : "Add the “ELX Bundle” block to your product page once. Each bundle then shows on its own products by itself."
        }
      >
        {opened && (
          <s-button icon="refresh" loading={checking || undefined} onClick={() => void revalidator.revalidate()}>
            Check again
          </s-button>
        )}
        {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions */}
        <div onClick={() => setOpened(true)}>
          <s-button href={blockUrl} target="_blank" icon="external" variant={opened ? "secondary" : "primary"}>
            Add to product page
          </s-button>
        </div>
      </Row>
    );
  else if (active > 0)
    row = (
      <Row
        icon="package"
        title={bundles}
        badge={placed && !priceProblem ? <s-badge tone="success">Live</s-badge> : undefined}
        text={
          (placed
            ? `${active === 1 ? "It shows on its" : "They show on their"} product pages in ${theme}.`
            : "We can't read your theme right now. If shoppers don't see your bundles, add the “ELX Bundle” block to your product page.") +
          (setup.discount === "active" ? " Bundle prices apply in the cart and at checkout." : "")
        }
      >
        {placed === null && (
          <s-button href={blockUrl} target="_blank" icon="external">
            Add to product page
          </s-button>
        )}
        <s-button href={viewUrl} target="_blank" icon="external">
          See it on your store
        </s-button>
      </Row>
    );
  if (!row && !priceProblem) return null;
  return (
    <s-stack gap="base">
      {priceProblem}
      {row}
    </s-stack>
  );
}
