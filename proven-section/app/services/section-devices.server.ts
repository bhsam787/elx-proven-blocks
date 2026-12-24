import prisma from "../db.server";
import { ALL_ON, cleanDevices, testedLetters } from "../utils/sectionDevices";
import { testDeviceOf } from "../utils/testDevice";

export interface SectionDevices {
  /** Letters of the devices it's on. */
  on: string;
  /** Letters locked by a running A/B test, or "". */
  testing: string;
}
export const EVERYWHERE: SectionDevices = { on: ALL_ON, testing: "" };

/** Every section of the shop: id → its devices. Raw SQL: works before the dev server reloads its Prisma client. */
export async function sectionDevicesOf(shopId: string): Promise<Record<string, SectionDevices>> {
  const rows = await prisma.$queryRaw<{ id: string; devices: string; testMode: boolean; testDevice: string }[]>`
    SELECT "id", "devices", "testMode", "testDevice" FROM "Widget" WHERE "shopId" = ${shopId}`;
  return Object.fromEntries(
    rows.map((row) => [row.id, { on: cleanDevices(row.devices), testing: row.testMode ? testedLetters(testDeviceOf(row.testDevice)) : "" }]),
  );
}

/** Leaves `updatedAt` alone: a switch isn't an edit, and the row shouldn't jump in "Last edited" lists. */
export async function setSectionDevices(shopId: string, id: string, on: string) {
  await prisma.$executeRaw`UPDATE "Widget" SET "devices" = ${cleanDevices(on)} WHERE "id" = ${id} AND "shopId" = ${shopId}`;
}
