import type { ReactNode } from "react";
import { Link } from "react-router";
import { pct } from "../sections/proof";
import { ElxBot } from "./ElxBot";
import { CountUp } from "./HeroMotion";
import { Icon } from "./Icon";

export interface PodiumItem {
  id: string;
  name: string;
  tagline: string;
  wins: number;
  median: number | null;
}

const BENEFITS = [
  { icon: "truck", title: "Free shipping" },
  { icon: "return", title: "30-day returns" },
  { icon: "shield", title: "2-year warranty" },
  { icon: "leaf", title: "Made to care" },
] as const;

const CATEGORIES = [
  { file: "col-hoodies.jpg", name: "Hoodies" },
  { file: "col-tshirts.jpg", name: "T-shirts" },
];

/** The store page around the section, as grey shapes. */
const PAGE_TOP = (
  <div className="pv-podium__bar">
    <i />
    <i />
    <i />
  </div>
);
const PRODUCTS = (
  <div className="pv-podium__products">
    {[1, 2, 3].map((n) => (
      <span key={n}>
        <i />
        <i />
      </span>
    ))}
  </div>
);

/** A small drawing of the sections that stand on the podium today; any other section shows its tagline. */
const LOOKS: Record<string, ReactNode> = {
  "benefit-checklist": (
    <div className="pv-podium__benefits">
      {BENEFITS.map((item) => (
        <span key={item.title}>
          <i>
            <Icon name={item.icon} size={14} />
          </i>
          <b>{item.title}</b>
        </span>
      ))}
    </div>
  ),
  "savings-price": (
    <div className="pv-podium__saving">
      <span>
        <b>$59.00</b> <s>$79.00</s>
      </span>
      <em>
        <Icon name="tag" size={13} /> You save $20
      </em>
    </div>
  ),
  // The same store page without the section, then with it: the products move down for it.
  // The line moves by itself (the whole step is a link).
  "category-cards": (
    <div className="pv-podium__compare">
      <div className="pv-podium__page">
        {PAGE_TOP}
        {PRODUCTS}
        {PRODUCTS}
        <em>Before</em>
      </div>
      <div className="pv-podium__page is-after">
        {PAGE_TOP}
        <div className="pv-podium__added">
          {CATEGORIES.map((item) => (
            <span key={item.file}>
              <img src={`/preview-img/t/${item.file}`} alt="" />
              <b>{item.name}</b>
            </span>
          ))}
        </div>
        {PRODUCTS}
        <em>After</em>
      </div>
      <i className="pv-podium__line">
        <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 4 2 7l3 3M9 4l3 3-3 3" />
        </svg>
      </i>
    </div>
  ),
};

/** Home banner: the three sections with the most winning tests on a podium, ELX on top with the trophy. */
export function HomePodium({ items }: { items: PodiumItem[] }) {
  return (
    <ol className="pv-podium" aria-label="Sections with the most winning A/B tests">
      {items.map((item, index) => (
        <li key={item.id} className={`pv-podium__place pv-podium__place--${index + 1}`}>
          {index === 0 && (
            <span className="pv-podium__bot">
              <ElxBot pose="celebrate" size={124} />
            </span>
          )}
          <Link to={`/app/library/${item.id}`}>
            <span className="pv-podium__look" aria-hidden="true">
              {LOOKS[item.id] ?? <span className="pv-podium__tagline">{item.tagline}</span>}
            </span>
            <span className="pv-podium__step">
              <span className="pv-podium__name">
                <i>{index + 1}</i>
                <b>{item.name}</b>
              </span>
              <span className="pv-podium__result">
                {item.median !== null && (
                  <strong>
                    <CountUp value={item.median} format={(n) => pct(n)} />
                  </strong>
                )}
                <small>Won {item.wins} A/B tests</small>
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ol>
  );
}
