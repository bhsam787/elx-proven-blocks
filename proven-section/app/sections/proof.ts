import proofData from "../data/proof.json";
import { SECTIONS, isPopular, isRetired, type SectionDef } from "./catalog";

export interface ProofExample {
  title: string;
  industry: string;
  lift: number;
  device: string;
  days: number | null;
  year: number | null;
}

export interface Proof {
  wins: number;
  fullWins: number;
  brands: number;
  industries: string[];
  /** Start dates of the winning tests (YYYY-MM-DD), newest first; a few tests have no known date. */
  winDates: string[];
  measured: number;
  medianLift: number | null;
  bestLift: number | null;
  medianDays: number | null;
  /** Start date of the most recent winning test (YYYY-MM-DD). */
  latest: string | null;
  pages: Record<string, number>;
  liftSeries: number[];
  examples: ProofExample[];
  hypotheses: string[];
  /** How many of the wins come from stores using the app (missing = none, see storeProof.ts). */
  storeWins?: number;
}

export interface Summary {
  winningTests: number;
  brands: number;
  industries: number;
  testsRun: number;
  medianLift: number;
  measured: number;
  since: number;
  generatedAt: string;
  /** Stores using the app with a win in these totals, and the year of the newest one (missing = none). */
  stores?: number;
  latestYear?: number;
}

const data = proofData as unknown as {
  summary: Summary;
  sections: Record<string, Proof>;
};

/** Echologyx's own tests only: loaders read `loadProof()` (store-proof.server.ts) instead. */
export const SUMMARY = data.summary;

const EMPTY: Proof = {
  wins: 0,
  fullWins: 0,
  brands: 0,
  industries: [],
  winDates: [],
  measured: 0,
  medianLift: null,
  bestLift: null,
  medianDays: null,
  latest: null,
  pages: {},
  liftSeries: [],
  examples: [],
  hypotheses: [],
};

/**
 * Thin evidence: fewer than 3 winning tests, or every win from one brand.
 * Such sections stay in the library with an honest "Early evidence" label.
 */
export function isEarlyEvidence(proof: Pick<Proof, "wins" | "brands">) {
  return proof.wins < 3 || proof.brands <= 1;
}

export function proofFor(id: string): Proof {
  return data.sections[id] ?? EMPTY;
}

export interface LibraryEntry extends SectionDef {
  proof: Proof;
  /** Ranks "trending": see `heatOf`. */
  trendScore: number;
  trending: boolean;
}

/** A win counts half as much every 9 months. */
const HALF_LIFE_DAYS = 270;
/**
 * How much a section is winning lately: every winning test counts, newer ones more. It is
 * worked out today, not when the data was built, so the order moves as time passes and as
 * new test results come in.
 */
function heatOf(proof: Pick<Proof, "winDates">) {
  // Whole days: every score worked out today is the same.
  const today = Math.floor(Date.now() / 864e5) * 864e5;
  return proof.winDates.reduce((sum, date) => sum + 0.5 ** (Math.max(0, today - Date.parse(date)) / 864e5 / HALF_LIFE_DAYS), 0);
}

/** Every proven section with its proof, trending ones flagged (top 4). Popular sections live on their own page. */
export function libraryEntries(proofOf: (id: string) => Proof = proofFor): LibraryEntry[] {
  const scored = SECTIONS.filter((section) => !isPopular(section) && !isRetired(section.id)).map((section) => {
    const proof = proofOf(section.id);
    return { ...section, proof, trendScore: heatOf(proof), trending: false };
  });
  const top = scored
    .filter((entry) => !isEarlyEvidence(entry.proof))
    .sort((a, b) => b.trendScore - a.trendScore)
    .slice(0, 4)
    .map((entry) => entry.id);
  return scored.map((entry) => ({ ...entry, trending: top.includes(entry.id) }));
}

/** 0.0287 → "+2.9%" */
export function pct(value: number | null | undefined, digits = 1) {
  if (value === null || value === undefined) return "–";
  const sign = value > 0 ? "+" : value < 0 ? "−" : "";
  return `${sign}${Math.abs(value * 100).toFixed(digits)}%`;
}
