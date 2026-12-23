import { AddToThemeLink } from "./WidgetId";

/** Store link that puts this browser tab in one test group (read by the block's inline script). */
const abLink = (url: string, code: string, group: "show" | "hide") => {
  const link = new URL(url);
  link.searchParams.set("elx_ab", `${code}.${group}`);
  return link.toString();
};

/**
 * "See it live" for a running test: the variation (section shown) and the control
 * (section hidden) on the live store, or a note that the section isn't on the live theme.
 */
export function AbPreviewLinks({
  code,
  previewUrl,
  onTheme,
  addUrl,
}: {
  code: string;
  previewUrl: string | null;
  onTheme: boolean | null;
  addUrl: string | null;
}) {
  if (previewUrl)
    return (
      <div className="pv-ab-preview">
        <span>See it live:</span>
        <s-button variant="secondary" icon="view" href={abLink(previewUrl, code, "show")} target="_blank">
          Variation (with the section)
        </s-button>
        <s-button variant="secondary" icon="hide" href={abLink(previewUrl, code, "hide")} target="_blank">
          Control (without it)
        </s-button>
        <small>Opens your live store in that group. Your visit isn&apos;t counted in the results.</small>
      </div>
    );
  if (onTheme === false)
    return (
      <div className="pv-ab-preview">
        <small>
          This section isn&apos;t on your live theme, so no shopper sees it right now and the test can&apos;t collect new
          data. Add it to your theme to keep the test going and preview both groups here.
        </small>
        {addUrl && <AddToThemeLink code={code} href={addUrl} />}
      </div>
    );
  return null;
}
