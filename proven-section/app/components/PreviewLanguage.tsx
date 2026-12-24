/**
 * The language a preview shows, shared by the section, Custom data, bundle and cart
 * editors. It changes from three places that stay in sync: the Translations tab, the
 * select in the preview bar and the language switcher in the previewed store's header.
 * The preview always shows the language being edited, so a change is never invisible.
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { PolarisSelect } from "../widgets/SettingsForm";
import { languageName, mainLanguage, PREVIEW_LANGUAGE_MESSAGE, type ShopLanguage } from "../utils/languages";

/** Calls back when a shopper-style click picks a language in a preview's store header. */
export function usePreviewLanguageClicks(onPick: (locale: string) => void) {
  const latest = useRef(onPick);
  latest.current = onPick;
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.data?.type !== PREVIEW_LANGUAGE_MESSAGE) return;
      latest.current(String(event.data.locale ?? ""));
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);
}

export function usePreviewLanguage({
  languages,
  editing,
  locale,
  onLocale,
  edited,
}: {
  languages: ShopLanguage[];
  /** What the open tab edits: a translation, the main-language texts, or neither. */
  editing: "translation" | "main" | null;
  /** The language picked in the Translations tab. */
  locale: string;
  onLocale: (locale: string) => void;
  /** Changes with every edit (compared by identity). */
  edited: unknown;
}) {
  // "" = the main language.
  const [shown, setShown] = useState("");
  const translating = editing === "translation";

  // Opening the Translations tab or changing its language shows that language; leaving it goes back.
  useEffect(() => setShown(translating ? locale : ""), [translating]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (translating) setShown(locale);
  }, [locale]); // eslint-disable-line react-hooks/exhaustive-deps
  // Editing a text shows the language it belongs to.
  const last = useRef(edited);
  useEffect(() => {
    if (last.current === edited) return;
    last.current = edited;
    if (editing) setShown(translating ? locale : "");
  }, [edited]); // eslint-disable-line react-hooks/exhaustive-deps

  const pick = useCallback(
    (next: string) => {
      const language = languages.find((item) => item.locale === next);
      if (!language) return;
      if (!language.primary) onLocale(next);
      setShown(language.primary ? "" : next);
    },
    [languages, onLocale],
  );
  usePreviewLanguageClicks(pick);
  return { shown, pick };
}

/** The language select in a preview bar (nothing when the store has one language). */
export function PreviewLanguageSelect({ languages, shown, onPick }: { languages: ShopLanguage[]; shown: string; onPick: (locale: string) => void }) {
  const main = mainLanguage(languages);
  if (!main || languages.length < 2) return null;
  return (
    <div className="pve-preview__source pve-preview__lang">
      <PolarisSelect
        label="Preview language"
        hideLabel
        value={shown || main.locale}
        options={languages.map((language) => ({ value: language.locale, label: language.name }))}
        onValue={onPick}
      />
    </div>
  );
}

/** Says which language the preview shows, how much is translated and what stays in the main language. */
export function PreviewLanguageNote({
  languages,
  shown,
  done,
  total,
  thing,
  page = true,
  action,
}: {
  languages: ShopLanguage[];
  shown: string;
  /** Translated texts of `total`, when they can be counted. */
  done?: number;
  total?: number;
  /** "section", "bundle"… */
  thing: string;
  /** The store page is around it. */
  page?: boolean;
  action?: ReactNode;
}) {
  if (!shown) return null;
  const main = mainLanguage(languages)?.name ?? "your main language";
  const name = languageName(languages, shown);
  return (
    <div className="pve-preview__note pve-preview__note--lang" role="status">
      <span>
        <strong>Preview in {name}.</strong>
        {total ? (done === total ? " All texts are translated." : ` ${done} of ${total} texts translated, the rest show ${main}.`) : ""}
        {page ? ` Only this ${thing} changes here: your theme and Shopify translate the rest of the page.` : ""}
      </span>
      {action}
    </div>
  );
}
