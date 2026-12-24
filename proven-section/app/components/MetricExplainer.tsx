import { useState, type ReactNode } from "react";
import { GLOSSARY } from "./analytics-ui";
import { scrollToEl } from "../utils/scroll";

/** Asks the section table to sort by a metric (the table listens for it). */
export const SORT_EVENT = "pv-an-sort";

type Key = "viewers" | "used" | "conversion" | "revenue" | "rpv" | "times" | "privacy";

const TABS: {
  key: Key;
  label: string;
  icon: "view" | "cursor" | "cart" | "chart-line" | "person" | "split" | "lock";
  sortable: boolean;
}[] = [
  { key: "viewers", label: "Saw it", icon: "view", sortable: true },
  { key: "used", label: "Used it", icon: "cursor", sortable: true },
  { key: "conversion", label: "Bought", icon: "cart", sortable: true },
  { key: "revenue", label: "Revenue", icon: "chart-line", sortable: true },
  { key: "rpv", label: "Per visitor", icon: "person", sortable: true },
  { key: "times", label: "vs no ELX", icon: "split", sortable: true },
  { key: "privacy", label: "Privacy", icon: "lock", sortable: false },
];

/** 100 shoppers as dots; the first `lit` are highlighted. */
function Dots({ lit, total = 100, tone = "blue" }: { lit: number; total?: number; tone?: "blue" | "grey" }) {
  return (
    <div className={`pv-pa-mx-dots is-${tone}`} aria-hidden="true">
      {Array.from({ length: total }, (_, i) => (
        <i key={i} className={i < lit ? "is-on" : ""} style={{ transitionDelay: `${(i % 20) * 8}ms` }} />
      ))}
    </div>
  );
}

function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
  format,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
  format: (value: number) => string;
}) {
  return (
    <label className="pv-pa-mx-slider">
      <span>
        {label} <b>{format(value)}</b>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        style={{ ["--p" as string]: `${((value - min) / (max - min)) * 100}%` }}
      />
    </label>
  );
}

const money = (value: number) => `$${value.toLocaleString("en-US", { maximumFractionDigits: 2, minimumFractionDigits: value % 1 ? 2 : 0 })}`;

function SawIt() {
  const [visible, setVisible] = useState(60);
  const counts = visible >= 50;
  return (
    <>
      <div className="pv-pa-mx-screen" aria-hidden="true">
        <div className="pv-pa-mx-screen__bar">
          <i />
          <i />
          <i />
        </div>
        <div className="pv-pa-mx-screen__view">
          <div className="pv-pa-mx-screen__block" />
          <div className="pv-pa-mx-screen__block is-short" />
          <div className={`pv-pa-mx-screen__section${counts ? " is-counted" : ""}`} style={{ top: `${100 - visible}%` }}>
            ELX section
          </div>
        </div>
      </div>
      <div className="pv-pa-mx-copy">
        <p>{GLOSSARY.saw} It counts when at least half the section is on screen for a second.</p>
        <Slider label="On screen" value={visible} min={0} max={100} step={5} onChange={setVisible} format={(v) => `${v}%`} />
        <s-stack direction="inline">
          <s-badge tone={counts ? "success" : "neutral"} icon={counts ? "check" : "clock"}>
            {counts ? "Counts as a view after 1 second" : "Not a view yet: less than half is on screen"}
          </s-badge>
        </s-stack>
      </div>
    </>
  );
}

function UsedIt() {
  const [clicks, setClicks] = useState(12);
  return (
    <>
      <Dots lit={clicks} />
      <div className="pv-pa-mx-copy">
        <p>{GLOSSARY.used} Some sections, like badges, have nothing to click; they show a dash.</p>
        <Slider label="Shoppers who clicked" value={clicks} min={0} max={100} onChange={setClicks} format={(v) => `${v} of 100`} />
        <p className="pv-pa-mx-big">
          {clicks}% <small>used it</small>
        </p>
      </div>
    </>
  );
}

function Bought() {
  const [orders, setOrders] = useState(3);
  return (
    <>
      <Dots lit={orders} />
      <div className="pv-pa-mx-copy">
        <p>{GLOSSARY.conversion}</p>
        <Slider label="Shoppers who ordered" value={orders} min={0} max={20} onChange={setOrders} format={(v) => `${v} of 100`} />
        <p className="pv-pa-mx-big">
          {orders.toFixed(1)}% <small>bought</small>
        </p>
        <p className="pv-pa-mx-note">Most stores land between 1% and 4%.</p>
      </div>
    </>
  );
}

function Revenue() {
  const [seen, setSeen] = useState(3);
  const orders = [64, 82, 45, 120, 58];
  return (
    <>
      <div className="pv-pa-mx-orders" aria-hidden="true">
        {orders.map((value, i) => (
          <button
            type="button"
            key={i}
            className={i < seen ? "is-on" : ""}
            onClick={() => setSeen(i < seen ? i : i + 1)}
            tabIndex={-1}
          >
            <span>Order {i + 1}</span>
            <b>{money(value)}</b>
            <em>{i < seen ? "saw ELX" : "no ELX"}</em>
          </button>
        ))}
      </div>
      <div className="pv-pa-mx-copy">
        <p>{GLOSSARY.revenue}</p>
        <Slider label="Orders where the shopper saw ELX" value={seen} min={0} max={5} onChange={setSeen} format={(v) => `${v} of 5`} />
        <p className="pv-pa-mx-big">
          {money(orders.slice(0, seen).reduce((a, b) => a + b, 0))} <small>counted</small>
        </p>
        <p className="pv-pa-mx-note">These shoppers might have bought anyway: the section was part of the order, not proof it caused it.</p>
      </div>
    </>
  );
}

function PerVisitor() {
  const [buyers, setBuyers] = useState(3);
  const [order, setOrder] = useState(60);
  const rpv = (buyers * order) / 100;
  return (
    <>
      <div className="pv-pa-mx-eq" aria-hidden="true">
        <span>
          <b>{money(buyers * order)}</b>
          <small>revenue</small>
        </span>
        <i>÷</i>
        <span>
          <b>100</b>
          <small>shoppers</small>
        </span>
        <i>=</i>
        <span className="is-result">
          <b>{money(rpv)}</b>
          <small>per visitor</small>
        </span>
      </div>
      <div className="pv-pa-mx-copy">
        <p>{GLOSSARY.rpv}</p>
        <Slider label="Buyers out of 100" value={buyers} min={0} max={10} onChange={setBuyers} format={(v) => `${v}`} />
        <Slider label="Average order" value={order} min={20} max={200} step={5} onChange={setOrder} format={money} />
      </div>
    </>
  );
}

function VsNoElx() {
  const [seen, setSeen] = useState(4);
  const [unseen, setUnseen] = useState(2);
  const times = unseen ? seen / unseen : null;
  const tone = times === null ? "neutral" : times >= 1.05 ? "success" : times < 0.95 ? "critical" : "neutral";
  return (
    <>
      <div className="pv-pa-mx-vs" aria-hidden="true">
        <div>
          <span>Saw ELX</span>
          <Dots lit={seen} total={50} />
        </div>
        <div>
          <span>No ELX</span>
          <Dots lit={unseen} total={50} tone="grey" />
        </div>
      </div>
      <div className="pv-pa-mx-copy">
        <p>{GLOSSARY.vsNot}</p>
        <Slider label="Orders, saw ELX" value={seen} min={0} max={15} onChange={setSeen} format={(v) => `${v} of 50`} />
        <Slider label="Orders, no ELX" value={unseen} min={0} max={15} onChange={setUnseen} format={(v) => `${v} of 50`} />
        <s-stack direction="inline">
          <s-badge tone={tone}>{times === null ? "Needs some orders on both sides" : `${times.toFixed(1)}× as often`}</s-badge>
        </s-stack>
      </div>
    </>
  );
}

function Privacy() {
  const items: [string, string, boolean][] = [
    ["Daily counts per section", "views, clicks, orders, revenue", true],
    ["Which section an order saw", "by section ID, no shopper link", true],
    ["Names, emails, addresses", "never stored", false],
    ["Payment details", "never seen by the app", false],
  ];
  return (
    <>
      <div className="pv-pa-mx-privacy" aria-hidden="true">
        <s-icon type="shield-check-mark" />
      </div>
      <div className="pv-pa-mx-copy">
        <p>We store daily counts only. No names, emails or addresses.</p>
        <ul className="pv-pa-mx-list">
          {items.map(([title, sub, kept]) => (
            <li key={title} className={kept ? "is-kept" : "is-never"}>
              <s-icon type={kept ? "check" : "x"} tone={kept ? "success" : "critical"} size="small" />
              <span>
                <b>{title}</b>
                <small>{sub}</small>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}

const PANELS: Record<Key, () => ReactNode> = {
  viewers: SawIt,
  used: UsedIt,
  conversion: Bought,
  revenue: Revenue,
  rpv: PerVisitor,
  times: VsNoElx,
  privacy: Privacy,
};

/** "What these numbers mean": one tab per metric, each with a small example to play with. */
export function MetricExplainer() {
  const [tab, setTab] = useState<Key>("viewers");
  const current = TABS.find((t) => t.key === tab)!;
  const Panel = PANELS[tab];

  const sortBy = () => {
    window.dispatchEvent(new CustomEvent(SORT_EVENT, { detail: tab }));
    scrollToEl(document.getElementById("pv-an-table-title"));
  };

  return (
    <s-section heading="What these numbers mean">
      <s-stack gap="base">
        <s-paragraph color="subdued">Pick a number and move the sliders to see how it works.</s-paragraph>
        <div className="pv-pa-mx__tabs" role="group" aria-label="Metrics">
          {TABS.map((t) => (
            <s-press-button
              key={t.key}
              icon={t.icon}
              pressed={tab === t.key}
              onClick={() => setTab(t.key)}
            >
              {t.label}
            </s-press-button>
          ))}
        </div>
        <s-box background="subdued" borderRadius="base" padding="base">
          <div className="pv-pa-mx__panel" key={tab}>
            <Panel />
          </div>
        </s-box>
        {current.sortable && (
          <s-stack direction="inline">
            <s-button variant="tertiary" icon="sort-descending" onClick={sortBy}>
              Sort my sections by “{current.label}”
            </s-button>
          </s-stack>
        )}
      </s-stack>
    </s-section>
  );
}
