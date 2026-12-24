import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { isPlan } from "../plans";
import { makeLive, refreshPlan, setTestPlan } from "../services/plan.server";

const shopIdOf = async (shop: string) => (await prisma.shop.findUniqueOrThrow({ where: { shop }, select: { id: true } })).id;

/**
 * intent=live (id, replace?): puts a section on the store; on Free it takes one of the 3 places.
 * intent=refresh: asks Shopify for the plan now (the Pricing page waits for an approved plan with it).
 * intent=try (plan, "" = everything open): development stores, while billing isn't connected.
 */
export const action = async ({ request }: ActionFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const shopId = await shopIdOf(session.shop);
  const form = await request.formData();
  const intent = String(form.get("intent") ?? "");
  try {
    if (intent === "live") {
      const replace = Number(form.get("replace"));
      const result = await makeLive(admin, shopId, String(form.get("id") ?? ""), Number.isInteger(replace) && replace > 0 ? replace : null);
      return result.ok ? { ok: true as const, message: "It's live. Next: add it to your theme." } : { ok: false as const, error: result.error };
    }
    if (intent === "refresh") {
      await refreshPlan(admin, session.shop, shopId, { force: true });
      return { ok: true as const, message: "" };
    }
    if (intent === "try") {
      const wanted = form.get("plan");
      const result = await setTestPlan(admin, session.shop, shopId, isPlan(wanted) ? wanted : null);
      return result.ok
        ? { ok: true as const, message: isPlan(wanted) ? "Your store now works like this plan" : "Everything is open again" }
        : { ok: false as const, error: result.error ?? "That didn't work. Try again." };
    }
  } catch (error) {
    console.error(`Plan ${intent} failed for ${session.shop}`, error);
    return { ok: false as const, error: "Something went wrong. Please try again." };
  }
  return { ok: false as const, error: "Unknown action" };
};
