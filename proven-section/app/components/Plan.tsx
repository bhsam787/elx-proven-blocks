/** The merchant's plan in the admin: the Free plan's 3 places, "Make it live", and upgrade notes. */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useFetcher, useRouteLoaderData } from "react-router";
import type { loader as appLoader } from "../routes/app";
import type { action as planAction } from "../routes/app.api.plan";
import { FREE_SECTIONS, OPEN_LIMITS, PLAN_NAME, planWith, type PlanLimits } from "../plans";
import type { PlanView } from "../services/plan-state.server";
import { SWAP_DAYS, type SlotsView, type SlotView } from "../utils/freeSlots";

const OPEN: PlanView = { plan: "open", limits: OPEN_LIMITS, billing: false, canTry: false, switching: false, yearly: false, trialEndsAt: null, endsAt: null, next: null, slots: null };

/** The shop's plan (from the app layout, so every page has it without asking again). */
export const usePlan = (): PlanView => (useRouteLoaderData<typeof appLoader>("routes/app")?.plan as PlanView | undefined) ?? OPEN;

/** Is this section on the store? On paid plans every section is. */
export const isPicked = (plan: PlanView, id: string) => !plan.slots || plan.slots.slots.some((slot) => slot.widgetId === id);

// One time zone for server and browser, or the first paint differs.
export const dateText = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "UTC" });

/** One line: how the 3 free places stand. */
function slotsText(slots: SlotsView) {
  const left = slots.total - slots.used;
  if (left) return `${slots.used} of ${slots.total} free sections used. ${left === 1 ? "1 place is" : `${left} places are`} open.`;
  return `All ${slots.total} free sections used. ${slots.canSwap ? "You can swap 1 of them now." : `Next swap on ${dateText(slots.nextSwapAt!)}.`}`;
}

/** What the merchant can do with a place. */
function slotNote(slot: SlotView, slots: SlotsView) {
  if (slot.state === "empty") return "Open: put any section here";
  if (slot.graceUntil) return `Change it freely until ${dateText(slot.graceUntil)}`;
  const swap = slots.canSwap ? "Can be swapped" : `Next swap ${dateText(slots.nextSwapAt!)}`;
  return slot.state === "gone" ? `Deleted, the place stays used. ${swap}` : swap;
}

/** The rule, in the same words everywhere. */
function FreeRules() {
  return (
    <ol className="pm-rules">
      <li>
        <b>Pick any {FREE_SECTIONS} sections.</b> The whole library is open to you. They stay live for as long as you like, for $0.
      </li>
      <li>
        <b>Not sure yet? You have 24 hours.</b> In the first day after a section goes live you can put another one in its place.
      </li>
      <li>
        <b>After that, swap 1 section every {SWAP_DAYS} days.</b> Swaps you don&apos;t use don&apos;t add up. Deleting a section or switching it off doesn&apos;t open its place.
      </li>
      <li>
        <b>Edit as much as you want.</b> Texts, photos, design, translations and custom data of a live section never count as a swap. All other sections stay as drafts: you can build and preview them.
      </li>
    </ol>
  );
}

/** The extra step on Free in "Live in a few steps": it says how many places are left. */
export function DraftStep() {
  const { slots } = usePlan();
  if (!slots) return null;
  return <li>Click Make it live: it becomes one of your {slots.total} free sections. {slotsText(slots)}</li>;
}

/** The 3 places at a glance, with the rule. Shown on Free only. `plan`: the page's own, when it reads the plan itself. */
export function FreeSlotsCard({ upgrade = true, plan }: { upgrade?: boolean; plan?: PlanView }) {
  const known = usePlan();
  const { slots, switching } = plan ?? known;
  // Mid-switch and nothing picked yet: 3 empty places would be wrong.
  if (!slots || (switching && !slots.used)) return null;
  const choosing = slots.slots.find((slot) => slot.graceUntil && Date.parse(slot.graceUntil) - Date.now() > 25 * 36e5);
  return (
    <s-section heading="Your 3 free sections" subheading={slotsText(slots)}>
      {upgrade && (
        <s-button slot="secondary-actions" href="/app/pricing">
          Get unlimited sections
        </s-button>
      )}
      <s-stack gap="base">
        {choosing?.graceUntil && (
          <s-banner tone="info" heading={`Choose which 3 stay live by ${dateText(choosing.graceUntil)}`}>
            <s-paragraph>
              You&apos;re on the Free plan now. We kept the sections your shoppers see most; the others are saved as drafts. To change one, open a draft and click “Make it live”. Until {dateText(choosing.graceUntil)} this doesn&apos;t use your swap.
            </s-paragraph>
          </s-banner>
        )}
        <ul className="pm-slots">
          {slots.slots.map((slot) => (
            <li key={slot.slot} className={`pm-slot is-${slot.state}`}>
              <span className="pm-slot__n" aria-hidden="true">
                {slot.slot}
              </span>
              <div>
                {slot.widgetId ? <Link to={`/app/widgets/${slot.widgetId}`}>{slot.name}</Link> : <b>{slot.state === "gone" ? slot.name : "Free place"}</b>}
                <small>{slotNote(slot, slots)}</small>
              </div>
            </li>
          ))}
        </ul>
        <details className="pm-rulesbox" open={slots.used === 0}>
          <summary>How the 3 free sections work</summary>
          <FreeRules />
        </details>
      </s-stack>
    </s-section>
  );
}

/**
 * "Make it live" for a draft: says what it uses before it happens. Render `modal` once on the
 * page and call `open` from any button.
 */
export function useMakeLive(onLive?: (id: string) => void) {
  const { slots } = usePlan();
  const fetcher = useFetcher<typeof planAction>();
  const ref = useRef<HTMLElementTagNameMap["s-modal"]>(null);
  const [target, setTarget] = useState<{ id: string; name: string } | null>(null);
  const [replace, setReplace] = useState<number | null>(null);
  const [error, setError] = useState("");
  const busy = fetcher.state !== "idle";
  const done = useRef(onLive);
  done.current = onLive;
  const asked = useRef("");
  useEffect(() => {
    if (fetcher.state !== "idle" || !fetcher.data || !asked.current) return;
    const id = asked.current;
    asked.current = "";
    if (fetcher.data.ok) {
      ref.current?.hideOverlay();
      shopify.toast.show(fetcher.data.message, { duration: 6000 });
      done.current?.(id);
    } else setError(fetcher.data.error);
  }, [fetcher.state, fetcher.data]);

  const open = (widget: { id: string; name: string }) => {
    setTarget(widget);
    setReplace(null);
    setError("");
    ref.current?.showOverlay();
  };
  const free = slots?.slots.find((slot) => slot.state === "empty");
  const changeable = (slot: SlotView) => Boolean(slot.graceUntil) || Boolean(slots?.canSwap);
  const blocked = Boolean(slots) && !free && !slots!.slots.some(changeable);
  const chosen = slots?.slots.find((slot) => slot.slot === replace);
  const confirm = () => {
    if (!target || busy) return;
    if (!free && !chosen) return setError("Choose the section it replaces.");
    setError("");
    asked.current = target.id;
    void fetcher.submit({ intent: "live", id: target.id, ...(chosen ? { replace: String(chosen.slot) } : {}) }, { method: "post", action: "/app/api/plan" });
  };

  const modal = slots ? (
    <s-modal id="pv-make-live" heading={blocked ? "Your 3 free sections are in use" : `Make “${target?.name ?? "this section"}” live?`} ref={ref}>
      <s-stack gap="base">
        {blocked ? (
          <s-paragraph>
            You already swapped a section this month. The next swap is on <strong>{dateText(slots.nextSwapAt!)}</strong>. “{target?.name}” stays saved as a draft, and you can keep editing it. On Growth every section can be live at once.
          </s-paragraph>
        ) : free ? (
          <>
            <s-paragraph>
              It takes place <strong>{free.slot} of {slots.total}</strong> on your Free plan and stays live for as long as you like.
            </s-paragraph>
            <s-unordered-list>
              <s-list-item>For the next 24 hours you can still put another section in its place.</s-list-item>
              <s-list-item>After that you can swap 1 section every {SWAP_DAYS} days.</s-list-item>
              <s-list-item>You can always edit it. That never counts as a swap.</s-list-item>
            </s-unordered-list>
          </>
        ) : (
          <>
            <s-paragraph>Your {slots.total} free places are in use. Which section should it replace? The replaced one goes off your store and stays saved as a draft.</s-paragraph>
            <fieldset className="pm-pick" disabled={busy}>
              <legend className="pm-visually-hidden">Section to replace</legend>
              {slots.slots.map((slot) => (
                <label key={slot.slot} aria-label={slot.name ?? undefined} htmlFor={`pv-replace-${slot.slot}`} className={changeable(slot) ? undefined : "is-locked"}>
                  <input type="radio" id={`pv-replace-${slot.slot}`} name="pv-replace" checked={replace === slot.slot} disabled={!changeable(slot)} onChange={() => setReplace(slot.slot)} />
                  <span>
                    <b>{slot.name}</b>
                    <small>{slot.graceUntil ? `Free change until ${dateText(slot.graceUntil)}, no swap used` : slots.canSwap ? `Uses your swap: the next one is ${SWAP_DAYS} days later` : `Locked until ${dateText(slots.nextSwapAt!)}`}</small>
                  </span>
                </label>
              ))}
            </fieldset>
          </>
        )}
        {error && <s-banner tone="critical">{error}</s-banner>}
      </s-stack>
      {blocked ? (
        <s-button slot="primary-action" variant="primary" href="/app/pricing">
          See plans
        </s-button>
      ) : (
        <s-button slot="primary-action" variant="primary" loading={busy || undefined} disabled={(!free && !chosen) || undefined} onClick={confirm}>
          {free ? "Make it live" : "Replace and make it live"}
        </s-button>
      )}
      <s-button slot="secondary-actions" commandFor="pv-make-live" command="--hide">
        Cancel
      </s-button>
    </s-modal>
  ) : null;
  return { open, modal, busy };
}

/** Shown when the plan doesn't have a feature: what it is, on which plan, one button. Nothing otherwise. */
export function PlanNote({ allows, heading, children }: { allows: (limits: PlanLimits) => boolean; heading: (plan: string) => string; children: ReactNode }) {
  const { limits } = usePlan();
  if (allows(limits)) return null;
  return (
    <s-banner tone="info" heading={heading(PLAN_NAME[planWith(allows)])}>
      <s-paragraph>{children}</s-paragraph>
      <s-button slot="secondary-actions" href="/app/pricing">
        See plans
      </s-button>
    </s-banner>
  );
}

/** React 18 doesn't know `inert` yet: as a plain attribute it keeps mouse, keyboard and screen readers out. */
const INERT = { inert: "" } as object;

/**
 * For a tool the plan doesn't have at all: it stays visible as a faded example that can't be used,
 * with a card on top that says which plan has it. Saved results belong outside it.
 */
export function PlanLock({ allows, heading, text, children }: { allows: (limits: PlanLimits) => boolean; heading: (plan: string) => string; text: ReactNode; children: ReactNode }) {
  const { limits } = usePlan();
  if (allows(limits)) return <>{children}</>;
  return (
    <div className="pm-lock">
      <div className="pm-lock__content" {...INERT}>
        {children}
      </div>
      <div className="pm-lock__over">
        <div className="pm-lock__card">
          <span className="pm-lock__icon" aria-hidden="true">
            <s-icon type="lock" />
          </span>
          <h3>{heading(PLAN_NAME[planWith(allows)])}</h3>
          <p>{text}</p>
          <s-button variant="primary" href="/app/pricing">
            See plans
          </s-button>
        </div>
      </div>
    </div>
  );
}
