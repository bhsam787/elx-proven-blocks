import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { useFetcher, useLoaderData, useLocation } from "react-router";
import { authenticate } from "../shopify.server";
import { shopOverview } from "../services/shop-overview.server";
import { rateLimited, submitSupport, supportInbox, validateSupport } from "../services/support.server";
import { PageHero } from "../components/PageHero";
import { WatchVideo } from "../components/WatchVideo";
import { VIDEO_GROUPS, VIDEOS, type VideoId } from "../data/videos";
import { FREE_SECTIONS } from "../plans";
import { SWAP_DAYS } from "../utils/freeSlots";
import { scrollToEl } from "../utils/scroll";
import { rememberPage } from "../utils/pageMemory";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin } = await authenticate.admin(request);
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
  return { ...(await contact()), inbox: supportInbox() };
};

export const clientLoader = rememberPage;

export const action = async ({ request }: ActionFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const [shop, form] = await Promise.all([shopOverview(session.shop), request.formData()]);
  const field = (key: string) => String(form.get(key) ?? "").trim();
  const input = {
    shop: session.shop,
    shopId: shop.id,
    email: field("email"),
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
  { title: "Make it yours", text: "Open a section in the library and click “Add to my store”. Change what you like, then save.", picture: <EditPicture /> },
  { title: "Click “Add to theme”", text: "On Free, click “Make it live” first. We copy the section's ID and open your theme editor.", picture: <AddPicture /> },
  { title: "Click the new block", text: "The “ELX Proven Section” block is already on the page. Click it in the sidebar.", picture: <BlockPicture /> },
  { title: "Paste the ID", text: "Click the Section ID field and press Cmd + V (Mac) or Ctrl + V (Windows). Lost the ID? Copy it again in My sections.", picture: <PastePicture /> },
  { title: "Save the theme", text: "Click Save in the theme editor. Your section is on your store.", picture: <SavePicture /> },
];

const MORE = [
  { icon: "drag-handle", title: "Move it", text: "Drag the block by its handle in the theme editor's sidebar, then save." },
  { icon: "duplicate", title: "Use several on one page", text: "Add the block once per section and paste a different ID into each." },
  { icon: "search", title: "Add the block by hand", text: "In the theme editor: Add block or Add section → Apps → “ELX Proven Section”. A block without an ID stays hidden on your store." },
] as const;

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
    a: "Open Plan in the menu and click “Switch plan”. You choose and confirm on Shopify's plan page, also to go back to Free. Upgrades start right away; a cheaper plan starts when the period you paid for ends. Nothing you made is deleted.",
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
    a: "Click Select image (or video, or the Upload tile in an icon picker). It opens your Shopify Files, where you can pick a file or upload a new one. The first upload asks you to allow file access. You can also upload in Shopify under Content → Files and pick the file here. For a video hosted elsewhere, use “Use a link”.",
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
          <WatchVideo slot="secondary-actions" id="add-section" />
          <s-button slot="secondary-actions" href="/app/library">
            Open the library
          </s-button>
          <ol className="pm-how">
            {STEPS.map((step, index) => (
              <li key={step.title}>
                <div className="pm-how__pic" aria-hidden="true">
                  {step.picture}
                </div>
                <div className="pm-how__copy">
                  <span className="pm-how__n" aria-hidden="true">
                    {index + 1}
                  </span>
                  <div>
                    <h3>{step.title}</h3>
                    <p>{step.text}</p>
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </s-section>
        <s-section heading="Move or add the block">
          <ul className="pm-tips">
            {MORE.map((item) => (
              <li key={item.title}>
                <span className="pm-tips__icon" aria-hidden="true">
                  <s-icon type={item.icon} />
                </span>
                <div>
                  <h3>{item.title}</h3>
                  <p>{item.text}</p>
                </div>
              </li>
            ))}
          </ul>
        </s-section>
        <Videos />
        <Faq />
        <SupportForm {...data} />
      </s-stack>
    </s-page>
  );
}

/** Every how-to video, by topic. Hidden until the first one is on YouTube. */
function Videos() {
  if (!VIDEOS.length) return null;
  return (
    <s-section heading="Short videos" subheading="About a minute each, with voice and captions.">
      <div className="pm-videos">
        {VIDEO_GROUPS.map((group) => {
          const videos = VIDEOS.filter((video) => video.group === group);
          if (!videos.length) return null;
          return (
            <section key={group} aria-label={group}>
              <s-heading>{group}</s-heading>
              <ul>
                {videos.map((video) => (
                  <li key={video.id}>
                    <span>{video.title}</span>
                    <WatchVideo id={video.id as VideoId} label="Watch" />
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </s-section>
  );
}

/* Small drawings of the five steps: grey shapes, the part to click in black. */
const LINE = "#e3e3e3";
const SOFT = "#ebebeb";
const INK = "#303030";
const Picture = ({ children }: { children: ReactNode }) => (
  <svg viewBox="0 0 240 104">
    <path d="M24 104V22a8 8 0 0 1 8-8h176a8 8 0 0 1 8 8v82" fill="#fff" stroke={LINE} />
    {children}
  </svg>
);
const Bar = ({ x, y, w, h = 6, fill = LINE }: { x: number; y: number; w: number; h?: number; fill?: string }) => (
  <rect x={x} y={y} width={w} height={h} rx={Math.min(h / 2, 5)} fill={fill} />
);
const Word = ({ x, y, fill = "#fff", children }: { x: number; y: number; fill?: string; children: string }) => (
  <text x={x} y={y} textAnchor="middle" fontSize={9} fontWeight={650} fill={fill}>
    {children}
  </text>
);
const Pointer = ({ x, y }: { x: number; y: number }) => (
  <path d={`M${x} ${y}l4.6 14.4 3-5.6 6-2.4z`} fill={INK} stroke="#fff" strokeWidth={1.5} strokeLinejoin="round" />
);

/** The editor: settings on the left, the section on the right. */
function EditPicture() {
  return (
    <Picture>
      <Bar x={36} y={28} w={30} />
      <rect x={36} y={42} width={66} height={14} rx={4} fill="#fff" stroke={INK} strokeWidth={1.5} />
      <Bar x={42} y={46} w={34} fill={INK} />
      <rect x={36} y={62} width={66} height={14} rx={4} fill="#fff" stroke={LINE} />
      <Bar x={42} y={66} w={44} />
      <rect x={36} y={82} width={66} height={14} rx={4} fill="#fff" stroke={LINE} />
      <Bar x={42} y={86} w={26} />
      <path d="M114 104V28h90v76" fill={SOFT} />
      <rect x={124} y={46} width={70} height={36} rx={6} fill="#fff" stroke={LINE} />
      <Bar x={132} y={55} w={42} fill={INK} />
      <Bar x={132} y={67} w={52} />
    </Picture>
  );
}

/** The button at the top of the editor. */
function AddPicture() {
  return (
    <Picture>
      <Bar x={36} y={33} w={52} h={8} fill="#c9c9c9" />
      <rect x={126} y={25} width={78} height={24} rx={7} fill={INK} />
      <Word x={165} y={40}>Add to theme</Word>
      <path d="M36 104V62h168v42" fill={SOFT} />
      <Pointer x={180} y={43} />
    </Picture>
  );
}

/** The theme editor's sidebar with the new block picked. */
function BlockPicture() {
  return (
    <Picture>
      <path d="M98 15v89" stroke={LINE} />
      <Bar x={36} y={28} w={40} />
      <Bar x={36} y={42} w={50} />
      <rect x={31} y={54} width={62} height={18} rx={5} fill={INK} />
      <Bar x={38} y={60} w={40} fill="#fff" />
      <Bar x={36} y={80} w={44} />
      <path d="M110 104V28h94v76" fill={SOFT} />
      <rect x={118} y={52} width={78} height={24} rx={5} fill="#fff" stroke={INK} strokeWidth={1.5} strokeDasharray="4 3" />
      <Pointer x={76} y={64} />
    </Picture>
  );
}

/** The block's one field with an ID in it. */
function PastePicture() {
  return (
    <Picture>
      <Bar x={52} y={32} w={44} fill="#b5b5b5" />
      <rect x={52} y={46} width={136} height={26} rx={7} fill="#fff" stroke={INK} strokeWidth={1.5} />
      <text x={62} y={63} fontSize={11} fontWeight={650} fill={INK}>
        DLV-4K2P
      </text>
      <Bar x={52} y={82} w={96} />
    </Picture>
  );
}

/** Save, top right in the theme editor. */
function SavePicture() {
  return (
    <Picture>
      <Bar x={36} y={33} w={40} h={8} fill="#c9c9c9" />
      <rect x={156} y={25} width={48} height={24} rx={7} fill={INK} />
      <Word x={180} y={40}>Save</Word>
      <path d="M36 104V62h168v42" fill={SOFT} />
      <rect x={76} y={74} width={88} height={20} rx={10} fill="#fff" stroke={LINE} />
      <path d="m90 84 3 3 6-6.4" fill="none" stroke="#29845a" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
      <Word x={128} y={87} fill={INK}>Live</Word>
    </Picture>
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

function SupportForm({ email, shopName, inbox }: ReturnType<typeof useLoaderData<typeof loader>>) {
  const fetcher = useFetcher<typeof action>();
  const [message, setMessage] = useState("");
  const sending = fetcher.state !== "idle";
  const result = fetcher.data;
  const errors: Record<string, string> = result && !result.ok ? result.errors : {};
  const [done, setDone] = useState<{ ref: string; email: string } | null>(null);
  const messageRef = useFieldEvent("input", setMessage);

  useEffect(() => {
    if (fetcher.state !== "idle" || !result?.ok) return;
    setDone({ ref: result.ref, email: result.email });
    setMessage("");
    shopify.toast.show("Message sent");
  }, [fetcher.state, result]);

  const mailto = inbox ? `mailto:${inbox}?subject=${encodeURIComponent("[Proven Section] Question")}&body=${encodeURIComponent(message)}` : null;

  return (
    <div id="contact" className="pv-help-anchor">
      <s-section heading="Need a hand? Write to us." subheading="Real people at Echologyx read every message and reply within 1 business day.">
        {done ? (
          <s-banner tone="success" heading="Thanks, we got your message">
            <s-paragraph>
              We&apos;ll reply to <s-text type="strong">{done.email}</s-text> within one business day. Your reference is{" "}
              <s-text type="strong">#{done.ref}</s-text>.
            </s-paragraph>
            <s-button slot="secondary-actions" onClick={() => setDone(null)}>
              Send another message
            </s-button>
          </s-banner>
        ) : (
          <fetcher.Form method="post" noValidate>
            <s-stack gap="base">
              <s-email-field label="Your email" name="email" autocomplete="email" defaultValue={email} required error={errors.email || undefined} />
              <s-text-area
                ref={messageRef}
                label="How can we help?"
                name="message"
                rows={5}
                maxLength={5000}
                value={message}
                required
                error={errors.message || undefined}
                placeholder="What are you trying to do, and what happens instead? A page link or section ID helps a lot."
              />
              {result && !result.ok && result.error && (
                <s-banner tone="critical">
                  {result.error} {mailto && <s-link href={mailto}>Email us instead</s-link>}
                </s-banner>
              )}
              <s-grid gridTemplateColumns="1fr auto" gap="base" alignItems="center">
                <s-text color="subdued">We include your store{shopName ? ` (${shopName})` : ""} so we can help faster.</s-text>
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
      </s-section>
    </div>
  );
}
