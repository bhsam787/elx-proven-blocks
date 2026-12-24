import researchData from "../data/research.json";
import { SECTIONS, isPopular, type SectionDef } from "./catalog";

/**
 * research: independent research supports the idea (MODERATE or better).
 * insight: relevant but thin or indirect research.
 * popular: no usable evidence; popular with merchants, said plainly.
 */
export type EvidenceLevel = "research" | "insight" | "popular";

interface Finding {
  stat?: string;
  text: string;
  source: string;
  year: number;
  url: string;
  kind: string;
}

export interface Research {
  level: EvidenceLevel;
  hook: string;
  popularity: { stat: string; label: string };
  findings: Finding[];
  tips: string[];
  caution?: string;
  ownTests?: string;
  related?: { id: string; line: string };
}

const data = researchData as unknown as { sections: Record<string, Research> };

export const LEVEL_LABEL: Record<EvidenceLevel, string> = {
  research: "Backed by research",
  insight: "Research insight",
  popular: "Popular pick",
};

export const LEVEL_NOTE: Record<EvidenceLevel, string> = {
  research: "Independent research supports this idea. Sources are linked.",
  insight: "Some related research points the same way, but it's thin or indirect.",
  popular: "A merchant favourite. No published test proves it lifts sales yet.",
};

/** A popular section a store has won an A/B test with (none of our own tests cover it). */
export const storeWinsText = (wins: number) => `won ${wins === 1 ? "an A/B test on a store" : `A/B tests on ${wins} stores`} using this app`;
/** The level's note; "no published test" is no longer the whole story once a store has won with it. */
export const levelNote = (level: EvidenceLevel, won = false) =>
  won && level === "popular" ? "A merchant favourite. No published research yet, but it has won on stores using this app." : LEVEL_NOTE[level];

export function researchFor(id: string): Research | null {
  return data.sections[id] ?? null;
}

export interface PopularEntry extends SectionDef {
  research: Research;
  /** Stores using the app that won an A/B test with it. */
  storeWins?: number;
}

/** The popular sections with their research, in catalog order. */
export function popularEntries(): PopularEntry[] {
  return SECTIONS.filter(isPopular).flatMap((section) => {
    const research = researchFor(section.id);
    return research ? [{ ...section, research }] : [];
  });
}
