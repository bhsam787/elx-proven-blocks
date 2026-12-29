import { useState, type ReactNode } from "react";
import { Icon } from "./Icon";
import { GLOSSARY } from "./analytics-ui-classic";
import { scrollToEl } from "../utils/scroll";

/** Asks the section table to sort by a metric (the table listens for it). */
export const SORT_EVENT = "pv-an-sort";

type Key = "viewers" | "used" | "conversion" | "revenue" | "rpv" | "times" | "privacy";

const TABS: { key: Key; label: string; icon: "view" | "wand" | "cart" | "chart-line" | "person" | "layer" | "lock"; sortable: boolean }[] = [
  { key: "viewers", label: "Saw it", icon: "view", sortable: true },
  { key: "used", label: "Used it", icon: "wand", sortable: true },
  { key: "conversion", label: "Bought", icon: "cart", sortable: true },
  { key: "revenue", label: "Revenue", icon: "chart-line", sortable: true },
  { key: "rpv", label: "Per visitor", icon: "person", sortable: true },
  { key: "times", label: "vs no ELX", icon: "layer", sortable: true },
  { key: "privacy", label: "Privacy", icon: "lock", sortable: false },
];

/** 100 shoppers as dots; the first `lit` are highlighted. */
function Dots({ lit, total = 100, tone = "orange" }: { lit: number; total?: number; tone?: "orange" | "slate" }) {
  return (
    <div className={`pv-mx-dots is-${tone}`} aria-hidden="true">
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
    <label className="pv-mx-slider">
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
      <div className="pv-mx-screen" aria-hidden="true">
        <div className="pv-mx-screen__bar">
          <i />
          <i />
          <i />
        </div>
        <div className="pv-mx-screen__view">
          <div className="pv-mx-screen__block" />
          <div className="pv-mx-screen__block is-short" />
          <div className={`pv-mx-screen__section${counts ? " is-counted" : ""}`} style={{ top: `${100 - visible}%` }}>
            ELX section
          </div>
        </div>
      </div>
      <div className="pv-mx-copy">
        <p>{GLOSSARY.saw} It counts when at least half the section is on screen for a second.</p>
        <Slider label="On screen" value={visible} min={0} max={100} step={5} onChange={setVisible} format={(v) => `${v}%`} />
        <p className={`pv-mx-verdict ${counts ? "is-up" : ""}`}>
          <Icon name={counts ? "check" : "clock"} size={14} />
          {counts ? "Counts as a view after 1 second" : "Not a view yet: less than half is on screen"}
        </p>
      </div>
    </>
  );
}

function UsedIt() {
  const [clicks, setClicks] = useState(12);
  return (
    <>
      <Dots lit={clicks} />
      <div className="pv-mx-copy">
        <p>{GLOSSARY.used} Some sections, like badges, have nothing to click; they show a dash.</p>
        <Slider label="Shoppers who clicked" value={clicks} min={0} max={100} onChange={setClicks} format={(v) => `${v} of 100`} />
        <p className="pv-mx-big">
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
      <div className="pv-mx-copy">
        <p>{GLOSSARY.conversion}</p>
        <Slider label="Shoppers who ordered" value={orders} min={0} max={20} onChange={setOrders} format={(v) => `${v} of 100`} />
        <p className="pv-mx-big">
          {orders.toFixed(1)}% <small>bought</small>
        </p>
        <p className="pv-mx-note">Most stores land between 1% and 4%.</p>
      </div>
    </>
  );
}

function Revenue() {
  const [seen, setSeen] = useState(3);
  const orders = [64, 82, 45, 120, 58];
  return (
    <>
      <div className="pv-mx-orders" aria-hidden="true" data-repress>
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
      <div className="pv-mx-copy">
        <p>{GLOSSARY.revenue}</p>
        <Slider label="Orders where the shopper saw ELX" value={seen} min={0} max={5} onChange={setSeen} format={(v) => `${v} of 5`} />
        <p className="pv-mx-big">
          {money(orders.slice(0, seen).reduce((a, b) => a + b, 0))} <small>counted</small>
        </p>
        <p className="pv-mx-note">These shoppers might have bought anyway: the section was part of the order, not proof it caused it.</p>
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
      <div className="pv-mx-eq" aria-hidden="true">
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
      <div className="pv-mx-copy">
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
  const tone = times === null ? "" : times >= 1.05 ? "is-up" : times < 0.95 ? "is-down" : "";
  return (
    <>
      <div className="pv-mx-vs" aria-hidden="true">
        <div>
          <span>Saw ELX</span>
          <Dots lit={seen} total={50} />
        </div>
        <div>
          <span>No ELX</span>
          <Dots lit={unseen} total={50} tone="slate" />
        </div>
      </div>
      <div className="pv-mx-copy">
        <p>{GLOSSARY.vsNot}</p>
        <Slider label="Orders, saw ELX" value={seen} min={0} max={15} onChange={setSeen} format={(v) => `${v} of 50`} />
        <Slider label="Orders, no ELX" value={unseen} min={0} max={15} onChange={setUnseen} format={(v) => `${v} of 50`} />
        <p className={`pv-mx-verdict ${tone}`}>
          {times === null ? "Needs some orders on both sides" : `${times.toFixed(1)}× as often`}
        </p>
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
      <div className="pv-mx-privacy" aria-hidden="true">
        <Icon name="shield" size={44} />
      </div>
      <div className="pv-mx-copy">
        <p>We store daily counts only. No names, emails or addresses.</p>
        <ul className="pv-mx-list">
          {items.map(([title, sub, kept]) => (
            <li key={title} className={kept ? "is-kept" : "is-never"}>
              <Icon name={kept ? "check" : "x"} size={14} />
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
    <section className="pv-mx" aria-labelledby="pv-mx-title">
      <div className="pv-mx__head">
        <div>
          <span className="pv-an-eyebrow">
            <Icon name="search" size={13} /> Explained
          </span>
          <h3 id="pv-mx-title" className="pv-an-h3">
            What these numbers mean
          </h3>
          <p className="pv-an-sub">Pick a number and move the sliders to see how it works.</p>
        </div>
      </div>
      <div className="pv-mx__tabs" role="group" aria-label="Metrics">
        {TABS.map((t) => (
          <s-button
            key={t.key}
            variant={tab === t.key ? "primary" : "secondary"}
            icon={t.icon}
            accessibilityLabel={tab === t.key ? `${t.label}, selected` : t.label}
            onClick={() => setTab(t.key)}
          >
            {t.label}
          </s-button>
        ))}
      </div>
      <div className="pv-mx__panel" role="region" aria-label={current.label} key={tab}>
        <Panel />
      </div>
      {current.sortable && (
        <div>
          <s-button icon="sort" onClick={sortBy}>{`Sort my sections by “${current.label}”`}</s-button>
        </div>
      )}
    </section>
  );
}
