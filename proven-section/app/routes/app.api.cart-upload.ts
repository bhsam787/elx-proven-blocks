import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import { fileScopes, MAX_BYTES, uploadImage } from "../cart/files.server";

/** Cart editor: uploads one image to Shopify Files. Needs write_files. */
export const action = async ({ request }: ActionFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  if (!fileScopes(session.scope).write)
    return Response.json({ error: "The app needs the write_files permission to upload images." }, { status: 403 });
  // Far over the limit (the form itself adds a little): refused before it's read into memory.
  if (Number(request.headers.get("content-length")) > MAX_BYTES + 100_000)
    return Response.json({ error: "Images can be up to 20 MB." }, { status: 413 });
  const file = (await request.formData()).get("file");
  if (!(file instanceof File)) return Response.json({ error: "No file received." }, { status: 400 });
  try {
    return Response.json(await uploadImage(admin, file));
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Upload failed." }, { status: 422 });
  }
};
