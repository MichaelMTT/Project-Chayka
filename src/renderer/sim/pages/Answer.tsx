import { viewerKnowledge } from "../franchise/viewerKnowledge.mts";
import { reviewTrade } from "../ui/tradeReview";
import { reviewOffer } from "../franchise/offerReview.mts";
import { offersForClub } from "../franchise/agenda.mts";
import type { Question } from "../franchise/agenda.mts";
import { termsText } from "../franchise/conditions.mts";
import { clubName, clubOf, money, overall, shortDate } from "../franchise/core.mts";
import { judge, pickLabel } from "../franchise/market.mts";
import {
  answerAward,
  answerSheet,
  compensation,
  roundsText,
  walkAway,
} from "../franchise/restricted.mts";
import type { Deal, League } from "../franchise/types.mts";
import { Person } from "../ui/bits";
import { Room } from "../ui/Room";
import { Sure } from "../ui/Sure";
import { Crest } from "../ui/parts";
import { act, openPage, setDraft } from "../ui/store";

const terms = (x: { salary: number; years: number }) =>
  `${money(x.salary)} for ${x.years} year${x.years > 1 ? "s" : ""}`;

/** A question with its buttons, wherever it is shown */
export function Answer({ l, q }: { l: League; q: Question }) {
  return (
    <article className="fx-answer">
      {q.kind === "offer" ? <Offer l={l} d={q.deal} until={q.until} /> : <Restricted l={l} q={q} />}
    </article>
  );
}
function Offer({ l, d, until }: { l: League; d: Deal; until: string }) {
  if (!offersForClub(l).includes(d)) return null;
  const answer = reviewOffer(l, d);
  const them = clubOf(l, d.clubs[0]),
    { problems } = judge(l, d);
  return (
    <>
      <h3>
        <Crest club={them} size={24} /> {clubName(them)} offer a trade
      </h3>
      <dl className="fx-facts">
        {["You get", "You give"].map((label, i) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>
              {d.players[i].map((id) => (
                <span key={id}>
                  <Person l={l} id={id} /> {l.players[id]?.position}{" "}
                  {l.players[id] &&
                    (viewerKnowledge(l, l.players[id])?.label ?? overall(l.players[id]))}
                  {d.retain?.[id]
                    ? `, ${Math.round(d.retain[id] * 100)}% of the salary retained`
                    : ""}
                </span>
              ))}
              {d.picks[i].map((id) => {
                const k = l.picks.find((x) => x.id === id);
                return (
                  <span key={id}>
                    {k ? pickLabel(l, k) : "A pick"}
                    {d.terms?.[id] ? `, ${termsText(l, d.terms[id])}` : ""}
                  </span>
                );
              })}
              {!d.players[i].length && !d.picks[i].length && "Nothing"}
            </dd>
          </div>
        ))}
      </dl>
      <Room l={l} d={d} />
      {problems.map((x) => (
        <p key={x} className="fx-alert">
          {x}
        </p>
      ))}
      <div className="fx-actions">
        <button
          className="primary"
          disabled={problems.length > 0}
          onClick={(e) =>
            reviewTrade(l, d, e.currentTarget, () =>
              act((x) => answer(x, "accept"), "Trade completed. See Trade history."),
            )
          }
        >
          Accept
        </button>
        <button onClick={() => act((x) => answer(x, "decline"), "Offer declined.")}>Decline</button>
        <button
          onClick={() => {
            // The trade page shows the user's side first.
            setDraft({
              ...d,
              id: "draft",
              clubs: [d.clubs[1], d.clubs[0]],
              players: [d.players[1], d.players[0]],
              picks: [d.picks[1], d.picks[0]],
            });
            openPage("Trades", "Trade");
          }}
        >
          Change it
        </button>
        <span className="fx-muted">Until {shortDate(until)}</span>
      </div>
    </>
  );
}
function Restricted({ l, q }: { l: League; q: Exclude<Question, { kind: "offer" }> }) {
  const [id] = q.players,
    name = l.players[id]?.name ?? "The player";
  if (q.kind === "sheet") {
    const s = q.sheet;
    return (
      <>
        <h3>
          Offer sheet for <Person l={l} id={id} />
        </h3>
        <p>
          {clubName(clubOf(l, s.to))} offer {terms(s)}. If you let the player go you get:{" "}
          {roundsText(compensation(l, s.salary)).toLowerCase()}.
        </p>
        <div className="fx-actions">
          <button
            className="primary"
            onClick={() => act((x) => answerSheet(x, s.id, true), `${name} stays.`)}
          >
            Match
          </button>
          <button onClick={() => act((x) => answerSheet(x, s.id, false), `${name} leaves.`)}>
            Take the picks
          </button>
          <span className="fx-muted">Until {shortDate(q.until)}</span>
        </div>
      </>
    );
  }
  const award = q.hearing.award!,
    binding = award.salary < walkAway(l);
  return (
    <>
      <h3>
        Award for <Person l={l} id={id} />
      </h3>
      <p>
        The arbitrator awarded {terms(award)}.
        {binding && ` Awards under ${money(walkAway(l))} are binding.`}
      </p>
      <div className="fx-actions">
        <button
          className="primary"
          onClick={() => act((x) => answerAward(x, id, true), `${name} signs.`)}
        >
          Accept
        </button>
        {!binding && (
          <Sure
            ask={`Walk away from ${name}? They become a free agent.`}
            yes="Walk away"
            run={() => act((x) => answerAward(x, id, false))}
          >
            Walk away
          </Sure>
        )}
        <span className="fx-muted">Until {shortDate(q.until)}</span>
      </div>
    </>
  );
}
