import { WIDGET_DEFS } from "../widgets/registry";
import type { SectionDef } from "./catalog";
import type { LibraryEntry } from "./proof";
import type { PopularEntry } from "./research";

/**
 * What a section card and the library filters need, and nothing more. Server only: the browser
 * gets the section's accent colour from here instead of loading every settings form (580 KB).
 */
const card = (section: SectionDef) => ({
  id: section.id,
  name: section.name,
  tagline: section.tagline,
  pitch: section.pitch,
  principle: section.principle,
  goal: section.goal,
  page: section.page,
  accent: WIDGET_DEFS[section.id]?.settings.find((setting) => setting.id === "accent_color")?.default,
});

export const libraryCard = (entry: LibraryEntry) => {
  const { wins, brands, medianLift, liftSeries, storeWins } = entry.proof;
  return { ...card(entry), trending: entry.trending, trendScore: entry.trendScore, proof: { wins, brands, medianLift, liftSeries, storeWins } };
};

export const popularCard = (entry: PopularEntry) => {
  const { level, hook, popularity, findings } = entry.research;
  return { ...card(entry), storeWins: entry.storeWins, research: { level, hook, popularity, findings } };
};

export type LibraryCard = ReturnType<typeof libraryCard>;
export type PopularCard = ReturnType<typeof popularCard>;
