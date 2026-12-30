import { useMemo, useState } from "react";
import { clubName, longDate, seasonLabel } from "../franchise/core.mts";
import { recordBook } from "../franchise/recordBook.mts";
import type { League } from "../franchise/types.mts";
import { ClubCell, Person } from "../ui/bits";
import { Grid, Panel } from "../ui/Layout";
import { Crest, Empty, Pick, Tabs } from "../ui/parts";
import { openGame } from "../ui/store";
import "./recordBook.css";

const spans = ["game", "season", "career"] as const;
const stages = ["Regular season", "Playoffs"] as const;
type Book = ReturnType<typeof recordBook>;
type Row = Book["rows"][number];
type Mark = Row["marks"][number];

function period(m: Mark) {
  if (m.date) return longDate(m.date);
  if (m.from === m.to) return seasonLabel(m.to);
  return seasonLabel(m.from) + " to " + seasonLabel(m.to);
}

/** Competition ranks, including every saved tie at the cutoff. Never infer
 * an old club from a player's present-day roster. */
function Leaders({ l, row, league }: { l: League; row: Row; league: boolean }) {
  const { marks, label } = row;
  let rank = 0;
  return (
    <section className="record-category" aria-label={label}>
      <h3>{label}</h3>
      {!marks.length ? (
        <p className="fx-muted">No recorded mark</p>
      ) : (
        <ol>
          {marks.map((m, i) => {
            if (i >= 3 && m.value !== marks[2].value) return null;
            if (m.value !== marks[i - 1]?.value) rank = i + 1;
            const tie = rank !== i + 1 || m.value === marks[i + 1]?.value;
            const club = league && m.clubId && l.clubs.find((c) => c.id === m.clubId);
            return (
              <li key={i} data-leader={rank === 1 || undefined}>
                <span className="record-rank">
                  <span className="sr-only">{tie ? "Tied for rank " : "Rank "}</span>
                  {tie && <span aria-hidden>T</span>}
                  {rank}
                </span>
                <span>
                  <Person l={l} id={m.id} name={m.name} />
                  <span className="record-period">
                    {club && <ClubCell l={l} id={club.id} />}
                    {period(m)}
                  </span>
                </span>
                <b>{m.value}</b>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

const eventNames = { milestone: "Milestone", broken: "New record", tied: "Record tied" };
function Recent({ l, events }: { l: League; events: Book["events"] }) {
  const games = useMemo(() => new Map(l.schedule.map((g) => [g.id, g])), [l.schedule]);
  return (
    <Panel className="record-events" title="Recent milestones and records">
      <p className="fx-muted">Game, season and career highlights</p>
      {events.map((e) => {
        const game = games.get(e.gameId);
        const canOpen =
          game?.result &&
          !!game.series === e.playoffs &&
          game.date === e.date &&
          [game.home, game.away].includes(e.clubId);
        const club = l.clubs.find((c) => c.id === e.clubId);
        return (
          <article key={e.id}>
            <div>
              {club && <ClubCell l={l} id={club.id} />}
              <b>{eventNames[e.kind]}</b>
              <time dateTime={e.date}>{longDate(e.date)}</time>
            </div>
            <p>{e.text}</p>
            <div>
              {l.players[e.playerId] && <Person l={l} id={e.playerId} />}
              {canOpen && (
                <button className="fx-name" onClick={() => openGame(e.gameId)}>
                  Game report
                </button>
              )}
            </div>
          </article>
        );
      })}
    </Panel>
  );
}

export function RecordBook({ l }: { l: League }) {
  const [scope, setScope] = useState("");
  const [span, setSpan] = useState<(typeof spans)[number]>("season");
  const [stage, setStage] = useState<(typeof stages)[number]>("Regular season");
  const teams = [...l.clubs].sort((a, b) => clubName(a).localeCompare(clubName(b)));
  const club = teams.find((c) => c.id === scope);
  const book = useMemo(
    () => recordBook(l, club?.id ?? null, span, stage === "Playoffs"),
    [l, club, span, stage],
  );
  const recent = !!book.events.length;
  const tied = book.rows.some(({ marks }) =>
    marks.some((m, i) => i > 0 && i <= 3 && m.value === marks[i - 1].value),
  );
  return (
    <div className="fx-fill record-book">
      <div className="fx-actions">
        <Pick
          label="Scope"
          value={club?.id ?? ""}
          list={["", ...teams.map((c) => c.id)]}
          names={Object.fromEntries([["", "League"], ...teams.map((c) => [c.id, clubName(c)])])}
          onChange={setScope}
        />
        <Pick label="Stage" value={stage} list={stages} onChange={setStage} />
        <Tabs
          label="Record span"
          value={span}
          list={spans}
          names={{ game: "Game", season: "Season", career: "Career" }}
          onChange={setSpan}
        />
      </div>
      <Grid
        className="record-grid"
        cols={recent ? "minmax(0,1fr) clamp(15rem, 25%, 24rem)" : "minmax(0,1fr)"}
      >
        <Panel
          key={JSON.stringify([scope, span, stage])}
          className="record-marks"
          title={
            <>
              {club && <Crest club={club} size={28} />}
              {club ? clubName(club) + " records" : "League records"}
            </>
          }
        >
          <p className="fx-muted">
            {book.coverage}
            {tied && " T indicates a tie."}
          </p>
          {!book.rows.some((r) => r.marks.length) ? (
            <Empty>
              {stage === "Playoffs"
                ? "No playoff records saved for this selection."
                : "No regular-season records saved for this selection."}
            </Empty>
          ) : (
            <div className="record-categories">
              {book.rows.map((row) => (
                <Leaders key={row.key} row={row} l={l} league={!club} />
              ))}
            </div>
          )}
        </Panel>
        {recent && <Recent key={JSON.stringify([scope, stage])} l={l} events={book.events} />}
      </Grid>
    </div>
  );
}
