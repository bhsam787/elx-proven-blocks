/**
 * Which app this server runs as. The live app is "ELX: Sections, Cart & Bundles"; a teammate may run the
 * same code as a second dev app (e.g. "Sam") on the same store and the same database.
 *
 * Both apps would otherwise share one Session row (`offline_<shop>`): whichever app logged in
 * last owns the token, so the other app's Admin API calls (publishing widgets, the cart drawer)
 * ran as the wrong app and wrote into the wrong app's metafields. A secondary app therefore
 * stores its sessions under its own id prefix, deletes only its own sessions, and leaves the
 * web pixel to the main app (two pixels would count every event twice).
 */
import { Session } from "@shopify/shopify-app-react-router/server";
import type { PrismaSessionStorage } from "@shopify/shopify-app-session-storage-prisma";
import type { Prisma, PrismaClient } from "@prisma/client";

const MAIN_CLIENT_ID = "4f4fd84ae69c927d38ad4c5070f85499";
const apiKey = process.env.SHOPIFY_API_KEY ?? "";
export const isMainApp = !apiKey || apiKey === MAIN_CLIENT_ID;
/**
 * Whether this app creates the web pixel: the main app, or a dev app whose .env sets ELX_PIXEL=1
 * (read when needed, after .env is loaded). Only one app per store should run it at a time:
 * the stores share one database, so two pixels count every visit twice.
 */
export const runsPixel = () => isMainApp || process.env.ELX_PIXEL === "1";
const SECONDARY = "app-";
const PREFIX = isMainApp ? "" : `${SECONDARY}${apiKey}__`;

/** The Session row id for a session id of this app. */
export const sessionRowId = (id: string) => PREFIX + id;

const ownRow = (id: string) => (isMainApp ? !id.startsWith(SECONDARY) : id.startsWith(PREFIX));
const unscope = (session: Session | undefined) => {
  if (!session) return session;
  if (!PREFIX) return session;
  return new Session({ ...session.toObject(), id: session.id.slice(PREFIX.length) });
};

/** Prisma `where` for this app's sessions of a shop (uninstall / redact). */
export function ownSessionsWhere(shop: string): Prisma.SessionWhereInput {
  return isMainApp ? { shop, NOT: { id: { startsWith: SECONDARY } } } : { shop, id: { startsWith: PREFIX } };
}

/** Session storage that keeps this app's sessions apart from the other app's. */
export function scopedSessionStorage(inner: PrismaSessionStorage<PrismaClient>) {
  return {
    async storeSession(session: Session) {
      if (!PREFIX) return inner.storeSession(session);
      return inner.storeSession(new Session({ ...session.toObject(), id: sessionRowId(session.id) }));
    },
    async loadSession(id: string) {
      return unscope(await inner.loadSession(sessionRowId(id)));
    },
    async deleteSession(id: string) {
      return inner.deleteSession(sessionRowId(id));
    },
    async deleteSessions(ids: string[]) {
      return inner.deleteSessions(ids.map(sessionRowId));
    },
    async findSessionsByShop(shop: string) {
      const all = await inner.findSessionsByShop(shop);
      return all.filter((session) => ownRow(session.id)).map((session) => unscope(session)!);
    },
    isReady: () => inner.isReady(),
  };
}
