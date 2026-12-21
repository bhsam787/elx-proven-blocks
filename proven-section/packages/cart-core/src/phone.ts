/**
 * Phone overrides: the drawer can look different on phones (smaller text, less padding…).
 *
 * The design keeps one set of values for every device; `design.phone` holds only the values
 * that differ on phones. Style objects (text styles, boxes) merge key by key, everything else
 * is replaced. `forDevice(design, "phone")` gives the design a phone shopper sees.
 */
import type { Block, BoxStyle, CartDesign, Header, Tokens } from "./types";

/** Drawer-wide values (colors, fonts, sizes…) that differ on phones. */
export type PhoneTokens = Partial<Tokens>;

/** Header design values that may differ on phones (content stays shared). */
export const PHONE_HEADER_KEYS = ["align", "divider", "box", "titleStyle", "subtitleStyle"] as const;
export type PhoneHeader = Partial<Pick<Header, (typeof PHONE_HEADER_KEYS)[number]>>;

export interface PhoneOverrides {
  tokens?: PhoneTokens;
  header?: PhoneHeader;
  footerBox?: BoxStyle;
  /** Block id → the block's design values that differ on phones. */
  blocks?: Record<string, Record<string, unknown>>;
}

export type DesignDevice = "desktop" | "phone";

const isPlain = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** `base` with `over` on top: plain objects merge one level deep, the rest is replaced. */
export function mergeOver<T extends object>(base: T, over: Record<string, unknown> | undefined): T {
  if (!over) return base;
  const out: Record<string, unknown> = { ...(base as Record<string, unknown>) };
  for (const [key, value] of Object.entries(over)) {
    if (value === undefined) continue;
    const current = out[key];
    out[key] = isPlain(current) && isPlain(value) ? { ...current, ...value } : value;
  }
  return out as T;
}

/**
 * What `next` changes compared with `base`, as an override (inverse of mergeOver).
 * Only `keys` are kept when given. Returns undefined when nothing differs.
 */
export function diffOver(base: object, next: object, keys?: readonly string[]): Record<string, unknown> | undefined {
  const a = base as Record<string, unknown>;
  const b = next as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const key of keys ?? Object.keys(b)) {
    if (key === "id" || key === "type") continue;
    const from = a[key];
    const to = b[key];
    if (to === undefined || same(from, to)) continue;
    if (isPlain(from) && isPlain(to)) {
      const part: Record<string, unknown> = {};
      for (const [inner, value] of Object.entries(to)) if (value !== undefined && !same(from[inner], value)) part[inner] = value;
      if (Object.keys(part).length) out[key] = part;
    } else out[key] = to;
  }
  return Object.keys(out).length ? out : undefined;
}

const mapBlocks = (blocks: Block[], over: Record<string, Record<string, unknown>>): Block[] =>
  blocks.map((block) => (over[block.id] ? mergeOver(block, over[block.id]) : block));

/** The design as shoppers on `device` see it. */
export function forDevice<T extends Pick<CartDesign, "tokens" | "header" | "body" | "footer" | "empty" | "footerBox" | "phone">>(
  design: T,
  device: DesignDevice,
): T {
  const phone = design.phone;
  if (device !== "phone" || !phone) return design;
  const blocks = phone.blocks && Object.keys(phone.blocks).length ? phone.blocks : null;
  return {
    ...design,
    tokens: phone.tokens ? { ...design.tokens, ...phone.tokens } : design.tokens,
    header: phone.header ? mergeOver(design.header, phone.header) : design.header,
    footerBox: phone.footerBox ? { ...design.footerBox, ...phone.footerBox } : design.footerBox,
    body: blocks ? mapBlocks(design.body, blocks) : design.body,
    footer: blocks ? mapBlocks(design.footer, blocks) : design.footer,
    empty: blocks ? mapBlocks(design.empty, blocks) : design.empty,
  };
}

/** How many values differ on phones (for the "📱 N" badges). */
export function phoneCount(over: object | undefined): number {
  if (!over) return 0;
  return Object.values(over).reduce<number>((sum, value) => sum + (isPlain(value) ? Object.keys(value).length : 1), 0);
}

/** Drops empty parts and overrides of blocks that no longer exist. */
export function cleanPhone(design: CartDesign): PhoneOverrides | undefined {
  const phone = design.phone;
  if (!phone) return undefined;
  const ids = new Set([...design.body, ...design.footer, ...design.empty].map((block) => block.id));
  const out: PhoneOverrides = {};
  if (phone.tokens && Object.keys(phone.tokens).length) out.tokens = phone.tokens;
  if (phone.header && Object.keys(phone.header).length) out.header = phone.header;
  if (phone.footerBox && Object.keys(phone.footerBox).length) out.footerBox = phone.footerBox;
  const blocks = Object.fromEntries(Object.entries(phone.blocks ?? {}).filter(([id, value]) => ids.has(id) && Object.keys(value).length));
  if (Object.keys(blocks).length) out.blocks = blocks;
  return Object.keys(out).length ? out : undefined;
}

/**
 * The editor edits the phone design as a whole (`forDevice(design, "phone")`); this turns the
 * edited phone view back into overrides: only what differs from the shared design is kept.
 */
export function applyPhoneView(design: CartDesign, view: Pick<CartDesign, "tokens" | "header" | "footerBox">): CartDesign {
  const phone: PhoneOverrides = { ...design.phone };
  const tokens = diffOver(design.tokens, view.tokens) as PhoneTokens | undefined;
  const header = diffOver(design.header, view.header, PHONE_HEADER_KEYS) as PhoneHeader | undefined;
  const footerBox = diffOver({ box: design.footerBox ?? {} }, { box: view.footerBox ?? {} })?.box as BoxStyle | undefined;
  if (tokens) phone.tokens = tokens;
  else delete phone.tokens;
  if (header) phone.header = header;
  else delete phone.header;
  if (footerBox) phone.footerBox = footerBox;
  else delete phone.footerBox;
  return withPhone(design, phone);
}

/** Saves an edited phone version of one block (only what differs from the shared block). */
export function applyPhoneBlock(design: CartDesign, base: Block, edited: Block): CartDesign {
  const blocks = { ...design.phone?.blocks };
  const over = diffOver(base, edited);
  if (over) blocks[base.id] = over;
  else delete blocks[base.id];
  return withPhone(design, { ...design.phone, blocks });
}

/** Drops all phone values of one part: "tokens", "header", "footerBox" or a block id. */
export function resetPhone(design: CartDesign, part: string): CartDesign {
  if (part === "all") return withPhone(design, {});
  const phone: PhoneOverrides = { ...design.phone, blocks: { ...design.phone?.blocks } };
  if (part === "tokens" || part === "header" || part === "footerBox") delete phone[part as "tokens" | "header" | "footerBox"];
  else delete phone.blocks![part];
  return withPhone(design, phone);
}

function withPhone(design: CartDesign, phone: PhoneOverrides): CartDesign {
  const next = { ...design, phone };
  const clean = cleanPhone(next);
  if (clean) return { ...design, phone: clean };
  const rest = { ...design };
  delete rest.phone;
  return rest;
}
