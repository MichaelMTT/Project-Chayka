import { useId } from "react";
import { money, shortDate } from "../franchise/core.mts";
import { isYou } from "../franchise/coach.mts";
import { badgeOffer, badgeReview, staffBadge } from "../franchise/staffBadges.mts";
import type { Terms } from "../franchise/staffMarket.mts";
import type { League, Staff } from "../franchise/types.mts";
import "./staffAdvice.css";
type Review = NonNullable<ReturnType<typeof badgeReview>>;
function Advice({ l, r }: { l: League; r: Review }) {
  const name = (id: string) => l.players[id].name;
  if (r.key === "shift")
    return (
      <>
        <span>
          {shortDate(r.date)} · {name(r.player)} averaged {r.observed.toFixed(1)} minutes over{" "}
          {r.played} appearances. Target {r.goal}.
        </span>
        <span>
          {r.unit} · Raising the share from {r.fromShare}% to {r.toShare}% projects{" "}
          {r.after.toFixed(1)} minutes instead of {r.before.toFixed(1)}.
        </span>
        <span>
          {r.affected} skaters would lose ice time. Largest cut · {name(r.largestCost.player)},{" "}
          {r.largestCost.minutes.toFixed(1)} minutes per game.
        </span>
      </>
    );
  return (
    <>
      <span>{shortDate(r.date)} · Second game of a back-to-back. Starts in the past 14 days</span>
      <span>
        Last starter · {name(r.prior.player)}, {r.prior.starts} starts, strain {r.prior.strain}/8
      </span>
      <span>
        Next starter · {name(r.rested.player)}, {r.rested.starts} starts, strain {r.rested.strain}/8
      </span>
      <span>
        {r.reason} {r.promised && "Check the active starts promise."}
      </span>
    </>
  );
}

export function StaffAdvice({ l, s, terms }: { l: League; s: Staff; terms?: Terms }) {
  const popover = useId();
  if (isYou(s)) return null;
  const employed = s.clubId === l.user && !terms;
  const offer = employed ? null : badgeOffer(l, s, terms);
  const badge = employed ? staffBadge(l, s) : offer?.badge;
  if (!badge) return null;
  const review = employed ? badgeReview(l, s.id) : null;
  const label = (
    <b>
      <svg
        aria-hidden="true"
        width="22"
        height="18"
        viewBox="0 0 26 20"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      >
        {badge.key === "shift" ? (
          <>
            <rect x="1" y="1" width="24" height="18" rx="7" />
            <path d="M5 6h8M9 10h8M13 14h8" />
          </>
        ) : (
          <>
            <rect x="1" y="4" width="9" height="12" rx="2" />
            <rect x="16" y="4" width="9" height="12" rx="2" />
            <path d="M2 8h7m8 0h7M4 2v3m15-3v3" />
          </>
        )}
      </svg>
      {badge.name}
    </b>
  );
  const detail = (
    <span className="staff-advice-copy">
      <span>{badge.benefit}</span>
      {offer ? (
        <>
          <span>
            {money(offer.salary)} per season · {offer.years} {offer.years === 1 ? "year" : "years"}{" "}
            · {money(Math.abs(offer.remaining))} {offer.remaining < 0 ? "over budget" : "remaining"}
          </span>
          {!terms && offer.blocked && <span>{offer.blocked}</span>}
        </>
      ) : review ? (
        <Advice l={l} r={review} />
      ) : (
        <span>No review due.</span>
      )}
    </span>
  );
  if (!employed && !terms)
    return (
      <div className="staff-advice">
        <button
          type="button"
          className="staff-service"
          popoverTarget={popover}
          aria-label={badge.name + " for " + s.name}
        >
          {label}
        </button>
        <div id={popover} popover="auto" className="staff-service-info">
          <h3>
            {s.name} · {badge.name}
          </h3>
          {detail}
          <button type="button" popoverTarget={popover} popoverTargetAction="hide">
            Close
          </button>
        </div>
      </div>
    );
  return (
    <div className="staff-advice" aria-live={terms ? "polite" : undefined}>
      {label}
      {detail}
    </div>
  );
}
