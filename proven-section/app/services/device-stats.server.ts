import { Prisma } from "@prisma/client";
import prisma from "../db.server";
import type { BundleTestInfo } from "../bundles/testResults";
import { DEVICES, isDevice, type DeviceFilter, type DeviceGroups, type DeviceReport } from "../utils/device";

/**
 * Numbers per device. The totals tables count every shopper; the device tables
 * count the same shoppers again with their device, since devices are tracked.
 */

/** The table to read for a device filter, with the same columns either way (use it as `FROM ${…} s`). */
export const widgetStats = (device: DeviceFilter) =>
  device === "all" ? Prisma.sql`"WidgetDailyStat"` : Prisma.sql`(SELECT * FROM "WidgetDeviceStat" WHERE "device" = ${device})`;
export const shopStats = (device: DeviceFilter) =>
  device === "all" ? Prisma.sql`"ShopDailyStat"` : Prisma.sql`(SELECT * FROM "ShopDeviceStat" WHERE "device" = ${device})`;
export const bundleStatTable = (device: DeviceFilter) =>
  device === "all" ? Prisma.sql`"BundleDailyStat"` : Prisma.sql`(SELECT * FROM "BundleDeviceStat" WHERE "device" = ${device})`;

type Row = { device: string; saw: number; used: number; orders: number; revenue: number };

async function report(shopId: string, rows: Promise<Row[]>): Promise<DeviceReport> {
  const [list, first] = await Promise.all([
    rows,
    prisma.$queryRaw<{ day: Date | null }[]>`
      SELECT LEAST(
        (SELECT MIN("day") FROM "ShopDeviceStat" WHERE "shopId" = ${shopId}),
        (SELECT MIN("day") FROM "WidgetDeviceStat" WHERE "shopId" = ${shopId}),
        (SELECT MIN(s."day") FROM "BundleDeviceStat" s JOIN "Bundle" b ON b."id" = s."bundleId" WHERE b."shopId" = ${shopId})
      ) AS "day"`,
  ]);
  return {
    since: first[0]?.day ? first[0].day.toISOString().slice(0, 10) : null,
    rows: DEVICES.map(({ id }) => {
      const row = list.find((one) => one.device === id);
      return { device: id, saw: row?.saw ?? 0, used: row?.used ?? 0, orders: row?.orders ?? 0, revenue: Math.round((row?.revenue ?? 0) * 100) / 100 };
    }),
  };
}

const from = (days: number) => Prisma.sql`((NOW() AT TIME ZONE 'UTC')::date - ${days - 1}::int)`;

/** One section, or (without `code`) all of them: an order that saw several sections then counts once. */
export function sectionDevices(shopId: string, days: number, code?: string): Promise<DeviceReport> {
  if (code)
    return report(
      shopId,
      prisma.$queryRaw<Row[]>`
        SELECT "device", SUM("views")::int AS "saw", SUM("interactions")::int AS "used", SUM("orders")::int AS "orders", SUM("revenue")::float8 AS "revenue"
        FROM "WidgetDeviceStat"
        WHERE "shopId" = ${shopId} AND "widgetCode" = ${code} AND "variant" = 'all' AND "day" >= ${from(days)}
        GROUP BY "device"`,
    );
  return report(
    shopId,
    prisma.$queryRaw<Row[]>`
      SELECT "device", SUM("saw")::int AS "saw", SUM("used")::int AS "used", SUM("orders")::int AS "orders", SUM("revenue")::float8 AS "revenue"
      FROM (
        SELECT "device", "views" AS "saw", "interactions" AS "used", 0 AS "orders", 0 AS "revenue" FROM "WidgetDeviceStat"
        WHERE "shopId" = ${shopId} AND "variant" = 'all' AND "day" >= ${from(days)}
        UNION ALL
        SELECT "device", 0, 0, "seenOrders", "seenRevenue" FROM "ShopDeviceStat"
        WHERE "shopId" = ${shopId} AND "day" >= ${from(days)}
      ) both_tables
      GROUP BY "device"`,
  );
}

export function bundleDevices(shopId: string, days: number, bundleId?: string): Promise<DeviceReport> {
  return report(
    shopId,
    prisma.$queryRaw<Row[]>`
      SELECT s."device", SUM(s."views")::int AS "saw", SUM(s."adds")::int AS "used", SUM(s."orders")::int AS "orders", SUM(s."revenue")::float8 / 100 AS "revenue"
      FROM "BundleDeviceStat" s JOIN "Bundle" b ON b."id" = s."bundleId"
      WHERE b."shopId" = ${shopId} AND s."day" >= ${from(days)} ${bundleId ? Prisma.sql`AND s."bundleId" = ${bundleId}` : Prisma.empty}
      GROUP BY s."device"`,
  );
}

type GroupRow = { device: string; variant: string; visitors: number; orders: number; revenue: number };
function groups(rows: GroupRow[]): DeviceGroups {
  const out: DeviceGroups = {};
  for (const { device, variant, visitors, orders, revenue } of rows) if (isDevice(device)) (out[device] ??= {})[variant] = { visitors, orders, revenue };
  return out;
}

/** A section test's two groups ("show" / "holdout") per device, since the test started. */
export async function sectionTestDevices(shopId: string, code: string): Promise<DeviceGroups> {
  return groups(
    await prisma.$queryRaw<GroupRow[]>`
      SELECT s."device", s."variant", SUM(s."views")::int AS "visitors", SUM(s."orders")::int AS "orders", 0::float8 AS "revenue"
      FROM "WidgetDeviceStat" s JOIN "Widget" w ON w."shopId" = s."shopId" AND w."code" = s."widgetCode"
      WHERE s."shopId" = ${shopId} AND s."widgetCode" = ${code} AND s."variant" IN ('show', 'holdout') AND s."day" >= w."testStartedAt"::date
      GROUP BY s."device", s."variant"`,
  );
}

/** A bundle test's versions per device, on the days the test covers. */
export async function bundleTestDevices(test: BundleTestInfo): Promise<DeviceGroups> {
  if (!test.days.length) return {};
  return groups(
    await prisma.$queryRaw<GroupRow[]>`
      SELECT "device", "variant", SUM("views")::int AS "visitors", SUM("orders")::int AS "orders", SUM("revenue")::float8 / 100 AS "revenue"
      FROM "BundleDeviceStat"
      WHERE "bundleId" = ${test.id} AND "day" >= ${test.days[0]}::date AND "day" <= ${test.days[test.days.length - 1]}::date
      GROUP BY "device", "variant"`,
  );
}
