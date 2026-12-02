import { PrismaClient } from "@prisma/client";

declare global {
  // Reused across dev-server reloads so we don't exhaust database connections.
  // eslint-disable-next-line no-var
  var prismaGlobal: PrismaClient | undefined;
}

/**
 * Neon suspends idle databases; waking one takes a few seconds. Give the pool
 * and the connection more time than Prisma's 10 s / 5 s defaults so the first
 * request after a pause waits instead of failing (unless .env already sets them).
 */
function databaseUrl() {
  const raw = process.env.DATABASE_URL;
  if (!raw) return undefined;
  try {
    const url = new URL(raw);
    if (!url.searchParams.has("pool_timeout")) url.searchParams.set("pool_timeout", "30");
    if (!url.searchParams.has("connect_timeout")) url.searchParams.set("connect_timeout", "30");
    return url.toString();
  } catch {
    return raw;
  }
}

const prisma = global.prismaGlobal ?? new PrismaClient({ datasourceUrl: databaseUrl() });

if (process.env.NODE_ENV !== "production") {
  global.prismaGlobal = prisma;
}

export default prisma;
