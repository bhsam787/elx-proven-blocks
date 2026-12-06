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

export function researchFor(id: string): Research | null {
  return data.sections[id] ?? null;
}

export interface PopularEntry extends SectionDef {
  research: Research;
}

/** The popular sections with their research, in catalog order. */
export function popularEntries(): PopularEntry[] {
  return SECTIONS.filter(isPopular).flatMap((section) => {
    const research = researchFor(section.id);
    return research ? [{ ...section, research }] : [];
  });
}
