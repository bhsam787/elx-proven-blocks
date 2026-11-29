import { Link } from "react-router";
import { Icon } from "../components/Icon";

const STEPS = [
  { title: "Pick a section", text: "Open the Section library and choose one. Each section shows the A/B tests it won." },
  { title: "Customize it", text: "Click “Customize & add to my store”. Change texts, colors and layout with a live preview of your store, then Save." },
  { title: "Add it to your theme", text: "Click “Add to theme”. Your theme editor opens with the section ready to place: move it where you like and save the theme." },
  { title: "Using more than one?", text: "Theme blocks with no Widget ID show your default section of that type. To show another version, copy its ID (e.g. DLV-4K2P) and paste it into the block's Widget ID field." },
];

const FAQ = [
  { q: "I added the block but it shows a message instead of my section", a: "That message only appears in the theme editor. It means no section of that type was saved yet, or the Widget ID doesn't match. Save the section in the app (or check the ID) and reload the theme editor." },
  { q: "My changes don't show on the store", a: "Click Save in the editor: saving updates your store right away. Then reload your store page (your browser may show a cached copy for a minute)." },
  { q: "Where do I put each section?", a: "Every section's page in the library has a “Where it goes” tip, and the editor repeats it under the preview. Most product-page sections work best right below Add to cart." },
  { q: "Does it work with my theme?", a: "Yes, with every Online Store 2.0 theme (all free Shopify themes and almost every paid one). Sections take your theme's fonts and colors automatically." },
  { q: "In Horizon, the section lands below the product instead of in the buy box", a: "Horizon groups the buy box in a block called Details, which apps can't target directly. In the theme editor, drag the section into Details (right below Buy buttons is a great spot) and save. Dawn and most other themes place it in the buy box by themselves." },
  { q: "My theme has its own sticky add-to-cart bar", a: "The Smart Sticky Add to Cart notices that and steps aside, so shoppers never see two bars. If you'd rather use ours, set “If your theme has its own sticky bar” to “Show this one anyway” and turn the theme's bar off." },
  { q: "Can I translate the sections?", a: "Yes. If your store has more than one language, open a section and use the Translations tab. Fields you leave blank show the main-language text." },
];

export default function Help() {
  return (
    <s-page heading="Help" inlineSize="large">
      <s-link slot="breadcrumb-actions" href="/app">
        Home
      </s-link>
      <div className="pv-stack">
        <section className="pv-panel">
          <h2 className="pv-panel__title">How it works</h2>
          <ol className="pv-steps">
            {STEPS.map((step) => (
              <li key={step.title}>
                <span>
                  <strong>{step.title}.</strong> {step.text}
                </span>
              </li>
            ))}
          </ol>
          <div className="pv-hero__actions">
            <Link to="/app/library" className="pv-btn pv-btn--primary">
              Open the library <Icon name="arrow" size={15} />
            </Link>
          </div>
        </section>
        <s-section heading="Common questions">
          <div className="pv-faq">
            {FAQ.map(({ q, a }) => (
              <details key={q}>
                <summary>{q}</summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </s-section>
        <section className="pv-panel">
          <h2 className="pv-panel__title">Need a hand?</h2>
          <p className="pv-panel__sub" style={{ marginTop: 0 }}>
            ELX - Proven Section is made by Echologyx, a conversion optimisation team. We&apos;re happy to help you pick
            and place the right sections.
          </p>
          <div>
            <a className="pv-btn" href="https://echologyx.com" target="_blank" rel="noreferrer">
              Contact Echologyx <Icon name="external" size={14} />
            </a>
          </div>
        </section>
      </div>
    </s-page>
  );
}
