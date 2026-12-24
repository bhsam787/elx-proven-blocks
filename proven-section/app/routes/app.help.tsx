import { useCallback, useEffect, useRef, useState } from "react";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { useFetcher, useLoaderData, useLocation } from "react-router";
import { authenticate } from "../shopify.server";
import { shopOverview } from "../services/shop-overview.server";
import { rateLimited, recentSupport, submitSupport, supportInbox, validateSupport } from "../services/support.server";
import { SUPPORT_TOPICS } from "../services/support-topics";
import { PageHero } from "../components/PageHero";
import { timeAgo } from "../utils/time";
import { FREE_SECTIONS } from "../plans";
import { SWAP_DAYS } from "../utils/freeSlots";
import { scrollToEl } from "../utils/scroll";
import { rememberPage } from "../utils/pageMemory";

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
  const overview = shopOverview(session.shop);
  const [shop, recent, { email, shopName }] = await Promise.all([overview, overview.then(({ id }) => recentSupport(id)), contact()]);
  return {
    recent,
    email,
    shopName,
    inbox: supportInbox(),
    widgets: shop.widgets.map((w) => ({ code: w.code, name: w.name })),
  };
};

export const clientLoader = rememberPage;

export const action = async ({ request }: ActionFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const [shop, form] = await Promise.all([shopOverview(session.shop), request.formData()]);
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
    return {
      ok: false as const,
      errors: {},
      error: "You've sent several messages in the last hour. Please wait a bit, or email us directly.",
    };
  const result = await submitSupport(input);
  if (!result.ok)
    return {
      ok: false as const,
      errors: {},
      error: "We couldn't send your message right now. Please email us directly.",
    };
  return { ok: true as const, ref: result.ref, email: input.email };
};

const STEPS = [
  {
    title: "Open the section in the app",
    text: "Open a section's page in the Section library and click “Add to my store”, or open one you already made in My sections. Set texts, colors and layout with the live preview, then Save.",
  },
  {
    title: "Click “Add to theme”",
    text: "Use the button at the top of the editor, or the Placement tab to add it to one page type at a time (product, collection, home, cart…). We copy the section's ID (like DLV-4K2P) to your clipboard and open your theme editor on the right page.",
  },
  {
    title: "The block is added for you",
    text: "The theme editor adds the “ELX Proven Section” block in the section's usual spot. Every section in the app shows through this one block.",
  },
  {
    title: "Paste the ID",
    text: "The new block shows an orange “Almost there!” note with your section ID; the section itself appears once the ID is pasted. Click the block's Section ID field and press Cmd/Ctrl + V (the ID is already copied). Lost the clipboard? Click the ID in the note, or use the Copy button in My sections.",
  },
  { title: "Save the theme", text: "Click Save in the theme editor. Your section is live." },
];

const MORE = [
  {
    title: "Move it",
    text: "In the theme editor's left sidebar, drag the ELX Proven Section block by its handle (⋮⋮) to another spot in the same section, or into another section that accepts app blocks. Save the theme afterwards.",
  },
  {
    title: "Several sections on one page",
    text: "Add the ELX Proven Section block once per section. Each block shows the section whose ID you paste into it, so one page can have a delivery promise, trust badges and a countdown, each with its own ID.",
  },
  {
    title: "Find the block later",
    text: "In the theme editor, click “Add block” (or “Add section”) → the Apps tab → “ELX Proven Section”. Blocks you already added are listed in the sidebar under their section. A block without an ID shows nothing on your store, only a reminder in the theme editor.",
  },
];

const FAQ_GROUPS = ["Plans", "Setting up", "Customizing", "Results and A/B tests", "Cart drawer and bundles"] as const;

const FAQ: { group: (typeof FAQ_GROUPS)[number]; q: string; a: string }[] = [
  {
    group: "Plans",
    q: `How do the ${FREE_SECTIONS} free sections work?`,
    a: `On the Free plan any ${FREE_SECTIONS} sections can be live, picked from the whole library, for as long as you like. Open a section and click “Make it live”. For the first 24 hours you can put another section in its place. After that you can swap 1 section every ${SWAP_DAYS} days. Editing a live section never counts as a swap.`,
  },
  {
    group: "Plans",
    q: "How do I swap one of my free sections?",
    a: "Open the section you want on your store and click “Make it live”. Choose which live section it replaces. The replaced one goes off your store and stays saved as a draft. My sections shows when your next swap is.",
  },
  {
    group: "Plans",
    q: "I deleted a free section. Can I add another one?",
    a: `Its place stays used. In its first 24 hours you can fill it with another section right away; after that, filling it uses your swap (1 every ${SWAP_DAYS} days). On Growth every section can be live.`,
  },
  {
    group: "Plans",
    q: "How do I upgrade, downgrade or cancel?",
    a: "Open Pricing and click the button under the plan you want, also to go back to Free. You confirm on Shopify's plan page. Upgrades start right away; a cheaper plan starts when the period you paid for ends. Nothing you made is deleted.",
  },
  {
    group: "Setting up",
    q: "I added the block but it shows a message instead of my section",
    a: "That message only appears in the theme editor. It means the block's Section ID is empty, doesn't match a section in the app, or the section is set to show on other pages (Placement tab). Copy the ID from My sections, paste it into the block and save. Shoppers never see the message: an empty block shows nothing.",
  },
  {
    group: "Setting up",
    q: "My changes don't show on the store",
    a: "Click Save in the editor: saving updates your store right away. Then reload your store page (your browser may show a cached copy for a minute).",
  },
  {
    group: "Setting up",
    q: "Where do I put each section?",
    a: "Every section's page in the library has a “Where it goes” tip, and the editor repeats it under the preview. Most product-page sections work best right below Add to cart.",
  },
  {
    group: "Setting up",
    q: "Does it work with my theme?",
    a: "Yes, with every Online Store 2.0 theme (all free Shopify themes and almost every paid one). Sections take your theme's fonts and colors automatically, and the editor preview uses your live theme's look.",
  },
  {
    group: "Setting up",
    q: "In Horizon, the section lands below the product instead of in the buy box",
    a: "Horizon groups the buy box in a block called Details, which apps can't target directly. In the theme editor, drag the ELX Proven Section block into Details (right below Buy buttons is a great spot) and save. Dawn and most other themes place it in the buy box by themselves.",
  },
  {
    group: "Setting up",
    q: "My theme has its own sticky add-to-cart bar",
    a: "The Smart Sticky Add to Cart notices that and steps aside, so shoppers never see two bars. If you'd rather use ours, set “If your theme has its own sticky bar” to “Show this one anyway” and turn the theme's bar off.",
  },
  {
    group: "Customizing",
    q: "How do I show a section only on some pages or products?",
    a: "Open the section and go to the Placement tab. Pick the page types and save: it applies on your store right away. To show different content on some products or collections, use the Custom data tab (it appears on sections whose content depends on them, like benefits, specs or a collection banner). Some sections only work on product or cart pages; those pages are locked for them.",
  },
  {
    group: "Customizing",
    q: "How do I change the layout or the look?",
    a: "The Layout card at the top of the editor switches between designs of the same section. The Design tab styles the whole section or any part of it (fonts, colors, spacing), with separate values for phones. For anything else, open Custom CSS.",
  },
  {
    group: "Customizing",
    q: "How do I use my own icons, images or videos?",
    a: "Click Select image (or video, or the Upload tile in an icon picker). It opens your Shopify Files, where you can pick a file or upload a new one. The first upload asks you to allow file access. You can also upload in Shopify under Content → Files and pick the file here, or paste a link with “Use a link”.",
  },
  {
    group: "Customizing",
    q: "Can I translate the sections?",
    a: "Yes. If your store has more than one language, open a section and use the Translations tab. Fields you leave blank show the main-language text.",
  },
  {
    group: "Results and A/B tests",
    q: "What do the numbers on the Analytics page mean?",
    a: "Revenue and orders there come from orders where the shopper saw an ELX section. That shows what a section is part of, not that it caused the sale. To measure that, run an A/B test.",
  },
  {
    group: "Results and A/B tests",
    q: "How do I test whether a section really helps my store?",
    a: "Click “Set up A/B test” in the section editor, or open the A/B tests page. The section is hidden from a share of your visitors, and we compare how both groups buy. Once there is enough data, the result is shown in plain words.",
  },
  {
    group: "Cart drawer and bundles",
    q: "How do I turn on the cart drawer?",
    a: "Open Cart drawer in the app menu, start from a template, customize it and publish it. Then turn on the “ELX Cart Drawer” app embed in your theme editor (Theme settings → App embeds) and save. The cart status card shows whether the embed is on.",
  },
  {
    group: "Cart drawer and bundles",
    q: "How do bundle discounts get applied?",
    a: "Bundles uses one automatic discount called “ELX Bundles” that the app manages for you. Approve the discount permission when the app asks, publish a bundle, and add the ELX Bundle block to your product page. No discount codes needed.",
  },
];

const scrollToId = (id: string) => scrollToEl(document.getElementById(id));

const matchesAll = (text: string, query: string) => {
  const hay = text.toLowerCase();
  return query
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => hay.includes(word));
};

const FACTS = [
  { icon: "clock", title: "Reply within 1 business day", text: "Usually much faster, Monday to Friday." },
  { icon: "clipboard", title: "Add the section ID", text: "Pick it below so we can look at the exact section." },
  { icon: "lock", title: "We never change your theme", text: "Not without asking you first." },
] as const;

export default function Help() {
  const data = useLoaderData<typeof loader>();
  const { hash } = useLocation();
  // In-page links (#faq, #contact, also from Home) don't scroll by themselves in the embedded admin.
  useEffect(() => {
    if (!hash) return;
    const timer = window.setTimeout(() => scrollToId(hash.slice(1)), 150);
    return () => window.clearTimeout(timer);
  }, [hash]);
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
          <s-button variant="primary" icon="chat" onClick={() => scrollToId("contact")}>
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
        <Faq />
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

function Faq() {
  const [query, setQuery] = useState("");
  const searchRef = useFieldEvent("input", setQuery);
  const q = query.trim();
  const shown = q ? FAQ.filter((item) => matchesAll(`${item.q} ${item.a} ${item.group}`, q)) : FAQ;
  return (
    <div id="faq" className="pv-help-anchor">
      <s-section heading="Common questions">
        <s-stack gap="base">
          <s-search-field
            ref={searchRef}
            label="Search the questions"
            labelAccessibilityVisibility="exclusive"
            placeholder="Search the questions, e.g. “not showing” or “upload”"
          />
          {shown.length === 0 ? (
            <s-banner tone="info" heading={`No answer matches “${q}”`}>
              <s-paragraph>Write to us and a real person will help.</s-paragraph>
              <s-button slot="secondary-actions" onClick={() => scrollToId("contact")}>
                Write to us
              </s-button>
            </s-banner>
          ) : (
            FAQ_GROUPS.map((group) => {
              const items = shown.filter((item) => item.group === group);
              if (!items.length) return null;
              return (
                <s-stack key={group} gap="small-200">
                  <s-heading>{group}</s-heading>
                  <div className="pm-faq">
                    {items.map(({ q: question, a }) => (
                      // Keyed by the query too, so results open while searching and close again after.
                      <details key={`${question}|${q ? "open" : ""}`} open={Boolean(q) || undefined}>
                        <summary>{question}</summary>
                        <div>
                          <s-paragraph>{a}</s-paragraph>
                        </div>
                      </details>
                    ))}
                  </div>
                </s-stack>
              );
            })
          )}
        </s-stack>
      </s-section>
    </div>
  );
}

function SupportForm({ email, shopName, inbox, widgets, recent }: ReturnType<typeof useLoaderData<typeof loader>>) {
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
    <div id="contact" className="pv-help-anchor">
      <s-section heading="Need a hand? Write to us.">
        <s-query-container>
          <s-grid gridTemplateColumns="@container (inline-size <= 640px) 1fr, 1fr 2fr" gap="large">
            <s-stack gap="base">
              <s-paragraph>
                Real people from the Echologyx conversion team read every message. We help you pick, set up and place
                the right sections.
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
              {recent.length > 0 && (
                <s-stack gap="small-200">
                  <s-divider />
                  <s-text type="strong">Your recent messages</s-text>
                  {recent.map((item) => (
                    <s-grid key={item.ref} gridTemplateColumns="1fr auto" gap="small-200" alignItems="center">
                      <s-stack gap="small-500">
                        <s-text>{item.topic}</s-text>
                        <s-text color="subdued">
                          #{item.ref} · {timeAgo(item.createdAt)}
                          {item.widgetCode ? ` · ${item.widgetCode}` : ""}
                        </s-text>
                      </s-stack>
                      <s-badge tone="success">Received</s-badge>
                    </s-grid>
                  ))}
                </s-stack>
              )}
            </s-stack>

            {done ? (
              <s-banner tone="success" heading="Thanks, your message is on its way">
                <s-paragraph>
                  We&apos;ll reply to <s-text type="strong">{done.email}</s-text> within one business day. Your
                  reference is <s-text type="strong">#{done.ref}</s-text>.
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
                    <s-select
                      label="Which section? (optional)"
                      name="widget"
                      placeholder="Not about a specific section"
                    >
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
    </div>
  );
}
