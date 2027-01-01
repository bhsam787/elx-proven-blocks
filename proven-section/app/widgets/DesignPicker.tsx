import { useEffect, useRef, useState } from "react";
import { ThumbFrame } from "../components/ThumbFrame";
import type { Settings } from "./settingDefs";
import { currentLayout, type SectionTemplate } from "./templates";

/** Previews per section type, kept for the session (one request per type). */
const THUMBS = new Map<string, Promise<Record<string, string | null>>>();
function loadThumbs(type: string) {
  let pending = THUMBS.get(type);
  if (!pending) {
    pending = fetch(`/app/api/template-thumbs?type=${encodeURIComponent(type)}`)
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error(`Status ${response.status}`))))
      .then((data: { items: { id: string; html: string | null }[] }) =>
        Object.fromEntries(data.items.map((item) => [item.id, item.html])),
      )
      .catch(() => {
        // Not kept: the next time the tab opens, it is tried again.
        THUMBS.delete(type);
        return {};
      });
    THUMBS.set(type, pending);
  }
  return pending;
}

/** Inner height of a small tile's stage (.pve-dtile__stage: 112px minus 2 × 4px padding). The preview must not be taller than its box, or it is centred out of view. */
const TILE_HEIGHT = 104;

function Preview({ html, loaded, name, height }: { html?: string | null; loaded: boolean; name: string; height: number }) {
  if (html) return <ThumbFrame html={html} title={`${name} preview`} width={390} height={height} />;
  // Polaris' s-spinner / s-text are display: contents, so they can't be centred themselves: a box does it.
  return (
    <span className="pve-dload">
      {loaded ? <s-text color="subdued">Preview unavailable</s-text> : <s-spinner accessibilityLabel="Loading preview" />}
    </span>
  );
}

/**
 * Editor (Content tab): the designs made for this section. Small tiles in the
 * settings column, and "Browse designs" opens them large in a modal. Picking
 * one applies it to the section being edited (Undo works as usual).
 */
export function DesignPicker({
  type,
  sectionName,
  settings,
  designs,
  onApply,
  onReset,
}: {
  type: string;
  sectionName: string;
  settings: Settings;
  /** The section's designs, Original first (from the editor's loader: the full list is 79 KB). */
  designs: SectionTemplate[];
  onApply: (design: SectionTemplate) => void;
  /** "Reset to proven defaults" in the card's header. */
  onReset?: () => void;
}) {
  const [thumbs, setThumbs] = useState<Record<string, string | null> | null>(null);
  const modal = useRef<HTMLElementTagNameMap["s-modal"]>(null);
  // The card clicked in the pop-up: it gets the border, but only "Use this layout" applies it and closes (user, 2026-12-25).
  const [picked, setPicked] = useState<string | null>(null);
  useEffect(() => {
    const element = modal.current as unknown as HTMLElement | null;
    const reset = () => setPicked(null);
    element?.addEventListener("hide", reset);
    return () => element?.removeEventListener("hide", reset);
  }, []);

  useEffect(() => {
    if (!designs.length) return;
    let live = true;
    loadThumbs(type).then((result) => live && setThumbs(result));
    return () => {
      live = false;
    };
  }, [type, designs.length]);

  if (!designs.length) return null;
  const current = currentLayout(settings, designs)?.id;
  const modalId = `pve-designs-${type}`;

  const apply = (design: SectionTemplate, fromModal = false) => {
    onApply(design);
    setPicked(null);
    if (fromModal) modal.current?.hideOverlay();
    shopify.toast.show(`${design.name} layout applied. Your own content and colors stay.`);
  };

  return (
    <s-section heading="Layout">
      {onReset && (
        <s-button
          slot="secondary-actions"
          variant="tertiary"
          onClick={onReset}
          accessibilityLabel="Reset to proven defaults: back to the settings that won the tests"
        >
          Reset to proven defaults
        </s-button>
      )}
      <s-button
        slot="secondary-actions"
        variant="secondary"
        icon="maximize"
        commandFor={modalId}
        command="--show"
        accessibilityLabel={`Compare all ${designs.length} layouts in large previews`}
      >
        {`Compare all ${designs.length}`}
      </s-button>
      {/* A compact strip of small thumbnails, so the settings start on the first screen (re-QA 21 Dec). */}
      <s-stack gap="small-200">
        <div className="pve-dtiles" role="group" aria-label={`Layouts for ${sectionName}. Pick one, then edit the text and colors below.`}>
          {designs.map((design) => {
            const isCurrent = current === design.id;
            return (
              <button
                key={design.id}
                type="button"
                className={`pve-dtile${isCurrent ? " is-current" : ""}`}
                aria-pressed={isCurrent}
                aria-label={`${design.name}: ${design.blurb}`}
                onClick={() => apply(design)}
              >
                <span className="pve-dtile__stage">
                  <Preview html={thumbs?.[design.id]} loaded={!!thumbs} name={design.name} height={TILE_HEIGHT} />
                </span>
                <span className="pve-dtile__name" title={design.name}>
                  {isCurrent && <s-icon type="check-circle" size="small" />}
                  <span className="pve-dtile__label">{design.name}</span>
                </span>
              </button>
            );
          })}
        </div>
      </s-stack>

      <s-modal ref={modal as never} id={modalId} size="large-100" heading={`Layouts for ${sectionName}`}>
        <div className="pve-dmodal">
          {designs.map((design) => {
            const isCurrent = current === design.id;
            const isPicked = (picked ?? current) === design.id;
            return (
              // Clicking anywhere on a card (preview included) selects it; "Use this layout" applies it and closes.
              // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions
              <article
                key={design.id}
                className={`pve-dcard${isPicked ? " is-current" : ""}`}
                onClick={() => setPicked(design.id)}
                onDoubleClick={() => !isCurrent && apply(design, true)}
              >
                <div className="pve-dcard__stage">
                  <Preview html={thumbs?.[design.id]} loaded={!!thumbs} name={design.name} height={230} />
                </div>
                <div className="pve-dcard__info">
                  <s-stack gap="small-200">
                    <s-stack direction="inline" gap="small-200" alignItems="center">
                      <s-heading>{design.name}</s-heading>
                      {isCurrent && <s-badge tone="success">Current</s-badge>}
                    </s-stack>
                    <s-text color="subdued">{design.blurb}</s-text>
                  </s-stack>
                  {/* Only the selected card's button is black, so one action stands out instead of a row of them. */}
                  <s-button
                    variant={!isCurrent && isPicked ? "primary" : "secondary"}
                    icon={isCurrent ? "check-circle" : undefined}
                    disabled={isCurrent || undefined}
                    onClick={(event: Event) => {
                      event.stopPropagation();
                      apply(design, true);
                    }}
                  >
                    {isCurrent ? "In use" : "Use this layout"}
                  </s-button>
                </div>
              </article>
            );
          })}
        </div>
      </s-modal>
    </s-section>
  );
}
