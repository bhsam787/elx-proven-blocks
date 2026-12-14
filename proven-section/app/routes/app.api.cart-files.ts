import type { LoaderFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import { fileScopes, resolveFiles } from "../cart/files.server";

/** Cart editor: picked file IDs (`?ids=gid,gid`) → image URLs. Needs read_files. */
export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  if (!fileScopes(session.scope).read)
    return Response.json({ error: "The app needs the read_files permission to use your store's files." }, { status: 403 });
  const ids = (new URL(request.url).searchParams.get("ids") ?? "").split(",");
  try {
    return Response.json({ files: await resolveFiles(admin, ids) });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Couldn't read the file." }, { status: 422 });
  }
};
