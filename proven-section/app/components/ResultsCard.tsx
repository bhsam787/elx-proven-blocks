import { Link } from "react-router";
import { Icon } from "./Icon";
import { CountUp } from "./HeroMotion";

/** The last 30 days, in a few numbers (home page). Null: nothing to show yet. */
export interface HomeResults {
  revenue: number;
  orders: number;
  views: number;
  currency: string;
}

function money(value: number, currency: string) {
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: 0 }).format(value);
  } catch {
    return `${Math.round(value).toLocaleString("en-US")} ${currency}`;
  }
}
const num = (value: number) => Math.round(value).toLocaleString("en-US");

/** Home: "Your results", last 30 days, with a link to the analytics page. */
export function ResultsCard({ results }: { results: HomeResults | null }) {
  return (
    <section className="pv-an-home" aria-labelledby="pv-an-home-title">
      <div>
        <span className="pv-an-eyebrow">
          <Icon name="trend" size={13} /> Your results · last 30 days
        </span>
        <h2 id="pv-an-home-title" className="pv-an-h3">
          {results ? "How your ELX sections are doing" : "Your results will show here"}
        </h2>
        {results ? (
          <dl className="pv-an-home__stats">
            <div>
              <dt>revenue from orders with ELX sections</dt>
              <dd className="is-orange">
                <CountUp value={results.revenue} format={(n) => money(n, results.currency)} />
              </dd>
            </div>
            <div>
              <dt>orders</dt>
              <dd>
                <CountUp value={results.orders} format={num} />
              </dd>
            </div>
            <div>
              <dt>section views</dt>
              <dd>
                <CountUp value={results.views} format={num} />
              </dd>
            </div>
          </dl>
        ) : (
          <p className="pv-an-home__note">
            As soon as shoppers see your sections, you&apos;ll see their views, orders and revenue here.
          </p>
        )}
      </div>
      <Link to="/app/analytics" className="pv-pill pv-pill--secondary">
        {results ? "Open analytics" : "See an example"} <Icon name="arrow" size={15} />
      </Link>
    </section>
  );
}
