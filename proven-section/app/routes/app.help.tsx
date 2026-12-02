import { useEffect, useState } from "react";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { Link, useFetcher, useLoaderData } from "react-router";
import { authenticate } from "../shopify.server";
import { shopWithWidgets } from "../services/shop-data.server";
import {
  rateLimited,
  submitSupport,
  supportInbox,
  validateSupport,
} from "../services/support.server";
import { SUPPORT_TOPICS } from "../services/support-topics";
import { Icon } from "../components/Icon";
import { ElxBot } from "../components/ElxBot";
import { PageHero } from "../components/PageHero";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const shop = await shopWithWidgets(session.shop);
  // The store's contact email pre-fills "Reply to" (the merchant can change it).
  let email = "";
  let shopName = "";
  try {
    const response = await admin.graphql(`#graphql
      query SupportShop { shop { name email contactEmail } }`);
    const { data } = await response.json();
    email = data?.shop?.contactEmail || data?.shop?.email || "";
    shopName = data?.shop?.name || "";
  } catch {
    // Leave it blank: the merchant types it.
  }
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
  { title: "Paste the ID", text: "The new block already previews your section with an orange “Almost there!” note showing its ID. Click the block's Section ID field and press Cmd/Ctrl + V (the ID is already copied). Lost the clipboard? Click the ID in the note, or use the Copy button in My sections." },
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

export default function Help() {
  const data = useLoaderData<typeof loader>();
  return (
    <s-page heading="Help">
      <s-link slot="breadcrumb-actions" href="/app">
        Home
      </s-link>
      <div className="pv-stack">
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
          <a href="#contact" className="pv-pill pv-pill--primary">
            Write to us <Icon name="chat" size={15} />
          </a>
          <Link to="/app/widgets" className="pv-pill pv-pill--secondary">
            My sections
          </Link>
        </PageHero>
        <section className="pv-panel">
          <h2 className="pv-panel__title">Add a section to your theme</h2>
          <ol className="pv-steps">
            {STEPS.map((step) => (
              <li key={step.title}>
                <span>
                  <strong>{step.title}.</strong> {step.text}
                </span>
              </li>
            ))}
          </ol>
          <h3 className="pv-help__sub">Placing and managing the block</h3>
          <ul className="pv-help__list">
            {MORE.map((item) => (
              <li key={item.title}>
                <strong>{item.title}.</strong> {item.text}
              </li>
            ))}
          </ul>
          <div className="pv-hero__actions">
            <Link to="/app/widgets" className="pv-btn">
              My sections and their IDs
            </Link>
            <Link to="/app/library" className="pv-btn pv-btn--primary">
              Open the library <Icon name="arrow" size={15} />
            </Link>
          </div>
        </section>
        <s-section heading="Common questions" id="faq">
          <div className="pv-faq">
            {FAQ.map(({ q, a }) => (
              <details key={q}>
                <summary>{q}</summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </s-section>
        <SupportForm {...data} />
      </div>
    </s-page>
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
    <section className="pv-sup" id="contact">
      <div className="pv-sup__intro">
        <span className="pv-sup__eyebrow">
          <Icon name="chat" size={14} /> Contact support
        </span>
        <h2 className="pv-sup__title">Need a hand? Write to us.</h2>
        <p className="pv-sup__lead">
          Real people from the Echologyx conversion team read every message. We help you pick, set up and place the
          right sections.
        </p>
        <ul className="pv-sup__facts">
          <li>
            <span className="pv-sup__ficon">
              <Icon name="clock" size={16} />
            </span>
            <span>
              <strong>Reply within 1 business day</strong>
              <small>Usually much faster, Monday to Friday.</small>
            </span>
          </li>
          <li>
            <span className="pv-sup__ficon">
              <Icon name="copy" size={16} />
            </span>
            <span>
              <strong>Add the section ID</strong>
              <small>Pick it below so we can look at the exact section.</small>
            </span>
          </li>
          <li>
            <span className="pv-sup__ficon">
              <Icon name="lock" size={16} />
            </span>
            <span>
              <strong>We never change your theme</strong>
              <small>Not without asking you first.</small>
            </span>
          </li>
        </ul>
        {inbox && (
          <p className="pv-sup__direct">
            Prefer email? <a href={`mailto:${inbox}`}>{inbox}</a>
          </p>
        )}
      </div>

      {done ? (
        <div className="pv-sup__card pv-sup__done" role="status">
          <ElxBot pose="celebrate" size={96} />
          <h3>Thanks, your message is on its way</h3>
          <p>
            We&apos;ll reply to <strong>{done.email}</strong> within one business day. Your reference is{" "}
            <strong>#{done.ref}</strong>.
          </p>
          <button
            type="button"
            className="pv-btn pv-btn--sm"
            onClick={() => setDone(null)}
          >
            Send another message
          </button>
        </div>
      ) : (
        <fetcher.Form method="post" className="pv-sup__card" noValidate>
          <div className="pv-sup__grid">
            <label className="pv-sup__field">
              <span>Your name</span>
              <input name="name" autoComplete="name" placeholder="Optional" maxLength={120} />
            </label>
            <label className={`pv-sup__field${errors.email ? " has-error" : ""}`}>
              <span>Reply to</span>
              <input name="email" type="email" autoComplete="email" defaultValue={email} required />
              {errors.email && <em>{errors.email}</em>}
            </label>
          </div>
          <div className={`pv-sup__field${errors.topic ? " has-error" : ""}`}>
            <span>What do you need help with?</span>
            <div className="pv-sup__topics" role="radiogroup" aria-label="Topic">
              {SUPPORT_TOPICS.map((item) => (
                <label key={item} className={`pv-sup__topic${topic === item ? " is-on" : ""}`}>
                  <input
                    type="radio"
                    name="topic"
                    value={item}
                    checked={topic === item}
                    onChange={() => setTopic(item)}
                  />
                  {item}
                </label>
              ))}
            </div>
            {errors.topic && <em>{errors.topic}</em>}
          </div>
          {widgets.length > 0 && (
            <label className="pv-sup__field">
              <span>Which section? (optional)</span>
              <select name="widget" defaultValue="">
                <option value="">Not about a specific section</option>
                {widgets.map((w) => (
                  <option key={w.code} value={w.code}>
                    {w.name} · {w.code}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className={`pv-sup__field${errors.message ? " has-error" : ""}`}>
            <span>Your message</span>
            <textarea
              name="message"
              rows={6}
              maxLength={5000}
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              placeholder="What are you trying to do, and what happens instead? A page link helps a lot."
            />
            <small className="pv-sup__count">{message.length} / 5000</small>
            {errors.message && <em>{errors.message}</em>}
          </label>
          {result && !result.ok && result.error && (
            <p className="pv-sup__error" role="alert">
              {result.error} {mailto && <a href={mailto}>Email us instead</a>}
            </p>
          )}
          <div className="pv-sup__foot">
            <small>
              We include your store{shopName ? ` (${shopName})` : ""} so we can help faster.
            </small>
            <button type="submit" className="pv-pill pv-pill--primary pv-sup__send" disabled={sending}>
              {sending ? "Sending…" : "Send message"} <Icon name="arrow-right" size={16} />
            </button>
          </div>
        </fetcher.Form>
      )}
    </section>
  );
}
