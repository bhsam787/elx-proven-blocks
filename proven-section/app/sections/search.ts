/**
 * Section search for the library and popular grids (BUG-001, 2026-12-19).
 * Before: one substring test over name + tagline + pitch + principle, but the card only shows the name and the
 * WHAT line, so shoppers saw results with no visible reason. Now: every typed word must appear somewhere, the card
 * highlights the words, and when a word only appears in text the card doesn't show, the card gets a short
 * "Matches" excerpt from that text.
 */
import { WHAT } from "./what";
import { goalLabel } from "./catalog";
import { fitPageLabel, pagesOf, pagesText } from "./pages";
import { typeOf, TYPE_CATEGORIES } from "./categories";

export interface SearchField {
  label: string;
  text: string;
  /** shown on the card already (name, description line) */
  visible?: boolean;
}

export interface SearchHit {
  /** an excerpt (≤ ~110 chars) from a field the card doesn't show, when a word only matches there */
  excerpt: { label: string; text: string } | null;
}

/** The typed words, lowercased, without duplicates. Words under 2 letters are ignored. */
export function searchTerms(query: string) {
  return [...new Set(query.toLowerCase().split(/\s+/).map((word) => word.replace(/[^\p{L}\p{N}&'-]/gu, "")))].filter(
    (word) => word.length >= 2,
  );
}

/** null = no match; otherwise what to show on the card. Every term must appear in some field. */
export function matchSection(fields: SearchField[], terms: string[]): SearchHit | null {
  if (!terms.length) return { excerpt: null };
  const lower = fields.map((field) => field.text.toLowerCase());
  if (!terms.every((term) => lower.some((text) => text.includes(term)))) return null;
  const visible = fields
    .filter((field) => field.visible)
    .map((field) => field.text.toLowerCase())
    .join(" ");
  const hidden = terms.filter((term) => !visible.includes(term));
  if (!hidden.length) return { excerpt: null };
  const index = fields.findIndex((field, i) => !field.visible && lower[i].includes(hidden[0]));
  if (index < 0) return { excerpt: null };
  return { excerpt: { label: fields[index].label, text: excerptAround(fields[index].text, hidden[0]) } };
}

function excerptAround(text: string, term: string, room = 110) {
  if (text.length <= room) return text;
  const at = text.toLowerCase().indexOf(term);
  let start = Math.max(0, at - Math.floor((room - term.length) / 2));
  let end = Math.min(text.length, start + room);
  start = Math.max(0, end - room);
  // don't cut words in half
  if (start > 0) start = text.indexOf(" ", start) + 1 || start;
  if (end < text.length) end = text.lastIndexOf(" ", end) > at ? text.lastIndexOf(" ", end) : end;
  return `${start > 0 ? "…" : ""}${text.slice(start, end).trim()}${end < text.length ? "…" : ""}`;
}

/** Splits text into plain and matched parts, for <mark> highlighting. */
export function splitMatches(text: string, terms: string[]) {
  if (!terms.length) return [{ text, hit: false }];
  const pattern = new RegExp(`(${terms.map((term) => term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "gi");
  return text
    .split(pattern)
    .filter(Boolean)
    .map((part) => ({ text: part, hit: terms.includes(part.toLowerCase()) }));
}

/** What a section can be found by. Name and the WHAT line are what the card shows. */
export function sectionSearchFields(entry: {
  id: string;
  name: string;
  tagline: string;
  pitch: string;
  principle: string;
  goal: string;
  page: string;
  research?: { hook: string };
}): SearchField[] {
  const type = TYPE_CATEGORIES.find((item) => item.id === typeOf(entry.id))?.label;
  return [
    { label: "Name", text: entry.name, visible: true },
    { label: "About", text: WHAT[entry.id] ?? entry.tagline, visible: true },
    { label: "Tagline", text: entry.tagline },
    { label: "Details", text: entry.pitch },
    { label: "Why it works", text: entry.principle },
    { label: "Goal", text: goalLabel(entry.goal), visible: true },
    { label: "Goal", text: entry.goal },
    { label: "Page", text: pagesText(entry), visible: true },
    { label: "Page", text: pagesOf(entry).map(fitPageLabel).join(", ") },
    ...(type ? [{ label: "Type", text: type }] : []),
    ...(entry.research ? [{ label: "Research", text: entry.research.hook }] : []),
  ];
}
