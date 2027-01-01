import type { ReactNode } from "react";
import { ageOf, clubOf, daysBetween, longDate } from "../franchise/core.mts";
import { seasonDates } from "../franchise/create.mts";
import { picksNow } from "../franchise/events.mts";
import type { League } from "../franchise/types.mts";
import { savedOpinion } from "../franchise/viewerKnowledge.mts";
import { ClubCell } from "../ui/bits";
import { Feature, Figures } from "../ui/Feature";
import { Fit } from "../ui/Fit";
import { Panel } from "../ui/Layout";
import { Badge } from "../ui/PlayerCard";
import { Crest, Empty } from "../ui/parts";
import { go, openPlayer, openPlayerFromButton } from "../ui/store";
import type { useBoard } from "./ProspectBoard";
import { span, type Row } from "./ProspectCompare";

const Line = ({ l, r, n }: { l: League; r: Row; n: ReactNode }) => {
  const observed = savedOpinion(l, r.p.id);
  return (
    <li>
      <button onClick={() => openPlayer(r.p.id)}>
        <em>{n}</em>
        <Badge l={l} p={r.p} />
        <span>
          <strong>{r.p.name}</strong>
          <small>
            {r.p.position}, {r.n.short}
          </small>
        </span>
        <b title={observed ? "Potential from a dated scouting report" : "No dated scouting report"}>
          {observed ? span(observed.v.ceiling) : "?"}
        </b>
      </button>
    </li>
  );
};
/** The road to the draft: how long it is, who everyone talks about, and what the user has to spend */
export function DraftOverview({ l, of }: { l: League; of: ReturnType<typeof useBoard> }) {
  const { own, board, listButton } = of;
  if (!board.length) return <LastDraft l={l} />;
  const story = l.prospectSpotlight;
  const featured =
    story && story.asOf <= l.date && story.draftYear === l.season + 1
      ? board.find((r) => r.p.id === story.playerId && !r.p.real)
      : undefined;
  const first = featured ?? board[0],
    p = first.p,
    observed = savedOpinion(l, p.id),
    date = seasonDates(l.season).draft,
    left = daysBetween(l.date, date),
    picks = picksNow(l, l.user)
      .slice()
      .sort((a, b) => a.round - b.round);
  return (
    <div className="fx-road">
      <Feature
        l={l}
        p={p}
        clubId={l.user}
        label={
          featured
            ? "Prospect Watch"
            : observed
              ? "Dated scouting report"
              : "Preliminary board ranking"
        }
        title={
          <>
            <small>
              {left > 0 ? `${left} ${left === 1 ? "day" : "days"} to the draft` : "Draft day"}
            </small>
            {p.name}
          </>
        }
      >
        <p>
          {featured && story ? (
            <>
              No. {story.publicRank} in public production on {longDate(story.through)}.{" "}
              {story.evidence[1].points} points in {story.evidence[1].games} games.
            </>
          ) : (
            <>
              Age {ageOf(l, p)}. {first.n.team}, {first.n.league}.
            </>
          )}
          {observed
            ? ` Scouting report from ${longDate(observed.date)}.`
            : featured
              ? " No club report yet."
              : " Preliminary board ranking. Your scouts haven't filed a report yet."}
        </p>
        <Figures
          rows={[
            ["Position", p.position],
            ["Potential", observed ? span(observed.v.ceiling) : "?"],
            ["Confidence", observed?.v.confidence ?? "Unknown"],
          ]}
        />
        <div className="fx-actions">
          <button className="primary" onClick={() => openPlayer(p.id)}>
            {observed ? "Full report" : "Prospect profile"}
          </button>
          {listButton(first)}
        </div>
      </Feature>
      <Panel
        title={own.length ? "Prospect Watchlist" : "The scouts' ranking"}
        more={
          <button onClick={() => go("Draft", own.length ? "Shortlist" : "Prospects")}>
            {own.length ? "View list" : "All prospects"}
          </button>
        }
      >
        <Fit
          as="ol"
          className="fx-ranks"
          aria-label={own.length ? "Prospect Watchlist" : "Ranking"}
        >
          {(own.length ? own : board.filter((r) => r !== first).slice(0, 24)).map((r) => (
            <Line key={r.p.id} l={l} r={r} n={own.length ? r.mine : r.rank} />
          ))}
        </Fit>
      </Panel>
      <Panel title={`Your picks, ${longDate(date)}`} className="fx-road-picks">
        {picks.length ? (
          <Fit as="ul" className="fx-tickets" aria-label="Your picks">
            {picks.map((k) => (
              <li key={k.id}>
                <Crest club={clubOf(l, k.original)} size={44} />
                <strong>Round {k.round}</strong>
                <small>
                  {k.original === l.user ? "Your own" : `From ${clubOf(l, k.original).nickname}`}
                </small>
              </li>
            ))}
          </Fit>
        ) : (
          <Empty>You traded every pick of this draft away. A trade can bring one back.</Empty>
        )}
      </Panel>
    </div>
  );
}
/** Between the draft and training camp there is no class yet, so the last one is shown. */
function LastDraft({ l }: { l: League }) {
  const last = Math.max(0, ...Object.values(l.players).map((p) => p.drafted?.year ?? 0));
  const made = Object.values(l.players)
    .filter((p) => last && p.drafted?.year === last)
    .sort((a, b) => a.drafted!.overall - b.drafted!.overall);
  return (
    <Panel title={made.length ? `The ${last} draft` : "The next draft"} className="fx-fill">
      <p className="fx-muted">The next draft class arrives at training camp.</p>
      <ul className="fx-list fx-tilelist">
        {made.map((p) => (
          <li key={p.id}>
            <span>{p.drafted!.overall}</span>
            <Badge l={l} p={p} />
            <button className="fx-name" onClick={(e) => openPlayerFromButton(p.id, e.detail)}>
              {p.name}, {p.position}
            </button>
            <ClubCell l={l} id={p.drafted!.clubId} />
          </li>
        ))}
      </ul>
    </Panel>
  );
}
