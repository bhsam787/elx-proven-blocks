import type { AdminApiContext } from "@shopify/shopify-app-react-router/server";
import type { BundleTestInfo } from "../bundles/testResults";
import { bundleTests } from "./bundles.server";
import { previewPool } from "../bundles/products.server";

export interface BundleTestsData {
  tests: BundleTestInfo[];
  moneyFormat: string;
  currency: string;
}

/** The shop's bundle tests plus its money format. Never throws: the pages also show section tests. */
export async function bundleTestsWithMoney(admin: AdminApiContext, shop: string, shopId: string, onlyId?: string): Promise<BundleTestsData> {
  try {
    const tests = await bundleTests(shopId, onlyId);
    if (!tests.length) return { tests, moneyFormat: "", currency: "" };
    const { moneyFormat, currency } = await previewPool(admin, shop);
    return { tests, moneyFormat, currency };
  } catch (error) {
    console.error(`Bundle tests failed for ${shop}`, error);
    return { tests: [], moneyFormat: "", currency: "" };
  }
}
