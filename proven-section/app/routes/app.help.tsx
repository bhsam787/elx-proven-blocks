import { useCallback, useEffect, useRef, useState } from "react";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { useFetcher, useLoaderData } from "react-router";
import { authenticate } from "../shopify.server";
import { shopWithWidgets } from "../services/shop-data.server";
import {
  rateLimited,
  submitSupport,
  supportInbox,
  validateSupport,
} from "../services/support.server";
import { SUPPORT_TOPICS } from "../services/support-topics";
import { PageHero } from "../components/PageHero";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  // The store's contact email pre-fills "Reply to" (the merchant can change it).
  const contact = async () => {
    try {
      const response = await admin.graphql(`#graphql
        query SupportShop { shop { name email contactEmail } }`);
      const { data } = await response.json();
      return { email: data?.shop?.contactEmail || data?.shop?.email || "", shopName: data?.shop?.name || "" };
    } catch {
      return { email: "", shopName: "" }; // Leave it blank: the merchant types it.
    }
  };
  const [shop, { email, shopName }] = await Promise.all([shopWithWidgets(session.shop), contact()]);
  return {
    email,
    shopName,
    inbox: supportInbox(),
    widgets: shop.widgets.map((w) => ({ code: w.code, name: w.name })),
  };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shop = await shopWithWidgets(session.shop);
  const form = await request.formData();
  const field = (key: string) => String(form.get(key) ?? "").trim();
  const input = {
    shop: session.shop,
    shopId: shop.id,
    topic: field("topic"),
    email: field("email"),
    name: field("name"),
    widgetCode: shop.widgets.some((w) => w.code === field("widget")) ? field("widget") : null,
    message: field("message"),
  };
  const errors = validateSupport(input);
  if (Object.keys(errors).length) return { ok: false as const, errors, error: null };
  if (rateLimited(session.shop))
    return { ok: false as const, errors: {}, error: "You've sent several messages in the last hour. Please wait a bit, or email us directly." };
  const result = await submitSupport(input);
  if (!result.ok)
    return { ok: false as const, errors: {}, error: "We couldn't send your message right now. Please email us directly." };
  return { ok: true as const, ref: result.ref, email: input.email };
};

const STEPS = [
  { title: "Open the section in the app", text: "Pick a section in the Section library and click “Customize & add to my store”, or open one you already made in My sections. Set texts, colors and layout with the live preview, then Save." },
  { title: "Click “Add to theme”", text: "We copy the section's ID (like DLV-4K2P) to your clipboard and open your theme editor on the right page." },
  { title: "The block is added for you", text: "The theme editor adds the “ELX Proven Section” block in the section's usual spot. Every section in the app shows through this one block." },
  { title: "Paste the ID", text: "The new block shows an orange “Almost there!” note with your section ID; the section itself appears once the ID is pasted. Click the block's Section ID field and press Cmd/Ctrl + V (the ID is already copied). Lost the clipboard? Click the ID in the note, or use the Copy button in My sections." },
  { title: "Save the theme", text: "Click Save in the theme editor. Your section is live." },
];

const MORE = [
  { title: "Move it", text: "In the theme editor's left sidebar, drag the ELX Proven Section block by its handle (⋮⋮) to another spot in the same section, or into another section that accepts app blocks. Save the theme afterwards." },
  { title: "Several sections on one page", text: "Add the ELX Proven Section block once per section. Each block shows the section whose ID you paste into it, so one page can have a delivery promise, trust badges and a countdown, each with its own ID." },
  { title: "Find the block later", text: "In the theme editor, click “Add block” (or “Add section”) → the Apps tab → “ELX Proven Section”. Blocks you already added are listed in the sidebar under their section. A block without an ID shows nothing on your store, only a reminder in the theme editor." },
];

const FAQ = [
  { q: "I added the block but it shows a message instead of my section", a: "That message only appears in the theme editor. It means the block's Widget ID is empty or doesn't match a section in the app. Copy the ID from My sections, paste it into the block and save. Shoppers never see the message: an empty block shows nothing." },
  { q: "My changes don't show on the store", a: "Click Save in the editor: saving updates your store right away. Then reload your store page (your browser may show a cached copy for a minute)." },
  { q: "Where do I put each section?", a: "Every section's page in the library has a “Where it goes” tip, and the editor repeats it under the preview. Most product-page sections work best right below Add to cart." },
  { q: "Does it work with my theme?", a: "Yes, with every Online Store 2.0 theme (all free Shopify themes and almost every paid one). Sections take your theme's fonts and colors automatically." },
  { q: "In Horizon, the section lands below the product instead of in the buy box", a: "Horizon groups the buy box in a block called Details, which apps can't target directly. In the theme editor, drag the ELX Proven Section block into Details (right below Buy buttons is a great spot) and save. Dawn and most other themes place it in the buy box by themselves." },
  { q: "My theme has its own sticky add-to-cart bar", a: "The Smart Sticky Add to Cart notices that and steps aside, so shoppers never see two bars. If you'd rather use ours, set “If your theme has its own sticky bar” to “Show this one anyway” and turn the theme's bar off." },
  { q: "Can I translate the sections?", a: "Yes. If your store has more than one language, open a section and use the Translations tab. Fields you leave blank show the main-language text." },
];

const FACTS = [
  { icon: "clock", title: "Reply within 1 business day", text: "Usually much faster, Monday to Friday." },
  { icon: "clipboard", title: "Add the section ID", text: "Pick it below so we can look at the exact section." },
  { icon: "lock", title: "We never change your theme", text: "Not without asking you first." },
] as const;

export default function Help() {
  const data = useLoaderData<typeof loader>();
  return (
    <s-page heading="Help">
      <s-link slot="breadcrumb-actions" href="/app">
        Home
      </s-link>
      <s-stack gap="base">
        <PageHero
          id="pv-help-title"
          eyebrow="Help center"
          title={
            <>
              How can we <em>help you?</em>
            </>
          }
          lead="Quick answers for setting up, placing and tuning your sections. Still stuck? Write to us at the bottom of this page: a real person reads every message."
          lines={[
            { text: "Stuck? The steps are right below, and a real human is one message away!", pose: "wave" },
            { text: "Tip: every section has its own ID. Copy it from My sections in one click.", pose: "wink" },
            { text: "Section not showing? Check that its ID is pasted into the theme block.", pose: "think" },
            { text: "Got an idea for a new section? Tell us, we read them all!", pose: "love" },
          ]}
        >
          <s-button variant="primary" href="#contact" icon="chat">
            Write to us
          </s-button>
          <s-button href="/app/widgets">My sections</s-button>
        </PageHero>
        <s-section heading="Add a section to your theme" subheading="Five steps from the app to your live store.">
          <s-button slot="secondary-actions" href="/app/widgets">
            My sections and their IDs
          </s-button>
          <s-button slot="secondary-actions" href="/app/library" icon="arrow-right">
            Open the library
          </s-button>
          <s-stack gap="base">
            <s-ordered-list>
              {STEPS.map((step) => (
                <s-list-item key={step.title}>
                  <s-text type="strong">{step.title}.</s-text> {step.text}
                </s-list-item>
              ))}
            </s-ordered-list>
            <s-divider />
            <s-heading>Placing and managing the block</s-heading>
            <s-unordered-list>
              {MORE.map((item) => (
                <s-list-item key={item.title}>
                  <s-text type="strong">{item.title}.</s-text> {item.text}
                </s-list-item>
              ))}
            </s-unordered-list>
          </s-stack>
        </s-section>
        <s-section heading="Common questions" id="faq">
          <div className="pm-faq">
            {FAQ.map(({ q, a }) => (
              <details key={q}>
                <summary>{q}</summary>
                <div>
                  <s-paragraph>{a}</s-paragraph>
                </div>
              </details>
            ))}
          </div>
        </s-section>
        <SupportForm {...data} />
      </s-stack>
    </s-page>
  );
}

/**
 * React 18 doesn't wire onChange/onInput on custom elements reliably, so this
 * listens to the Polaris field's native event through a callback ref (it
 * re-binds when the form remounts after "Send another message").
 */
function useFieldEvent(event: "input" | "change", onValue: (value: string) => void) {
  const latest = useRef(onValue);
  latest.current = onValue;
  const cleanup = useRef<(() => void) | null>(null);
  return useCallback(
    (element: HTMLElement | null) => {
      cleanup.current?.();
      cleanup.current = null;
      if (!element) return;
      const handler = () => latest.current(String((element as HTMLElement & { value?: string }).value ?? ""));
      element.addEventListener(event, handler);
      cleanup.current = () => element.removeEventListener(event, handler);
    },
    [event],
  );
}

function SupportForm({ email, shopName, inbox, widgets }: ReturnType<typeof useLoaderData<typeof loader>>) {
  const fetcher = useFetcher<typeof action>();
  const [topic, setTopic] = useState("");
  const [message, setMessage] = useState("");
  const sending = fetcher.state !== "idle";
  const result = fetcher.data;
  const errors: Record<string, string> = result && !result.ok ? result.errors : {};
  const [done, setDone] = useState<{ ref: string; email: string } | null>(null);
  const topicRef = useFieldEvent("change", setTopic);
  const messageRef = useFieldEvent("input", setMessage);

  useEffect(() => {
    if (fetcher.state !== "idle" || !result?.ok) return;
    setDone({ ref: result.ref, email: result.email });
    setMessage("");
    setTopic("");
    shopify.toast.show("Message sent");
  }, [fetcher.state, result]);

  const mailto = inbox
    ? `mailto:${inbox}?subject=${encodeURIComponent(`[Proven Section] ${topic || "Question"}`)}&body=${encodeURIComponent(message)}`
    : null;

  return (
    <s-section heading="Need a hand? Write to us." id="contact">
      <s-query-container>
        <s-grid gridTemplateColumns="@container (inline-size <= 640px) 1fr, 1fr 2fr" gap="large">
          <s-stack gap="base">
            <s-paragraph>
              Real people from the Echologyx conversion team read every message. We help you pick, set up and place the
              right sections.
            </s-paragraph>
            {FACTS.map((fact) => (
              <s-grid key={fact.title} gridTemplateColumns="auto 1fr" gap="small-200" alignItems="start">
                <s-icon type={fact.icon} color="subdued" />
                <s-stack gap="small-500">
                  <s-text type="strong">{fact.title}</s-text>
                  <s-text color="subdued">{fact.text}</s-text>
                </s-stack>
              </s-grid>
            ))}
            {inbox && (
              <s-text color="subdued">
                Prefer email? <s-link href={`mailto:${inbox}`}>{inbox}</s-link>
              </s-text>
            )}
          </s-stack>

          {done ? (
            <s-banner tone="success" heading="Thanks, your message is on its way">
              <s-paragraph>
                We&apos;ll reply to <s-text type="strong">{done.email}</s-text> within one business day. Your reference
                is <s-text type="strong">#{done.ref}</s-text>.
              </s-paragraph>
              <s-button slot="secondary-actions" onClick={() => setDone(null)}>
                Send another message
              </s-button>
            </s-banner>
          ) : (
            <fetcher.Form method="post" noValidate>
              <s-stack gap="base">
                <s-grid gridTemplateColumns="@container (inline-size <= 640px) 1fr, 1fr 1fr" gap="base">
                  <s-text-field
                    label="Your name"
                    name="name"
                    autocomplete="name"
                    placeholder="Optional"
                    maxLength={120}
                  />
                  <s-email-field
                    label="Reply to"
                    name="email"
                    autocomplete="email"
                    defaultValue={email}
                    required
                    error={errors.email || undefined}
                  />
                </s-grid>
                <s-select
                  ref={topicRef}
                  label="What do you need help with?"
                  name="topic"
                  placeholder="Choose a topic"
                  value={topic}
                  required
                  error={errors.topic || undefined}
                >
                  {SUPPORT_TOPICS.map((item) => (
                    <s-option key={item} value={item}>
                      {item}
                    </s-option>
                  ))}
                </s-select>
                {widgets.length > 0 && (
                  <s-select label="Which section? (optional)" name="widget" placeholder="Not about a specific section">
                    {/* "none" matches no section code, so the server stores no section. */}
                    <s-option value="none">Not about a specific section</s-option>
                    {widgets.map((w) => (
                      <s-option key={w.code} value={w.code}>
                        {w.name} · {w.code}
                      </s-option>
                    ))}
                  </s-select>
                )}
                <s-text-area
                  ref={messageRef}
                  label="Your message"
                  name="message"
                  rows={6}
                  maxLength={5000}
                  value={message}
                  error={errors.message || undefined}
                  placeholder="What are you trying to do, and what happens instead? A page link helps a lot."
                />
                {result && !result.ok && result.error && (
                  <s-banner tone="critical">
                    {result.error} {mailto && <s-link href={mailto}>Email us instead</s-link>}
                  </s-banner>
                )}
                <s-grid gridTemplateColumns="1fr auto" gap="base" alignItems="center">
                  <s-text color="subdued">
                    We include your store{shopName ? ` (${shopName})` : ""} so we can help faster.
                  </s-text>
                  <s-button
                    variant="primary"
                    icon="send"
                    loading={sending || undefined}
                    onClick={(event) => (event.currentTarget as HTMLElement).closest("form")?.requestSubmit()}
                  >
                    Send message
                  </s-button>
                </s-grid>
              </s-stack>
            </fetcher.Form>
          )}
        </s-grid>
      </s-query-container>
    </s-section>
  );
}
