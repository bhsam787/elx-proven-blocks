import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import { fileScopes, uploadImage } from "../cart/files.server";

/** Cart editor: uploads one image to Shopify Files. Needs write_files. */
export const action = async ({ request }: ActionFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  if (!fileScopes(session.scope).write)
    return Response.json({ error: "The app needs the write_files permission to upload images." }, { status: 403 });
  const file = (await request.formData()).get("file");
  if (!(file instanceof File)) return Response.json({ error: "No file received." }, { status: 400 });
  try {
    return Response.json(await uploadImage(admin, file));
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Upload failed." }, { status: 422 });
  }
};
