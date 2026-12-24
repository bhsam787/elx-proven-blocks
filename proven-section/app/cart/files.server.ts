/**
 * Shopify Files for cart drawer images (Chopi's files.server.ts, ported).
 * Needs the `read_files` scope to resolve picked files and `write_files` to
 * upload; callers check `fileScopes()` first.
 */
import type { AdminApiContext } from "@shopify/shopify-app-react-router/server";

/** What the session's granted scopes allow (write_files implies read). */
export function fileScopes(scope: string | null | undefined) {
  const granted = new Set((scope ?? "").split(",").map((item) => item.trim()));
  const write = granted.has("write_files");
  return { read: write || granted.has("read_files"), write };
}

async function gql<T>(admin: AdminApiContext, query: string, variables?: Record<string, unknown>): Promise<T> {
  const response = await admin.graphql(query, { variables });
  const json = (await response.json()) as { data?: T; errors?: unknown };
  if (!json.data) throw new Error("Shopify didn't answer. Try again.");
  return json.data;
}

const userErrors = (errors: { message: string }[] | undefined) => {
  if (errors?.length) throw new Error(errors.map((error) => error.message).join("; "));
};

const PICKED = `#graphql
  query CartPickedImages($ids: [ID!]!) {
    nodes(ids: $ids) { ... on MediaImage { id alt image { url altText } } }
  }
`;

interface ResolvedFile {
  fileId: string;
  url: string | null;
  alt: string;
  ready: boolean;
}

/** Files picked in Shopify's file picker (IDs only) → image URLs. */
export async function resolveFiles(admin: AdminApiContext, ids: string[]): Promise<ResolvedFile[]> {
  const wanted = ids.filter((id) => id.startsWith("gid://shopify/MediaImage/")).slice(0, 50);
  if (!wanted.length) return [];
  const data = await gql<{ nodes: ({ id?: string; alt?: string | null; image?: { url: string; altText: string | null } | null } | null)[] }>(admin, PICKED, { ids: wanted });
  return data.nodes
    .filter((node): node is { id: string; alt?: string | null; image?: { url: string; altText: string | null } | null } => Boolean(node?.id))
    .map((node) => ({ fileId: node.id, url: node.image?.url ?? null, alt: node.alt || node.image?.altText || "", ready: Boolean(node.image?.url) }));
}

const STAGE = `#graphql
  mutation CartStageImage($input: [StagedUploadInput!]!) {
    stagedUploadsCreate(input: $input) {
      stagedTargets { url resourceUrl parameters { name value } }
      userErrors { field message }
    }
  }
`;
const CREATE = `#graphql
  mutation CartCreateImage($files: [FileCreateInput!]!) {
    fileCreate(files: $files) { files { id } userErrors { field message } }
  }
`;
const STATUS = `#graphql
  query CartImageStatus($id: ID!) { node(id: $id) { ... on MediaImage { fileStatus image { url } } } }
`;

export const MAX_BYTES = 20 * 1024 * 1024;
const TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/svg+xml"];
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Uploads an image to Shopify Files; returns its CDN URL once processed. */
export async function uploadImage(admin: AdminApiContext, file: File): Promise<{ url: string; fileId: string }> {
  if (!TYPES.includes(file.type)) throw new Error("Use a JPG, PNG, WebP, GIF or SVG image.");
  if (file.size > MAX_BYTES) throw new Error("Images can be up to 20 MB.");
  const staged = await gql<{ stagedUploadsCreate: { stagedTargets: { url: string; resourceUrl: string; parameters: { name: string; value: string }[] }[]; userErrors: { message: string }[] } }>(
    admin,
    STAGE,
    { input: [{ filename: file.name, mimeType: file.type, resource: "IMAGE", httpMethod: "POST", fileSize: String(file.size) }] },
  );
  userErrors(staged.stagedUploadsCreate.userErrors);
  const target = staged.stagedUploadsCreate.stagedTargets[0];
  if (!target) throw new Error("Shopify didn't answer. Try again.");
  const form = new FormData();
  for (const parameter of target.parameters) form.append(parameter.name, parameter.value);
  form.append("file", file);
  const upload = await fetch(target.url, { method: "POST", body: form });
  if (!upload.ok) throw new Error("The image upload failed. Please try again.");
  const created = await gql<{ fileCreate: { files: { id: string }[]; userErrors: { message: string }[] } }>(admin, CREATE, {
    files: [{ originalSource: target.resourceUrl, contentType: "IMAGE", alt: file.name.replace(/\.[^.]+$/, "") }],
  });
  userErrors(created.fileCreate.userErrors);
  const fileId = created.fileCreate.files[0]?.id;
  if (!fileId) throw new Error("Shopify didn't answer. Try again.");
  for (let attempt = 0; attempt < 20; attempt++) {
    const status = await gql<{ node?: { fileStatus?: string; image?: { url?: string } } }>(admin, STATUS, { id: fileId });
    if (status.node?.image?.url) return { url: status.node.image.url, fileId };
    if (status.node?.fileStatus === "FAILED") break;
    await wait(500);
  }
  throw new Error("Shopify couldn't process this image. Try another file.");
}
