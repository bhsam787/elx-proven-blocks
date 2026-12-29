import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Custom icons for a section's icon picker. The upload tile opens a "Select file"
 * modal like Shopify's own: search, sort, a drop zone with "Upload file", and the
 * store's images from Shopify Files; Done puts the picked file's CDN url in the
 * setting. The storefront's ps-icon snippet / PS.iconImg show any value with "//"
 * as an image. Uploading asks for the optional write_files scope the first time.
 */
type FileItem = { id: string; url: string; alt: string; name: string; thumb?: string };
export type FileKind = "image" | "video";
type Page = { files?: FileItem[]; next?: string | null; error?: string };

const isCustomIcon = (value: unknown): value is string => typeof value === "string" && value.includes("//");

/** A small version of a Shopify CDN image for tiles. */
const thumb = (url: string, width = 96) =>
  /cdn\.shopify\.com/.test(url) && !/\.svg(\?|$)/i.test(url) ? `${url}${url.includes("?") ? "&" : "?"}width=${width}` : url;

const ACCEPT: Record<FileKind, string> = {
  image: "image/png,image/jpeg,image/webp,image/gif,image/svg+xml",
  video: "video/mp4,video/quicktime,video/webm",
};
const HINT: Record<FileKind, string> = {
  image: "Drag and drop images (PNG, JPG, WebP, GIF or SVG, up to 20 MB)",
  video: "Drag and drop videos (MP4, MOV or WebM, up to 250 MB). Shopify converts them; larger videos take a minute.",
};
let modalCount = 0;

export function CustomIconTiles({ value, onChange }: { value: unknown; onChange: (value: string) => void }) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <>
      {isCustomIcon(value) && (
        <button type="button" role="radio" aria-checked title="Your icon" className="pve-icons__item is-on pve-icons__custom">
          <img src={thumb(value)} alt="" width={18} height={18} />
        </button>
      )}
      <button
        type="button"
        className="pve-icons__item pve-icons__action"
        title="Upload your own icon or pick one from Shopify Files"
        onClick={() => setOpen(true)}
      >
        <s-icon type="upload" />
        <span>{isCustomIcon(value) ? "Change icon" : "Upload icon"}</span>
      </button>
      {open && (
        <FilePicker
          current={isCustomIcon(value) ? value : null}
          onClose={close}
          onPick={onChange}
          kind="image"
        />
      )}
    </>
  );
}

export function FilePicker({
  current,
  onClose,
  onPick,
  kind = "image",
}: {
  current: string | null;
  onClose: () => void;
  onPick: (url: string) => void;
  kind?: FileKind;
}) {
  const modal = useRef<HTMLElementTagNameMap["s-modal"]>(null);
  const input = useRef<HTMLInputElement>(null);
  const search = useRef<HTMLElement>(null);
  const [id] = useState(() => `pve-files-${++modalCount}`);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<"newest" | "oldest">("newest");
  const [files, setFiles] = useState<FileItem[] | null>(null);
  const [next, setNext] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [picked, setPicked] = useState<string | null>(current);
  const [uploading, setUploading] = useState(0);
  const [dragging, setDragging] = useState(false);
  // Upload access was refused or can't be asked for: say so in the picker, with a way forward.
  const [noAccess, setNoAccess] = useState(false);

  // Open on mount; tell the parent when Shopify's modal closes (×, Esc, Cancel, Done).
  useEffect(() => {
    const element = modal.current;
    if (!element) return;
    element.addEventListener("hide", onClose);
    element.showOverlay();
    return () => element.removeEventListener("hide", onClose);
  }, [onClose]);

  const asked = useRef(0);
  const load = useCallback(
    async (after: string | null) => {
      const request = ++asked.current;
      const params = new URLSearchParams({ sort, kind });
      if (query.trim()) params.set("q", query.trim());
      if (after) params.set("after", after);
      const page = (await fetch(`/app/api/files?${params}`)
        .then((response) => response.json())
        .catch(() => ({ error: "Couldn't load your files." }))) as Page;
      // A slow answer to an older search must not replace a newer one.
      if (request !== asked.current) return;
      if (after && page.error) {
        // "Load more" stays, to try again.
        shopify.toast.show(page.error, { isError: true });
        return;
      }
      setError(page.error ?? "");
      setNext(page.next ?? null);
      setFiles((list) => (after ? [...(list ?? []), ...(page.files ?? [])] : (page.files ?? [])));
    },
    [query, sort, kind],
  );

  // Reload when the search (debounced) or the sort changes.
  useEffect(() => {
    const timer = window.setTimeout(() => void load(null), query ? 300 : 0);
    return () => window.clearTimeout(timer);
  }, [load, query]);

  // Polaris fields don't fire React's onInput: listen natively.
  useEffect(() => {
    const field = search.current;
    if (!field) return;
    const onInput = () => setQuery(String((field as unknown as { value?: string }).value ?? ""));
    field.addEventListener("input", onInput);
    return () => field.removeEventListener("input", onInput);
  }, []);

  const uploadOne = async (file: File, retried = false): Promise<FileItem | null> => {
    const body = new FormData();
    body.append("file", file);
    body.append("kind", kind);
    const result = (await fetch("/app/api/files", { method: "POST", body })
      .then((response) => response.json())
      .catch(() => ({ error: "The upload failed. Try again." }))) as { file?: FileItem; error?: string; pending?: string };
    // Videos can take minutes in Shopify: ask for the status every 3 s (up to ~4 min).
    for (let attempt = 0; result.pending && attempt < 80; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 3000));
      const next = (await fetch(`/app/api/files?id=${encodeURIComponent(result.pending)}`)
        .then((response) => response.json())
        .catch(() => ({ pending: result.pending }))) as typeof result;
      Object.assign(result, { pending: undefined }, next);
    }
    if (result.pending) result.error = "The video is still processing in Shopify Files. Pick it from the list in a minute.";
    if (result.error === "needs-access" && !retried) {
      // First upload: the merchant approves access to their store's files once.
      const answer = await shopify.scopes.request(["write_files"]).catch(() => null);
      if (answer?.result === "granted-all") return uploadOne(file, true);
      setNoAccess(true);
      return null;
    }
    if (!result.file) {
      if (result.error === "needs-access") setNoAccess(true);
      else shopify.toast.show(result.error ?? "The upload failed.", { isError: true });
      return null;
    }
    return result.file;
  };

  const upload = async (list: FileList | File[]) => {
    const images = [...list].filter((file) => ACCEPT[kind].split(",").includes(file.type));
    if (!images.length) {
      shopify.toast.show(kind === "video" ? "Use an MP4, MOV or WebM video." : "Use a PNG, JPG, WebP, GIF or SVG image.", { isError: true });
      return;
    }
    setUploading(images.length);
    for (const file of images) {
      const done = await uploadOne(file);
      if (done) {
        setFiles((current) => [done, ...(current ?? []).filter((item) => item.id !== done.id)]);
        setPicked(done.url);
      }
      setUploading((count) => count - 1);
    }
  };

  // Done / double-click: set the icon, then let the modal close itself (its "hide" unmounts it).
  const choose = (url: string) => {
    onPick(url);
    modal.current?.hideOverlay();
  };

  const loadMore = async () => {
    setLoadingMore(true);
    await load(next);
    setLoadingMore(false);
  };

  return (
    <s-modal ref={modal as never} id={id} heading={kind === "video" ? "Select video" : "Select file"} size="large">
      <div className="pve-fp">
        <div className="pve-fp__bar">
          <div className="pve-fp__search">
            <s-search-field ref={search as never} label="Search files" labelAccessibilityVisibility="exclusive" placeholder="Search files" />
          </div>
          <s-button
            variant="tertiary"
            icon="sort"
            accessibilityLabel={sort === "newest" ? "Sorted newest first. Show oldest first" : "Sorted oldest first. Show newest first"}
            onClick={() => setSort((now) => (now === "newest" ? "oldest" : "newest"))}
          >
            {sort === "newest" ? "Newest" : "Oldest"}
          </s-button>
        </div>

        {noAccess && (
          <s-banner tone="warning" heading="This app can't upload to your files yet">
            <s-paragraph>
              Uploading needs your OK to let the app add files to your store, and it wasn&apos;t given. You can still upload the file in Shopify
              (Content → Files) and pick it here{kind === "video" ? ", or use a link" : ""}.
            </s-paragraph>
            <s-button slot="secondary-actions" href="shopify://admin/content/files" target="_blank">
              Open Files in Shopify
            </s-button>
          </s-banner>
        )}
        <div
          className={`pve-fp__drop${dragging ? " is-drag" : ""}`}
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            if (event.dataTransfer.files.length) void upload(event.dataTransfer.files);
          }}
        >
          {uploading > 0 ? (
            <s-stack direction="inline" gap="small-200" alignItems="center">
              <s-spinner size="base" accessibilityLabel="Uploading" />
              <s-text>Uploading to Shopify Files…</s-text>
            </s-stack>
          ) : (
            <s-button onClick={() => input.current?.click()}>Upload file</s-button>
          )}
          <s-text color="subdued">{HINT[kind]}</s-text>
          <input
            ref={input}
            type="file"
            accept={ACCEPT[kind]}
            multiple
            hidden
            onChange={(event) => {
              const list = event.currentTarget.files;
              if (list?.length) void upload([...list]);
              event.currentTarget.value = "";
            }}
          />
        </div>

        {files === null ? (
          <div className="pve-fp__empty">
            <s-spinner size="large" accessibilityLabel={`Loading your ${kind}s`} />
          </div>
        ) : files.length ? (
          <div className="pve-fp__grid" role="listbox" aria-label={kind === "video" ? "Your videos" : "Your images"}>
            {files.map((file) => (
              <button
                key={file.id}
                type="button"
                role="option"
                aria-selected={picked === file.url}
                className={`pve-fp__file${picked === file.url ? " is-on" : ""}`}
                title={file.name}
                onClick={() => setPicked(file.url)}
                onDoubleClick={() => choose(file.url)}
              >
                <span className="pve-fp__img">
                  {kind === "video" && !file.thumb ? (
                    <s-icon type="video" color="subdued" />
                  ) : (
                    <img src={thumb(file.thumb || file.url, 240)} alt={file.alt} loading="lazy" />
                  )}
                  {kind === "video" && <span className="pve-fp__play" aria-hidden="true" />}
                </span>
                <span className="pve-fp__name">{file.name}</span>
              </button>
            ))}
          </div>
        ) : (
          <div className="pve-fp__empty">
            <s-text color="subdued">{error || (query ? `No ${kind}s match “${query}”.` : `No ${kind}s in Shopify Files yet. Upload one above.`)}</s-text>
          </div>
        )}
        {next && files?.length ? (
          <div className="pve-fp__more">
            <s-button loading={loadingMore || undefined} onClick={() => void loadMore()}>
              Load more
            </s-button>
          </div>
        ) : null}
      </div>

      <s-button slot="secondary-actions" commandFor={id} command="--hide">
        Cancel
      </s-button>
      <s-button slot="primary-action" variant="primary" disabled={!picked || picked === current || undefined} onClick={() => picked && choose(picked)}>
        Done
      </s-button>
    </s-modal>
  );
}
