import { useState, type ReactNode } from "react";
import { Icon } from "./Icon";
import { THEME_BLOCK_NAME } from "../sections/catalog";

/**
 * Copies text to the clipboard. The execCommand fallback runs synchronously
 * inside the click, so it still works when the Clipboard API is blocked in
 * the admin iframe or the document loses focus to the new tab.
 */
export function copyText(text: string): Promise<boolean> {
  let copied = false;
  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.cssText = "position:fixed;top:0;left:0;opacity:0;pointer-events:none";
    document.body.appendChild(area);
    area.select();
    copied = document.execCommand("copy");
    area.remove();
  } catch {
    // Fall through to the Clipboard API.
  }
  if (!navigator.clipboard?.writeText) return Promise.resolve(copied);
  return navigator.clipboard.writeText(text).then(
    () => true,
    () => copied,
  );
}

export function copiedToast(code: string) {
  shopify.toast.show(`Section ID ${code} copied — paste it into the ${THEME_BLOCK_NAME} block`, { duration: 8000 });
}

/** The widget ID as a code chip with a copy button. */
export function CopyCode({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className={`pv-code${copied ? " is-copied" : ""}`}
      title="Copy section ID"
      aria-label={`Copy section ID ${code}`}
      onClick={() => {
        void copyText(code).then((ok) => {
          if (!ok) {
            shopify.toast.show(`Couldn't copy. Select ${code} and copy it by hand.`, { isError: true });
            return;
          }
          setCopied(true);
          shopify.toast.show(`Section ID ${code} copied`);
          setTimeout(() => setCopied(false), 1600);
        });
      }}
    >
      {code}
      <span className="pv-code__btn">
        <Icon name={copied ? "check" : "copy"} size={14} />
        {copied ? "Copied" : "Copy"}
      </span>
    </button>
  );
}

/** ID chip plus the one-line "paste it into the block" hint. */
export function WidgetIdBox({ code, compact = false }: { code: string; compact?: boolean }) {
  return (
    <div className={`pv-wid${compact ? " pv-wid--compact" : ""}`}>
      <span className="pv-wid__label">Section ID</span>
      <CopyCode code={code} />
      <span className="pv-wid__hint">
        Paste this ID into the <strong>{THEME_BLOCK_NAME}</strong> block in your theme editor
      </span>
    </div>
  );
}

/**
 * "Add to theme": copies the widget ID, shows a toast, then opens the theme
 * editor deep link (the link's own navigation, so popup blockers stay quiet).
 */
let lastPending = { code: "", at: 0 };
/** Saves the section being added (once per 20 s per code, or forced on click). */
function markPending(code: string, force = false) {
  const now = Date.now();
  if (!force && lastPending.code === code && now - lastPending.at < 20000) return;
  lastPending = { code, at: now };
  const body = new FormData();
  body.set("code", code);
  void fetch("/app/api/pending", { method: "POST", body, keepalive: true }).catch(() => {});
}

export function AddToThemeLink({
  code,
  href,
  variant = "secondary",
  children,
}: {
  code: string;
  href: string;
  variant?: "primary" | "secondary";
  children?: ReactNode;
}) {
  return (
    // The wrapper hears hover/focus (a Polaris button is a web component).
    <span
      className="pv-addtheme"
      // Tells the theme editor which section is coming (see setPendingWidget), as
      // early as hover, so the metafield is written before the editor loads.
      onPointerEnter={() => markPending(code)}
      onFocus={() => markPending(code)}
    >
      <s-button
        variant={variant}
        href={href}
        target="_blank"
        icon="external"
        onClick={() => {
          void copyText(code);
          copiedToast(code);
          markPending(code, true);
        }}
      >
        {children ?? "Add to theme"}
      </s-button>
    </span>
  );
}
