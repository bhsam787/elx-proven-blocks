import { useEffect, useState } from "react";
import { Link } from "react-router";
import { ElxBot } from "./ElxBot";
import { Icon } from "./Icon";

/**
 * The App Store listing's review page. The listing isn't live yet: check the
 * handle once it is published.
 */
export const REVIEW_URL = "https://apps.shopify.com/elx-proven-section#modal-show=WriteReviewModal";
const ECHOLOGYX_URL = "https://echologyx.com";
// A snooze, not a forever-hide: × hides it for a week, "Leave a review" for 60 days
// (we can't tell whether the review was actually written).
const REVIEW_KEY = "elx:review-snooze";
const DAY = 864e5;

/** "Support hub": talk to the team, FAQ, custom CRO work. */
export function SupportHub() {
  return (
    <section className="pv-hub" aria-labelledby="pv-hub-title">
      <div className="pv-head">
        <div>
          <span className="pv-head__eyebrow">
            <Icon name="chat" size={13} /> Support hub
          </span>
          <h2 id="pv-hub-title" className="pv-head__title">
            We&apos;re here to help
          </h2>
        </div>
      </div>
      <div className="pv-hub__card">
        <div className="pv-hub__team">
          <div className="pv-hub__copy">
            <b>Get support from the team that ran the tests</b>
            <p>
              Real people at Echologyx, not a ticket queue. Write to us and we reply within one business day, usually
              much faster.
            </p>
            <div className="pv-hub__actions">
              <Link to="/app/help#contact" className="pv-hub__btn">
                <Icon name="chat" size={15} /> Write to us
              </Link>
              <a href={ECHOLOGYX_URL} target="_blank" rel="noreferrer" className="pv-hub__btn">
                <Icon name="globe" size={15} /> Meet Echologyx
              </a>
            </div>
          </div>
          <div className="pv-hub__bot" aria-hidden="true">
            <ElxBot pose="wave" size={92} />
          </div>
        </div>
        <div className="pv-hub__links">
          <Link to="/app/help#faq" className="pv-hub__link">
            <span className="pv-hub__icon is-blue">
              <Icon name="search" size={22} />
            </span>
            <span>
              <b>Got questions?</b>
              <small>Quick answers to the most common setup and theme questions.</small>
            </span>
            <Icon name="arrow" size={16} />
          </Link>
          <a href={ECHOLOGYX_URL} target="_blank" rel="noreferrer" className="pv-hub__link">
            <span className="pv-hub__icon is-orange">
              <Icon name="flask" size={22} />
            </span>
            <span>
              <b>Want tests run on your own store?</b>
              <small>Echologyx plans and runs A/B tests for growing brands. Let&apos;s talk.</small>
            </span>
            <Icon name="external" size={16} />
          </a>
        </div>
      </div>
    </section>
  );
}

/** Stars in a speech bubble (drawn, no image file). */
function StarsBubble() {
  return (
    <svg className="pv-review__art" viewBox="0 0 150 86" width="150" height="86" aria-hidden="true">
      <defs>
        <linearGradient id="pv-review-bubble" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#f1f5f9" />
        </linearGradient>
      </defs>
      <path
        d="M14 6h122a10 10 0 0 1 10 10v38a10 10 0 0 1-10 10H96l-14 16-6-16H14A10 10 0 0 1 4 54V16A10 10 0 0 1 14 6z"
        fill="url(#pv-review-bubble)"
        stroke="#e2e8f0"
      />
      {[0, 1, 2, 3, 4].map((i) => (
        <path
          key={i}
          className="pv-review__star"
          style={{ animationDelay: `${i * 90}ms` }}
          transform={`translate(${21 + i * 23} 22)`}
          d="M10 0l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L10 14.8l-5.9 3.3 1.3-6.6L.5 6.9l6.6-.8z"
          fill="#fbbf24"
          stroke="#f59e0b"
          strokeWidth=".8"
        />
      ))}
    </svg>
  );
}

/** "Enjoying our app?": asks for a review; × snoozes it for a week on this browser. */
export function ReviewCard() {
  const [hidden, setHidden] = useState(true);
  useEffect(() => {
    try {
      setHidden(Number(localStorage.getItem(REVIEW_KEY) || 0) > Date.now());
    } catch {
      setHidden(false);
    }
  }, []);
  if (hidden) return null;
  const snooze = (days: number) => {
    setHidden(true);
    try {
      localStorage.setItem(REVIEW_KEY, String(Date.now() + days * DAY));
    } catch {
      // Private mode: it only hides for now.
    }
  };
  return (
    <section className="pv-review" aria-labelledby="pv-review-title">
      <div className="pv-review__copy">
        <b id="pv-review-title">Enjoying ELX - Proven Section?</b>
        <p>We&apos;d love to hear what you think. A quick review helps us improve and helps other stores find proven sections.</p>
        <a href={REVIEW_URL} target="_blank" rel="noreferrer" className="pv-review__btn" onClick={() => snooze(60)}>
          <Icon name="star" size={15} /> Leave a review
        </a>
      </div>
      <StarsBubble />
      <button type="button" className="pv-review__close" aria-label="Hide for a week" title="Hide for a week" onClick={() => snooze(7)}>
        <Icon name="x" size={16} />
      </button>
    </section>
  );
}
