import { FREE_SECTIONS } from "../plans";

/**
 * The Free plan's rule, in one place: any 3 sections are live for good. After 24 hours a pick
 * is locked, and one of them can be swapped every 30 days. Deleting or switching off a section
 * doesn't free its slot (else the picks could rotate through the whole library).
 */
export const GRACE_HOURS = 24;
export const SWAP_DAYS = 30;
/** After moving to Free from a paid plan: time to choose which 3 stay. */
export const CHOOSE_DAYS = 7;
const HOUR = 36e5;

export interface Slot {
  slot: number;
  widgetId: string;
  widgetName: string;
  graceUntil: Date;
}

export interface SlotView {
  slot: number;
  widgetId: string | null;
  /** The section's name; of a deleted one, the name it had. */
  name: string | null;
  /** empty: never used. gone: its section was deleted. */
  state: "live" | "gone" | "empty";
  /** Changeable without the monthly swap until then (ISO), or null. */
  graceUntil: string | null;
}

export interface SlotsView {
  total: number;
  used: number;
  slots: SlotView[];
  /** The monthly swap is available now. */
  canSwap: boolean;
  /** When the next swap is available (ISO), or null when it is now. */
  nextSwapAt: string | null;
}

export const nextSwapAt = (lastSwapAt: Date | null, now: Date) => {
  const next = lastSwapAt ? new Date(lastSwapAt.getTime() + SWAP_DAYS * 24 * HOUR) : null;
  return next && next > now ? next : null;
};

export function slotsView(slots: Slot[], names: Map<string, string>, lastSwapAt: Date | null, now = new Date()): SlotsView {
  const next = nextSwapAt(lastSwapAt, now);
  return {
    total: FREE_SECTIONS,
    used: slots.length,
    slots: Array.from({ length: FREE_SECTIONS }, (_, index): SlotView => {
      const slot = slots.find((one) => one.slot === index + 1);
      if (!slot) return { slot: index + 1, widgetId: null, name: null, state: "empty", graceUntil: null };
      const name = names.get(slot.widgetId);
      return {
        slot: slot.slot,
        widgetId: name === undefined ? null : slot.widgetId,
        name: name ?? slot.widgetName,
        state: name === undefined ? "gone" : "live",
        graceUntil: slot.graceUntil > now ? slot.graceUntil.toISOString() : null,
      };
    }),
    canSwap: !next,
    nextSwapAt: next?.toISOString() ?? null,
  };
}

export type Decision =
  /** `swap`: this uses the monthly swap. */
  | { ok: true; slot: number; graceUntil: Date; swap: boolean }
  | { ok: false; reason: "live" | "choose" | "wait"; nextSwapAt: Date | null };

/** May this section go live, and in which slot? `replace`: the slot the merchant gives up. */
export function decide(slots: Slot[], lastSwapAt: Date | null, widgetId: string, replace: number | null, now = new Date()): Decision {
  const next = nextSwapAt(lastSwapAt, now);
  if (slots.some((slot) => slot.widgetId === widgetId)) return { ok: false, reason: "live", nextSwapAt: next };
  const grace = new Date(now.getTime() + GRACE_HOURS * HOUR);
  const free = Array.from({ length: FREE_SECTIONS }, (_, index) => index + 1).find((n) => !slots.some((slot) => slot.slot === n));
  if (free) return { ok: true, slot: free, graceUntil: grace, swap: false };
  const old = slots.find((slot) => slot.slot === replace);
  if (!old) return { ok: false, reason: "choose", nextSwapAt: next };
  // Within the first day: no swap used, and the day isn't extended (else it could go on for ever).
  if (old.graceUntil > now) return { ok: true, slot: old.slot, graceUntil: old.graceUntil, swap: false };
  if (next) return { ok: false, reason: "wait", nextSwapAt: next };
  return { ok: true, slot: old.slot, graceUntil: grace, swap: true };
}
