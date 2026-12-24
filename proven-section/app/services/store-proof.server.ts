import prisma from "../db.server";
import tests from "../data/tests.json";
import { libraryEntries, proofFor, SUMMARY, type LibraryEntry, type Proof, type Summary } from "../sections/proof";
import { countStoreProof, listedWins, mergeProof, mergeSummary, NO_STORE_PROOF, type ListedTest, type StoreProof, type StoreResultRow } from "../sections/storeProof";
import { FULL_WEEK } from "../utils/nextSteps";

/**
 * The proof every page shows. Normally Echologyx's own tests (proof.json), nothing else.
 *
 * STORE_PROOF=1 adds wins from tests on merchants' stores. OFF unless set: Shopify's API
 * terms (6.2) limit what merchant data may be used for beyond serving that merchant, so
 * turning it on is a legal decision, not a technical one. Off = no cross-store query at all.
 */
export const storeProofOn = () => process.env.STORE_PROOF === "1";

export interface ProofSet {
  summary: Summary;
  proofFor: (id: string) => Proof;
  libraryEntries: () => LibraryEntry[];
  /** Every winning test, for the explorer. */
  tests: ListedTest[];
}

const OWN_TESTS = tests as ListedTest[];
const STATIC: ProofSet = { summary: SUMMARY, proofFor, libraryEntries: () => libraryEntries(), tests: OWN_TESTS };

export function proofSet(store: StoreProof): ProofSet {
  if (!store.wins.length) return STATIC;
  const merged = (id: string) => mergeProof(proofFor(id), store.wins, id);
  return {
    summary: mergeSummary(SUMMARY, OWN_TESTS.flatMap((test) => (test.l === null ? [] : [test.l])), store),
    proofFor: merged,
    libraryEntries: () => libraryEntries(merged),
    tests: [...OWN_TESTS, ...listedWins(store.wins)],
  };
}

const TTL = 5 * 60_000;
const RETRY = 60_000;
/** The first page after a server start waits this long at most, then shows the static proof. */
const MAX_WAIT = 800;
let cached: ProofSet = STATIC;
let staleAt = 0;
let loading: Promise<void> | null = null;

async function refresh() {
  try {
    const rows = await prisma.$queryRaw<StoreResultRow[]>`
      SELECT "shopId", "kind", "type", "device", "pages", "startedAt", "endedAt", "confidence",
             "revenueLift", "revenueConfidence", "outcome", "isTestStore"
      FROM "StoreTestResult"
      WHERE "kind" = 'section' AND NOT "isTestStore" AND "outcome" <> 'too_early'
        AND "endedAt" - "startedAt" >= ${FULL_WEEK}::int * INTERVAL '1 day'`;
    cached = proofSet(rows.length ? countStoreProof(rows) : NO_STORE_PROOF);
    staleAt = Date.now() + TTL;
  } catch (error) {
    console.error("Store proof not read, keeping the last known proof", error);
    staleAt = Date.now() + RETRY;
  }
}

/** Never throws and never holds a page up: old numbers are served while new ones load. */
export async function loadProof(): Promise<ProofSet> {
  if (!storeProofOn()) return STATIC;
  if (Date.now() < staleAt) return cached;
  const first = staleAt === 0;
  loading ??= refresh().finally(() => {
    loading = null;
  });
  if (first) await Promise.race([loading, new Promise((resolve) => setTimeout(resolve, MAX_WAIT))]);
  return cached;
}
