import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";

/**
 * The merchant's own images in Shopify Files, for custom section icons.
 * GET: the latest images (needs read_themes, which the app has).
 * POST (multipart "file"): uploads one image to Shopify Files (staged upload,
 * then fileCreate; needs the optional write_files scope) and returns its CDN url.
 */

const LIST = `#graphql
  query IconFiles($query: String!, $reverse: Boolean!, $after: String) {
    files(first: 42, sortKey: CREATED_AT, reverse: $reverse, query: $query, after: $after) {
      pageInfo { hasNextPage endCursor }
      nodes {
        id
        alt
        fileStatus
        ... on MediaImage { image { url } }
        ... on GenericFile { url mimeType }
      }
    }
  }
`;

const STAGE = `#graphql
  mutation IconUploadTarget($input: [StagedUploadInput!]!) {
    stagedUploadsCreate(input: $input) {
      stagedTargets { url resourceUrl parameters { name value } }
      userErrors { field message }
    }
  }
`;

const CREATE = `#graphql
  mutation IconFileCreate($files: [FileCreateInput!]!) {
    fileCreate(files: $files) {
      files {
        id
        fileStatus
        ... on MediaImage { image { url } }
        ... on GenericFile { url }
      }
      userErrors { field message }
    }
  }
`;

const STATUS = `#graphql
  query IconFileStatus($id: ID!) {
    node(id: $id) {
      ... on MediaImage { fileStatus image { url } }
      ... on GenericFile { fileStatus url }
    }
  }
`;

type FileNode = {
  id?: string;
  alt?: string | null;
  fileStatus?: string;
  image?: { url?: string } | null;
  url?: string | null;
  mimeType?: string | null;
};

const urlOf = (node: FileNode | null | undefined) => node?.image?.url ?? node?.url ?? null;

const TYPES: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/svg+xml": "svg",
};
const MAX_BYTES = 2 * 1024 * 1024;

/** "https://cdn.shopify.com/s/files/1/…/files/badge.png?v=123" → "badge.png" */
const nameOf = (url: string) => decodeURIComponent(url.split("?")[0].split("/").pop() ?? "");

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin } = await authenticate.admin(request);
  const params = new URL(request.url).searchParams;
  // Search words match the file name; quotes and wildcards are stripped from what the merchant typed.
  const words = (params.get("q") ?? "").replace(/[^\p{L}\p{N}._ -]/gu, " ").trim().split(/\s+/).filter(Boolean);
  const query = ["(media_type:IMAGE OR filename:*.svg)", ...words.map((word) => `filename:*${word}*`)].join(" AND ");
  try {
    const response = await admin.graphql(LIST, {
      variables: { query, reverse: params.get("sort") !== "oldest", after: params.get("after") || null },
    });
    const { data } = (await response.json()) as {
      data?: { files?: { nodes?: FileNode[]; pageInfo?: { hasNextPage: boolean; endCursor: string | null } } };
    };
    const files = (data?.files?.nodes ?? [])
      .filter((node) => node.fileStatus === "READY" && urlOf(node))
      .map((node) => ({ id: node.id!, url: urlOf(node)!, alt: node.alt ?? "", name: nameOf(urlOf(node)!) }));
    const page = data?.files?.pageInfo;
    return { files, next: page?.hasNextPage ? page.endCursor : null };
  } catch (error) {
    console.error("Listing icon files failed", error);
    return { files: [], next: null, error: "Couldn't load your files." };
  }
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { admin } = await authenticate.admin(request);
  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File)) return { error: "No file was sent." };
  if (!TYPES[file.type]) return { error: "Use a PNG, JPG, WebP, GIF or SVG image." };
  if (file.size > MAX_BYTES) return { error: "Icons must be 2 MB or smaller." };
  const isSvg = file.type === "image/svg+xml";

  try {
    // 1. A staged upload target in Shopify's storage.
    const staged = await admin.graphql(STAGE, {
      variables: {
        input: [
          {
            filename: file.name || `icon.${TYPES[file.type]}`,
            mimeType: file.type,
            fileSize: String(file.size),
            httpMethod: "POST",
            resource: isSvg ? "FILE" : "IMAGE",
          },
        ],
      },
    });
    const stagedJson = (await staged.json()) as {
      data?: {
        stagedUploadsCreate?: {
          stagedTargets?: { url: string; resourceUrl: string; parameters: { name: string; value: string }[] }[];
          userErrors?: { message: string }[];
        };
      };
    };
    const target = stagedJson.data?.stagedUploadsCreate?.stagedTargets?.[0];
    const stageError = stagedJson.data?.stagedUploadsCreate?.userErrors?.[0]?.message;
    if (!target) return { error: stageError ?? "Shopify didn't accept the upload." };

    // 2. Upload the bytes there.
    const body = new FormData();
    for (const parameter of target.parameters) body.append(parameter.name, parameter.value);
    body.append("file", file);
    const uploaded = await fetch(target.url, { method: "POST", body });
    if (!uploaded.ok) return { error: `Upload failed (${uploaded.status}).` };

    // 3. Make it a file in Shopify Files.
    const created = await admin.graphql(CREATE, {
      variables: {
        files: [{ originalSource: target.resourceUrl, contentType: isSvg ? "FILE" : "IMAGE", alt: "Section icon" }],
      },
    });
    const createdJson = (await created.json()) as {
      data?: { fileCreate?: { files?: FileNode[]; userErrors?: { message: string }[] } };
    };
    const node = createdJson.data?.fileCreate?.files?.[0];
    const createError = createdJson.data?.fileCreate?.userErrors?.[0]?.message;
    if (!node?.id) return { error: createError ?? "Shopify couldn't create the file." };

    // 4. Files are processed in the background: wait for the CDN url.
    let url = node.fileStatus === "READY" ? urlOf(node) : null;
    for (let attempt = 0; !url && attempt < 15; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 800));
      const status = await admin.graphql(STATUS, { variables: { id: node.id } });
      const statusJson = (await status.json()) as { data?: { node?: FileNode | null } };
      if (statusJson.data?.node?.fileStatus === "FAILED") return { error: "Shopify couldn't process this image." };
      if (statusJson.data?.node?.fileStatus === "READY") url = urlOf(statusJson.data.node);
    }
    if (!url) return { error: "The upload is still processing. Try again in a moment." };
    return { file: { id: node.id, url, alt: "Section icon", name: nameOf(url) } };
  } catch (error) {
    const detail = error as { body?: { errors?: unknown }; message?: string };
    const text = JSON.stringify(detail.body?.errors ?? detail.message ?? String(error));
    console.error("Icon upload failed", text);
    // Without write_files (not granted yet) Shopify answers "Access denied".
    if (/access denied|write_files|not approved/i.test(text)) return { error: "needs-access" };
    return { error: "The upload failed. Try again." };
  }
};
