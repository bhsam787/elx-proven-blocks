/** Numbers per device on the Analytics and A/B test pages: the filter, the "By device" card and a test's groups per device. */
import { Link } from "react-router";
import { DEVICES, type DeviceFilter, type DeviceGroup, type DeviceGroups, type DeviceReport } from "../utils/device";
import { PLAN_NAME, planWith } from "../plans";
import { PlanLock, usePlan } from "./Plan";
import { MIN_VISITORS, RANGES, dayLabel, money, num, percent } from "./analytics-ui-classic";
import { Icon } from "./Icon";

type Href = (next: Record<string, string | null>) => string;

/** The period links; periods the plan doesn't have lead to the Plan page. */
export function RangePicker({ range, href }: { range: string; href: Href }) {
  const { limits } = usePlan();
  return (
    <nav className="pv-an-range" aria-label="Period">
      {RANGES.map((item) => {
        const open = item.days <= limits.analyticsDays;
        const plan = PLAN_NAME[planWith((one) => item.days <= one.analyticsDays)];
        return (
          <Link
            key={item.id}
            to={open ? href({ range: item.id === "30d" ? null : item.id }) : "/app/pricing"}
            className={item.id === range ? "is-on" : undefined}
            aria-current={item.id === range ? "true" : undefined}
            aria-label={open ? undefined : `${item.label}: on the ${plan} plan, see the Plan page`}
            preventScrollReset={open}
          >
            {item.label}
            {!open && <small className="pv-an-range__plan">{plan}</small>}
          </Link>
        );
      })}
    </nav>
  );
}

export function DevicePicker({ device, href }: { device: DeviceFilter; href: Href }) {
  const { limits } = usePlan();
  if (!limits.deviceReport) return null;
  return (
    <nav className="pv-an-range pv-dev-pick" aria-label="Device">
      {[{ id: "all" as const, label: "All devices", icon: "" }, ...DEVICES].map((item) => (
        <Link
          key={item.id}
          to={href({ device: item.id === "all" ? null : item.id })}
          className={item.id === device ? "is-on" : undefined}
          aria-current={item.id === device ? "true" : undefined}
          preventScrollReset
        >
          {item.icon && <Icon name={item.icon} size={14} />}
          {item.label}
        </Link>
      ))}
    </nav>
  );
}

const rate = (part: number, whole: number) => (whole > 0 ? Math.min(1, part / whole) : null);
const Dash = () => <span className="pv-ap__dash">–</span>;
/** Why a period can show fewer shoppers here than under "All devices". */
const since = (report: DeviceReport, from?: string) =>
  report.since && from && report.since > from
    ? `Devices are counted since ${dayLabel(report.since)}. Shoppers from before that are only in “All devices”.`
    : "";

/** The report as plans without it see it: the table's shape with grey blocks, never made-up numbers. */
function LockedDevices({ title, heading, text, columns, test }: { title: string; heading: (plan: string) => string; text: string; columns: string[]; test?: boolean }) {
  return (
    <PlanLock allows={(one) => one.deviceReport} heading={heading} text={text}>
      <s-section>
        <div className="pv-an-card-head">
          <div>
            <span className="pv-an-eyebrow">
              <Icon name="phone" size={13} /> By device
            </span>
            <h3 className="pv-an-h3">{title}</h3>
          </div>
        </div>
        <div className={`pv-dev${test ? " pv-dev--test" : ""}`} style={{ "--n": columns.length } as React.CSSProperties}>
          <div className="pv-dev__row pv-dev__row--head">
            <span>Device</span>
            {columns.map((label) => (
              <span key={label}>{label}</span>
            ))}
          </div>
          {DEVICES.map(({ id, label, icon }) => (
            <div key={id} className="pv-dev__row">
              <span className="pv-dev__name">
                <Icon name={icon} size={17} />
                <b>{label}</b>
              </span>
              {columns.map((column) => (
                <span key={column} data-label={column}>
                  <i className="pv-dev__blank" />
                </span>
              ))}
            </div>
          ))}
        </div>
      </s-section>
    </PlanLock>
  );
}

/** The picked device can be clicked again to show all devices (`data-repress`, see lockSelected). `used`: what the second column counts. `from`: first day of the period. */
export function DeviceCard({
  report,
  device,
  href,
  currency,
  used,
  from,
  shoppers = 0,
}: {
  report: DeviceReport;
  device: DeviceFilter;
  href: Href;
  currency: string;
  used: string;
  from?: string;
  /** Shoppers the page's totals counted in the period: when devices counted none, those came before device tracking. */
  shoppers?: number;
}) {
  const { limits } = usePlan();
  if (!limits.deviceReport)
    return (
      <LockedDevices
        title="Phones, tablets and desktop side by side"
        heading={(name) => `The device report is on ${name}`}
        text="See how shoppers on each device view, use and buy, and filter this whole page by device."
        columns={["Saw it", used, "Bought", "Revenue", "Per visitor"]}
      />
    );
  const total = report.rows.reduce((sum, row) => sum + row.saw, 0);
  const counted = report.rows.some((row) => row.saw + row.used + row.orders > 0);
  const note = since(report, from);
  const phone = report.rows.find((row) => row.device === "mobile");
  const computer = report.rows.find((row) => row.device === "desktop");
  const comparable = phone && computer && Math.min(phone.saw, computer.saw) >= MIN_VISITORS && phone.orders + computer.orders > 0;
  return (
    <s-section>
      <div className="pv-an-card-head">
        <div>
          <span className="pv-an-eyebrow">
            <Icon name="phone" size={13} /> By device
          </span>
          <h3 className="pv-an-h3">
            {comparable
              ? `Phone shoppers bought ${percent(rate(phone.orders, phone.saw) ?? 0, 1)} of the time, desktop shoppers ${percent(rate(computer.orders, computer.saw) ?? 0, 1)}`
              : "Phones, tablets and desktop side by side"}
          </h3>
          {counted && <p className="pv-an-sub">Click a device to see this whole page for it.</p>}
        </div>
      </div>
      {counted ? (
        <div className="pv-dev" role="table" aria-label="Results by device" data-repress>
          <div className="pv-dev__row pv-dev__row--head" role="row">
            {["Device", "Saw it", used, "Bought", "Revenue", "Per visitor"].map((label) => (
              <span key={label} role="columnheader">
                {label}
              </span>
            ))}
          </div>
          {DEVICES.map(({ id, label, icon }) => {
            const row = report.rows.find((one) => one.device === id)!;
            const usedRate = rate(row.used, row.saw);
            const bought = rate(row.orders, row.saw);
            const part = total ? row.saw / total : 0;
            return (
              <Link
                key={id}
                to={href({ device: device === id ? null : id })}
                className={`pv-dev__row${device === id ? " is-on" : ""}`}
                role="row"
                aria-label={device === id ? `${label}: show all devices again` : `Show ${label.toLowerCase()} only`}
                preventScrollReset
              >
                <span role="cell" className="pv-dev__name">
                  <Icon name={icon} size={17} />
                  <span>
                    <b>{label}</b>
                    <span className="pv-dev__bar" aria-hidden="true">
                      <i style={{ width: `${part * 100}%` }} />
                    </span>
                  </span>
                </span>
                <span role="cell" data-label="Saw it">
                  {num(row.saw)}
                  <small>{percent(part)} of all</small>
                </span>
                <span role="cell" data-label={used}>
                  {usedRate === null ? <Dash /> : percent(usedRate, 1)}
                  <small>{num(row.used)}</small>
                </span>
                <span role="cell" data-label="Bought">
                  {bought === null ? <Dash /> : percent(bought, 1)}
                  <small>
                    {num(row.orders)} {row.orders === 1 ? "order" : "orders"}
                  </small>
                </span>
                <span role="cell" data-label="Revenue">
                  {money(row.revenue, currency)}
                </span>
                <span role="cell" data-label="Per visitor">
                  {row.saw ? money(row.revenue / row.saw, currency, true) : <Dash />}
                </span>
              </Link>
            );
          })}
        </div>
      ) : (
        <p className="pv-an-none pv-an-none--soft">{shoppers > 0
            ? `The ${num(shoppers)} shoppers above were counted before device tracking began, so they can't be split by device. New shoppers show here.`
            : report.since
              ? "No shopper saw this in the period, on any device."
              : "No device numbers yet. They start with the next shopper who sees this."}</p>
      )}
      {counted && note && <p className="pv-dev__note">{note}</p>}
    </s-section>
  );
}

const NOBODY: DeviceGroup = { visitors: 0, orders: 0, revenue: 0 };

/** A test's groups per device. No winner per device: a small slice of a test often looks better or worse by chance. */
export function TestDevices({
  groups,
  arms,
  currency,
}: {
  groups: DeviceGroups;
  arms: { id: string; name: string }[];
  /** Set for bundle tests: also shows revenue per visitor. */
  currency?: string;
}) {
  const { limits } = usePlan();
  if (!limits.deviceReport)
    return (
      <LockedDevices
        title="How each group did on phones, tablets and desktop"
        heading={(name) => `Test results by device are on ${name}`}
        text="See how each group of this test did on phones, tablets and desktop."
        columns={arms.map((arm) => arm.name)}
        test
      />
    );
  const shown = DEVICES.filter(({ id }) => groups[id]);
  return (
    <s-section>
      <div className="pv-an-card-head">
        <div>
          <span className="pv-an-eyebrow">
            <Icon name="phone" size={13} /> By device
          </span>
          <h3>How each group did on phones, tablets and desktop</h3>
        </div>
      </div>
      {shown.length ? (
        <>
          <div className="pv-dev pv-dev--test" role="table" aria-label="Test groups by device" style={{ "--n": arms.length } as React.CSSProperties}>
            <div className="pv-dev__row pv-dev__row--head" role="row">
              <span role="columnheader">Device</span>
              {arms.map((arm) => (
                <span key={arm.id} role="columnheader">
                  {arm.name}
                </span>
              ))}
            </div>
            {shown.map(({ id, label, icon }) => (
              <div key={id} className="pv-dev__row" role="row">
                <span role="cell" className="pv-dev__name">
                  <Icon name={icon} size={17} />
                  <b>{label}</b>
                </span>
                {arms.map((arm) => {
                  const own = groups[id]?.[arm.id] ?? NOBODY;
                  const enough = own.visitors >= MIN_VISITORS;
                  return (
                    <span key={arm.id} role="cell" data-label={arm.name}>
                      {enough ? `${percent(rate(own.orders, own.visitors) ?? 0, 1)} bought` : <Dash />}
                      <small>
                        {num(own.visitors)} {own.visitors === 1 ? "visitor" : "visitors"} · {num(own.orders)} {own.orders === 1 ? "order" : "orders"}
                        {currency && enough ? ` · ${money(own.revenue / own.visitors, currency, true)} each` : ""}
                      </small>
                    </span>
                  );
                })}
              </div>
            ))}
          </div>
          <p className="pv-dev__note">
            A hint, not a verdict: one device is only a part of the test, so its numbers jump around more. A rate shows from {MIN_VISITORS} visitors.
            {" "}To be sure about one device, run a test on that device only.
          </p>
        </>
      ) : (
        <p className="pv-an-none pv-an-none--soft">No device numbers for this test yet. They start with the next shopper.</p>
      )}
    </s-section>
  );
}
