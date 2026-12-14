/**
 * Reads and writes one cart drawer's draft for the canvas editor and the CSS
 * studio (both full-screen pages in an App Bridge max modal). Only the draft
 * changes: publishing stays the main editor's job.
 */
import type { Prisma } from "@prisma/client";
import prisma from "../../db.server";
import type { Block, CanvasBlock, CartDesign, Zone } from "../../../packages/cart-core/src/types";
import { cleanCanvasBlock } from "../../../packages/cart-core/src/canvas";
import { CART_CSS_MAX } from "../../../packages/cart-core/src/customCss";

const ZONES: Zone[] = ["body", "footer", "empty"];

export interface DrawerDraft {
  id: string;
  name: string;
  draft: CartDesign;
}

/** The drawer, if it belongs to `shopDomain`. */
export async function loadDrawer(shopDomain: string, id: string): Promise<DrawerDraft | null> {
  const shop = await prisma.shop.findUnique({ where: { shop: shopDomain }, select: { id: true } });
  if (!shop) return null;
  const drawer = await prisma.cartDrawer.findFirst({
    where: { id, shopId: shop.id },
    select: { id: true, name: true, draft: true },
  });
  return drawer ? { id: drawer.id, name: drawer.name, draft: drawer.draft as unknown as CartDesign } : null;
}

/** Where a canvas block sits in the design. */
export function findCanvas(design: CartDesign, blockId: string): { zone: Zone; block: CanvasBlock } | null {
  for (const zone of ZONES) {
    const block = (design[zone] ?? []).find((candidate: Block) => candidate.id === blockId);
    if (block?.type === "canvas") return { zone, block };
  }
  return null;
}

async function writeDraft(id: string, draft: CartDesign) {
  await prisma.cartDrawer.update({
    where: { id },
    data: { draft: draft as unknown as Prisma.InputJsonValue },
  });
}

/** Puts the edited canvas block back into the draft (same zone, same place). */
export async function saveCanvasBlock(shopDomain: string, id: string, input: unknown): Promise<{ ok: true; block: CanvasBlock } | { ok: false; error: string }> {
  let block: CanvasBlock;
  try {
    block = cleanCanvasBlock(input);
  } catch {
    return { ok: false, error: "This canvas couldn't be read. Reload and try again." };
  }
  const drawer = await loadDrawer(shopDomain, id);
  if (!drawer) return { ok: false, error: "This cart drawer no longer exists." };
  const found = findCanvas(drawer.draft, block.id);
  if (!found) return { ok: false, error: "This canvas was removed from the drawer in another tab." };
  const draft: CartDesign = {
    ...drawer.draft,
    [found.zone]: drawer.draft[found.zone].map((candidate) => (candidate.id === block.id ? block : candidate)),
  };
  if (JSON.stringify(block).length > 100_000)
    return { ok: false, error: "This canvas is too large. Remove some layers or images." };
  await writeDraft(id, draft);
  return { ok: true, block };
}

/** Saves the drawer's custom CSS into the draft. */
export async function saveDrawerCss(shopDomain: string, id: string, css: unknown): Promise<{ ok: boolean; error?: string }> {
  if (typeof css !== "string" || css.length > CART_CSS_MAX)
    return { ok: false, error: `Custom CSS can be at most ${CART_CSS_MAX.toLocaleString("en")} characters.` };
  const drawer = await loadDrawer(shopDomain, id);
  if (!drawer) return { ok: false, error: "This cart drawer no longer exists." };
  const draft: CartDesign = { ...drawer.draft, customCss: css.trim() ? css : undefined };
  if (!draft.customCss) delete draft.customCss;
  await writeDraft(id, draft);
  return { ok: true };
}
