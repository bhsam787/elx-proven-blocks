import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";

/**
 * The merchant's own images and videos in Shopify Files, for every section's
 * image, video and icon settings (the "Select file" picker, app/widgets/CustomIcon.tsx).
 * GET ?kind=image|video&q=&sort=newest|oldest&after=: one page of READY files
 *   (read_themes is enough to list files).
 * POST (multipart "file", "kind"): uploads to Shopify Files (staged upload, then
 *   fileCreate; needs the optional write_files scope) and returns the file's CDN url.
 * Images are stored as their CDN url; videos as their best MP4 rendition (≤1080p),
 * which is what the storefront's <video> tags play.
 */

const LIST = `#graphql
  query PickerFiles($query: String!, $reverse: Boolean!, $after: String) {
    files(first: 42, sortKey: CREATED_AT, reverse: $reverse, query: $query, after: $after) {
      pageInfo { hasNextPage endCursor }
      nodes {
        id
        alt
        fileStatus
        ... on MediaImage { image { url } }
        ... on GenericFile { url mimeType }
        ... on Video { filename sources { url mimeType height } preview { image { url } } }
      }
    }
  }
`;

const STAGE = `#graphql
  mutation PickerUploadTarget($input: [StagedUploadInput!]!) {
    stagedUploadsCreate(input: $input) {
      stagedTargets { url resourceUrl parameters { name value } }
      userErrors { field message }
    }
  }
`;

const CREATE = `#graphql
  mutation PickerFileCreate($files: [FileCreateInput!]!) {
    fileCreate(files: $files) {
      files {
        id
        fileStatus
        ... on MediaImage { image { url } }
        ... on GenericFile { url }
        ... on Video { filename sources { url mimeType height } preview { image { url } } }
      }
      userErrors { field message }
    }
  }
`;

const STATUS = `#graphql
  query PickerFileStatus($id: ID!) {
    node(id: $id) {
      ... on MediaImage { fileStatus image { url } }
      ... on GenericFile { fileStatus url }
      ... on Video { fileStatus filename sources { url mimeType height } preview { image { url } } }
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
  filename?: string | null;
  sources?: { url: string; mimeType: string; height?: number | null }[] | null;
  preview?: { image?: { url?: string } | null } | null;
};

/** The url to store: an image's CDN url, or a video's best MP4 up to 1080p. */
const urlOf = (node: FileNode | null | undefined) => {
  if (!node) return null;
  if (node.sources) {
    const mp4 = node.sources
      .filter((source) => source.mimeType === "video/mp4")
      .sort((a, b) => (b.height ?? 0) - (a.height ?? 0));
    return (mp4.find((source) => (source.height ?? 0) <= 1080) ?? mp4[mp4.length - 1])?.url ?? null;
  }
  return node.image?.url ?? node.url ?? null;
};

/** "https://cdn.shopify.com/s/files/1/…/files/badge.png?v=123" → "badge.png" */
const nameOf = (url: string) => decodeURIComponent(url.split("?")[0].split("/").pop() ?? "");

const itemOf = (node: FileNode) => {
  const url = urlOf(node)!;
  return {
    id: node.id!,
    url,
    alt: node.alt ?? "",
    name: node.filename || nameOf(url),
    thumb: node.preview?.image?.url ?? (node.sources ? "" : url),
  };
};

const KINDS = {
  image: {
    types: { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif", "image/svg+xml": "svg" } as Record<string, string>,
    maxBytes: 20 * 1024 * 1024,
    query: "(media_type:IMAGE OR filename:*.svg)",
    wrongType: "Use a PNG, JPG, WebP, GIF or SVG image.",
    tooBig: "Images must be 20 MB or smaller.",
  },
  video: {
    types: { "video/mp4": "mp4", "video/quicktime": "mov", "video/webm": "webm" } as Record<string, string>,
    maxBytes: 250 * 1024 * 1024,
    query: "media_type:VIDEO",
    wrongType: "Use an MP4, MOV or WebM video.",
    tooBig: "Videos must be 250 MB or smaller.",
  },
};
const kindOf = (value: unknown) => (value === "video" ? "video" : "image");

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin } = await authenticate.admin(request);
  const params = new URL(request.url).searchParams;
  const kind = KINDS[kindOf(params.get("kind"))];
  // A file still processing after upload: its status (the picker asks every few seconds).
  const id = params.get("id");
  if (id) {
    if (!/^gid:\/\/shopify\/(Video|MediaImage|GenericFile)\/\d+$/.test(id)) return { error: "Unknown file." };
    try {
      const status = await admin.graphql(STATUS, { variables: { id } });
      const current = ((await status.json()) as { data?: { node?: FileNode | null } }).data?.node;
      if (current?.fileStatus === "FAILED") return { error: "Shopify couldn't process this file." };
      if (current?.fileStatus === "READY" && urlOf(current)) return { file: itemOf({ ...current, id }) };
      return { pending: id };
    } catch {
      return { pending: id };
    }
  }
  // Search words match the file name; quotes and wildcards are stripped from what the merchant typed.
  const words = (params.get("q") ?? "").replace(/[^\p{L}\p{N}._ -]/gu, " ").trim().split(/\s+/).filter(Boolean);
  const query = [kind.query, ...words.map((word) => `filename:*${word}*`)].join(" AND ");
  try {
    const response = await admin.graphql(LIST, {
      variables: { query, reverse: params.get("sort") !== "oldest", after: params.get("after") || null },
    });
    const { data } = (await response.json()) as {
      data?: { files?: { nodes?: FileNode[]; pageInfo?: { hasNextPage: boolean; endCursor: string | null } } };
    };
    const files = (data?.files?.nodes ?? []).filter((node) => node.fileStatus === "READY" && urlOf(node)).map(itemOf);
    const page = data?.files?.pageInfo;
    return { files, next: page?.hasNextPage ? page.endCursor : null };
  } catch (error) {
    console.error("Listing files failed", error);
    return { files: [], next: null, error: "Couldn't load your files." };
  }
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { admin } = await authenticate.admin(request);
  // Before reading it all into memory (the form around the file adds a little).
  if (Number(request.headers.get("content-length") ?? 0) > KINDS.video.maxBytes + 1024 * 1024) return { error: "This file is too big." };
  const form = await request.formData();
  const file = form.get("file");
  const kindName = kindOf(form.get("kind"));
  const kind = KINDS[kindName];
  if (!(file instanceof File)) return { error: "No file was sent." };
  if (!kind.types[file.type]) return { error: kind.wrongType };
  if (file.size > kind.maxBytes) return { error: kind.tooBig };
  const isSvg = file.type === "image/svg+xml";
  const resource = kindName === "video" ? "VIDEO" : isSvg ? "FILE" : "IMAGE";

  try {
    // 1. A staged upload target in Shopify's storage.
    const staged = await admin.graphql(STAGE, {
      variables: {
        input: [
          {
            filename: file.name || `upload.${kind.types[file.type]}`,
            mimeType: file.type,
            fileSize: String(file.size),
            httpMethod: "POST",
            resource,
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
      variables: { files: [{ originalSource: target.resourceUrl, contentType: resource }] },
    });
    const createdJson = (await created.json()) as {
      data?: { fileCreate?: { files?: FileNode[]; userErrors?: { message: string }[] } };
    };
    const node = createdJson.data?.fileCreate?.files?.[0];
    const createError = createdJson.data?.fileCreate?.userErrors?.[0]?.message;
    if (!node?.id) return { error: createError ?? "Shopify couldn't create the file." };

    // 4. Files are processed in the background: wait for the CDN url (videos take longer).
    let ready: FileNode | null = node.fileStatus === "READY" && urlOf(node) ? node : null;
    // At most ~40 s in this request (the tunnel and some proxies cut requests near 100 s):
    // a video still processing is returned as `pending`, and the picker asks again with GET ?id=.
    const attempts = kindName === "video" ? 20 : 15;
    for (let attempt = 0; !ready && attempt < attempts; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, kindName === "video" ? 2000 : 800));
      const status = await admin.graphql(STATUS, { variables: { id: node.id } });
      const statusJson = (await status.json()) as { data?: { node?: FileNode | null } };
      const current = statusJson.data?.node;
      if (current?.fileStatus === "FAILED") return { error: `Shopify couldn't process this ${kindName}.` };
      if (current?.fileStatus === "READY" && urlOf(current)) ready = { ...current, id: node.id };
    }
    if (!ready) return kindName === "video" ? { pending: node.id } : { error: "The upload is still processing in Shopify Files. Pick it from the list in a minute." };
    return { file: itemOf(ready) };
  } catch (error) {
    const detail = error as { body?: { errors?: unknown }; message?: string };
    const text = JSON.stringify(detail.body?.errors ?? detail.message ?? String(error));
    console.error("Upload to Shopify Files failed", text);
    // Without write_files (not granted yet) Shopify answers "Access denied".
    if (/access denied|write_files|not approved/i.test(text)) return { error: "needs-access" };
    return { error: "The upload failed. Try again." };
  }
};
