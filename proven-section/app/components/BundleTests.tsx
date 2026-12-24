/** Bundle A/B tests as a list, on the A/B tests and Analytics pages. */
import { Link, useNavigate } from "react-router";
import { formatMoney } from "../bundles/lib";
import { summarize, type BundleTestInfo } from "../bundles/testResults";
import { dayLabel, num, percent } from "./analytics-ui-classic";
import { Icon } from "./Icon";
import { bundlePlan } from "../utils/nextSteps";

export function BundleTests({ data }: { data: { tests: BundleTestInfo[]; moneyFormat: string; currency: string } }) {
  if (!data.tests.length) return null;
  return (
    <section className="pv-an-proven" aria-labelledby="pv-abb-list">
      <div className="pv-an-card-head">
        <div>
          <h3 id="pv-abb-list" className="pv-an-h3">
            Your bundles
          </h3>
          <p className="pv-an-sub">Two versions of one offer, shown to different shoppers. The one that earns more per visitor wins.</p>
        </div>
      </div>
      <ul className="pv-an-tests">
        {data.tests.map((test) => (
          <BundleTestRow key={test.id} test={test} money={(minor) => formatMoney(Math.round(minor), data.moneyFormat, data.currency)} />
        ))}
      </ul>
    </section>
  );
}

function BundleTestRow({ test, money }: { test: BundleTestInfo; money: (minor: number) => string }) {
  const navigate = useNavigate();
  const result = summarize(test);
  const to = `/app/ab-tests/bundle/${test.id}`;
  const tone = test.status === "paused" ? "off" : result.tone;
  return (
    // Mouse shortcut only: keyboard and screen-reader users open the details with the name link.
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions
    <li
      className={`pv-an-test is-${tone} is-link`}
      onClick={(event) => {
        if ((event.target as HTMLElement).closest("a, button, s-button") || window.getSelection()?.toString()) return;
        navigate(to);
      }}
    >
      <span className="pv-an-test__icon">
        <Icon name="gift" size={18} />
      </span>
      <div className="pv-an-test__main">
        <div className="pv-an-test__head">
          <Link to={to} className="pv-ab-name">
            {test.name}
          </Link>
          <code>{test.code}</code>
          <span className={`pv-an-verdict is-${tone}`}>{test.status === "paused" ? "Bundle paused" : result.label}</span>
          {test.status === "ended" && <span className="pv-an-verdict is-off">Ended</span>}
          <Link to={to} className="pv-ab-more" tabIndex={-1}>
            View details →
          </Link>
        </div>
        <p>{result.text}</p>
        <p className="pv-ab-next">
          <b>Next:</b> {bundlePlan(test, result).headline}
        </p>
        <ul className="pv-abb-arms">
          {result.arms.map((arm) => (
            <li key={arm.id}>
              <b>{arm.name}</b>
              <span>
                {num(arm.totals.views)} {arm.totals.views === 1 ? "visitor" : "visitors"}
                {arm.id !== "holdout" && arm.totals.views > 0 && ` · ${percent(arm.rate, 1)} ordered · ${money(arm.perVisitor)} per visitor`}
              </span>
            </li>
          ))}
        </ul>
        <p className="pv-ab-meta">Since {dayLabel(test.startedAt.slice(0, 10))}</p>
      </div>
      <s-button href={`/app/bundles/${test.id}?tab=test`}>{test.status === "ended" ? "Open bundle" : "Manage test"}</s-button>
    </li>
  );
}
