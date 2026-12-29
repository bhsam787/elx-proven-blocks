import type { ReactNode } from "react";
import type { HomeToolsData } from "../services/home.server";
import { PLAN_NAME, planWith, type PlanLimits } from "../plans";
import type { BlockStatus } from "./useActiveBlocks";
import { usePlan } from "./Plan";
import { WatchVideo } from "./WatchVideo";

interface Tool {
  title: string;
  text: string;
  /** From our own tests; the industry only, never a client. */
  proof: string;
  picture: ReactNode;
  /** What this store has of it; null = nothing yet. */
  status: { text: string; live: boolean } | null;
  action: { label: string; href: string };
  more?: { label: string; href: string };
  allows: (limits: PlanLimits) => boolean;
}

/** Home: everything the app does, with what this store already has of it. */
export function HomeTools({ tools, sections, proven, popular, winningTests, blocks }: {
  tools: HomeToolsData;
  /** The merchant's own sections. */
  sections: number;
  proven: number;
  popular: number;
  winningTests: number;
  blocks: BlockStatus;
}) {
  const { limits } = usePlan();
  const tests = tools.sectionTests + tools.bundleTests;
  // Only call something live once the theme is known to show it.
  const placed = (handle: string) => blocks.handles.includes(handle);

  const cards: Tool[] = [
    {
      title: "Proven sections",
      text: `${proven} sections for your product, home, collection and cart pages, each with the tests behind it.`,
      proof: `Built on ${winningTests} winning A/B tests`,
      picture: <SectionsPicture />,
      status: sections ? { text: sections === 1 ? "1 section" : `${sections} sections`, live: placed("proven-section") } : null,
      action: { label: "Browse sections", href: "/app/library" },
      more: { label: `${popular} popular sections`, href: "/app/popular" },
      allows: () => true,
    },
    {
      title: "Cart drawer",
      text: "Replaces your theme's cart with rewards, add-ons and a clear checkout button.",
      proof: "Free-shipping progress: +3.0%, median of 9 wins",
      picture: <CartPicture />,
      status: tools.drawer
        ? { text: placed("cart-drawer") ? "Live" : "Published", live: placed("cart-drawer") }
        : tools.drawers
          ? { text: "Not live", live: false }
          : null,
      action: { label: tools.drawers ? "Open cart drawer" : "Create a cart drawer", href: "/app/cart" },
      allows: (one) => one.cartDrawer,
    },
    {
      title: "Bundles",
      text: "Quantity breaks, sets, buy X get Y and build-your-own boxes, discounted at checkout.",
      proof: "Pack cards instead of a dropdown: 8 tests won at 5 brands",
      picture: <BundlePicture />,
      status: tools.activeBundles
        ? { text: `${tools.activeBundles} active`, live: placed("bundle") }
        : tools.bundles
          ? { text: "None active", live: false }
          : null,
      action: { label: tools.bundles ? "Open bundles" : "Create a bundle", href: "/app/bundles" },
      allows: (one) => one.liveBundles > 0,
    },
    {
      title: "A/B tests",
      text: "Show a section to part of your shoppers and see whether it really sells more on your store.",
      proof: "A winner is only called when we're 95% sure",
      picture: <TestPicture />,
      status: tests ? { text: `${tests} running`, live: true } : null,
      action: { label: tests ? "See your tests" : "Set up a test", href: "/app/ab-tests" },
      more: { label: "Analytics", href: "/app/analytics" },
      allows: (one) => one.sectionTests !== 0,
    },
  ];

  return (
    <s-section heading="Everything you can add" subheading="Sections, cart and bundles come from our winning A/B tests. Then test them on your own store.">
      <WatchVideo slot="secondary-actions" id="tour" label="Take the tour" />
      <div className="pv-tools">
        {cards.map((card) => (
          <article key={card.title} className="pv-tool">
            <div className="pv-tool__pic" aria-hidden="true">
              {card.picture}
            </div>
            <div className="pv-tool__body">
              <div className="pv-tool__head">
                <h3>{card.title}</h3>
                {!card.allows(limits) ? (
                  <s-badge icon="lock">{PLAN_NAME[planWith(card.allows)]}</s-badge>
                ) : (
                  card.status && <s-badge tone={card.status.live ? "success" : "neutral"}>{card.status.text}</s-badge>
                )}
              </div>
              <p>{card.text}</p>
              <p className="pv-tool__proof">
                <s-icon type="check-circle" tone="success" size="small" />
                <span>{card.proof}</span>
              </p>
              <div className="pv-tool__actions">
                <s-button href={card.action.href}>{card.action.label}</s-button>
                {card.more && (
                  <s-button variant="tertiary" href={card.more.href}>
                    {card.more.label}
                  </s-button>
                )}
              </div>
            </div>
          </article>
        ))}
      </div>
    </s-section>
  );
}

/* Small drawings of each tool: grey shapes, the part that matters in the brand orange. */
const LINE = "#e3e3e3";
const SOFT = "#f1f1f1";
const DARK = "#303030";
const HOT = "#fc4c02";
const HOT_SOFT = "#fff1ec";

const Picture = ({ children }: { children: ReactNode }) => <svg viewBox="0 0 320 132">{children}</svg>;
const Bar = ({ x, y, w, h = 6, fill = LINE }: { x: number; y: number; w: number; h?: number; fill?: string }) => (
  <rect x={x} y={y} width={w} height={h} rx={Math.min(h / 2, 6)} fill={fill} />
);
const Tick = ({ x, y }: { x: number; y: number }) => (
  <g>
    <circle cx={x} cy={y} r={6} fill={HOT} />
    <path d={`M${x - 2.6} ${y + 0.2}l1.9 1.9 3.5-3.9`} fill="none" stroke="#fff" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
  </g>
);

/** A product page with one section placed in it. */
function SectionsPicture() {
  return (
    <Picture>
      <path d="M56 132V26a10 10 0 0 1 10-10h188a10 10 0 0 1 10 10v106" fill="#fff" stroke={LINE} />
      <rect x={70} y={32} width={78} height={100} rx={7} fill={SOFT} />
      <Bar x={162} y={34} w={70} h={8} fill="#c9c9c9" />
      <Bar x={162} y={50} w={42} />
      <rect x={158} y={66} width={122} height={40} rx={9} fill={HOT_SOFT} stroke={HOT} strokeWidth={1.5} />
      <Tick x={172} y={78} />
      <Bar x={184} y={75} w={78} fill="#f9b59c" />
      <Tick x={172} y={95} />
      <Bar x={184} y={92} w={58} fill="#f9b59c" />
      <Bar x={162} y={116} w={88} h={20} fill={DARK} />
    </Picture>
  );
}

/** A drawer over the store: reward bar, two products, checkout. */
function CartPicture() {
  return (
    <Picture>
      <path d="M46 132V26a10 10 0 0 1 10-10h208a10 10 0 0 1 10 10v106" fill="#e9e9e9" stroke={LINE} />
      <Bar x={62} y={34} w={64} h={8} fill="#d8d8d8" />
      <rect x={62} y={52} width={40} height={80} rx={6} fill="#dedede" />
      <rect x={110} y={52} width={40} height={80} rx={6} fill="#dedede" />
      <path d="M160 132V16h104a10 10 0 0 1 10 10v106z" fill="#fff" />
      <Bar x={172} y={28} w={36} h={7} fill="#b5b5b5" />
      <Bar x={172} y={44} w={90} fill={HOT_SOFT} />
      <Bar x={172} y={44} w={62} fill={HOT} />
      {[58, 82].map((y) => (
        <g key={y}>
          <rect x={172} y={y} width={18} height={18} rx={4} fill={SOFT} />
          <Bar x={196} y={y + 3} w={46} h={5} />
          <Bar x={196} y={y + 11} w={26} h={5} />
        </g>
      ))}
      <Bar x={172} y={108} w={90} h={17} fill={DARK} />
    </Picture>
  );
}

/** Three packs, the middle one picked. */
function BundlePicture() {
  return (
    <Picture>
      {[0, 1, 2].map((index) => {
        const x = 46 + index * 80;
        const picked = index === 1;
        return (
          <g key={index}>
            <rect x={x} y={picked ? 20 : 28} width={68} height={picked ? 94 : 80} rx={10} fill={picked ? HOT_SOFT : "#fff"} stroke={picked ? HOT : LINE} strokeWidth={picked ? 1.5 : 1} />
            {Array.from({ length: index + 1 }, (_, item) => (
              <rect key={item} x={x + 34 - (index * 13 + 16) / 2 + item * 13} y={42} width={16} height={22} rx={4} fill={picked ? HOT : "#c9c9c9"} stroke="#fff" strokeWidth={1.5} />
            ))}
            <Bar x={x + 17} y={74} w={34} fill={picked ? "#f9b59c" : LINE} />
            <Bar x={x + 23} y={86} w={22} h={5} fill={picked ? "#f9b59c" : LINE} />
          </g>
        );
      })}
      <Tick x={182} y={24} />
    </Picture>
  );
}

/** The same page with and without the section. */
function TestPicture() {
  return (
    <Picture>
      {[
        { x: 52, name: "A" },
        { x: 172, name: "B" },
      ].map(({ x, name }) => (
        <g key={name}>
          <path d={`M${x} 132V28a10 10 0 0 1 10-10h76a10 10 0 0 1 10 10v104`} fill="#fff" stroke={name === "B" ? HOT : LINE} strokeWidth={name === "B" ? 1.5 : 1} />
          <circle cx={x + 17} cy={35} r={9} fill={name === "B" ? HOT : "#8a8a8a"} />
          <text x={x + 17} y={39} textAnchor="middle" fontSize={11} fontWeight={700} fill="#fff">
            {name}
          </text>
          <rect x={x + 10} y={52} width={76} height={26} rx={5} fill={SOFT} />
          {name === "B" && <rect x={x + 10} y={84} width={76} height={18} rx={5} fill={HOT_SOFT} stroke={HOT} strokeWidth={1} />}
          <Bar x={x + 10} y={name === "B" ? 110 : 86} w={76} h={16} fill={DARK} />
        </g>
      ))}
    </Picture>
  );
}
