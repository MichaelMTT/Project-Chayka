import { useMemo } from "react";
import { ageOf, clubOf, overall, roster, shortDate } from "../franchise/core.mts";
import { service } from "../franchise/form.mts";
import {
  ALTERNATES,
  alternateLimit,
  FADES,
  leadersOf,
  leadership,
  letterOf,
  nameCaptain,
  nameSuggested,
  suggested,
  toggleAlternate,
  type Leadership,
} from "../franchise/leaders.mts";
import { roleObservation } from "../franchise/roleTrust.mts";
import { moodText, moraleOf } from "../franchise/morale.mts";
import type { League, Player } from "../franchise/types.mts";
import { nameCol } from "../ui/bits";
import { Grid, Panel } from "../ui/Layout";
import { Badge } from "../ui/PlayerCard";
import { Sure } from "../ui/Sure";
import { act, openPlayer } from "../ui/store";
import { Table, type Col } from "../ui/Table";

type Row = { p: Player; lead: Leadership };

/** Who wears a letter, who could, and what it does */
export function Leaders({ l }: { l: League }) {
  const club = clubOf(l, l.user);
  const rows = useMemo(() => {
    const team = roster(l, l.user).sort((a, b) => overall(b) - overall(a));
    return team
      .filter((p) => p.position !== "G")
      .map((p): Row => ({ p, lead: leadership(l, p, team) }));
  }, [l]);
  const { captain, alternates } = leadersOf(l, club);
  const old = captain ? l.players[captain] : null;
  // The day someone gets the C, a change of mind is free.
  const minds = !!old && club.leaders?.since !== l.date;
  const cost = old
    ? `${old.name} loses the C and will be unhappy about it for about ${FADES} days.`
    : "";
  const pick = suggested(l, l.user, { captain, alternates });
  const added = pick.alternates.filter((id) => !alternates.includes(id));
  const open = !captain || alternates.length < ALTERNATES;
  const cols: Col<Row>[] = [
    nameCol(l),
    { key: "age", label: "Age", value: (r) => ageOf(l, r.p) },
    {
      key: "here",
      label: "Seasons here",
      title: "Full seasons in a row, as far as this career knows",
      value: (r) => service(r.p),
    },
    {
      key: "nature",
      label: "Role patience",
      text: true,
      value: (r) => roleObservation(l, r.p)?.label ?? "Unknown",
    },
    {
      key: "mood",
      label: "Morale",
      value: (r) => moraleOf(r.p),
      show: (r) => moodText(moraleOf(r.p)),
    },
    {
      key: "lead",
      label: "Leadership",
      title: "From age, seasons here, personality and place in the team",
      value: (r) => r.lead.score,
      show: (r) => (
        <span title="Staff estimate of leadership in this dressing room">
          {r.lead.word} <small className="fx-muted">{r.lead.score}</small>
        </span>
      ),
    },
    {
      key: "do",
      label: "",
      value: () => null,
      show: ({ p }) => {
        const letter = letterOf(l, p);
        return (
          <span className="fx-recall">
            {letter !== "C" && (
              <button
                disabled={!letter && alternates.length >= alternateLimit(club.leaders?.captain)}
                aria-label={`${letter ? "Take the A from" : "Make alternate:"} ${p.name}`}
                onClick={() => act((x) => toggleAlternate(x, p.id))}
              >
                {letter ? "Take A" : "Give A"}
              </button>
            )}
            {!letter && alternates.length > ALTERNATES ? (
              <button disabled title="Take an A away first or promote an alternate.">
                Give C
              </button>
            ) : (
              <Sure
                when={minds}
                ask={letter === "C" ? `Go without a captain? ${cost}` : cost}
                yes={letter === "C" ? "Take the C" : "Change captain"}
                run={() =>
                  act(
                    (x) => nameCaptain(x, letter === "C" ? null : p.id),
                    letter === "C" ? "You have no captain." : `${p.name} is your captain.`,
                  )
                }
              >
                {letter === "C" ? "Take C" : "Give C"}
              </Sure>
            )}
          </span>
        );
      },
    },
  ];
  const person = (id: string, letter: string) => {
    const p = l.players[id];
    return (
      <li key={id}>
        <b>{letter}</b>
        <Badge l={l} p={p} />
        <button className="fx-name" onClick={() => openPlayer(id)}>
          {p.name}
        </button>
      </li>
    );
  };
  return (
    <Grid cols="minmax(0,3fr) minmax(16rem,1fr)" className="fx-room fx-captains">
      <Table
        wide
        label="Leaders"
        rows={rows}
        id={(r) => r.p.id}
        sort={{ key: "lead", dir: -1 }}
        cols={cols}
      />
      <Panel title="Your leaders">
        <div className="fx-mocknotes" tabIndex={0} role="group" aria-label="Your leaders">
          <ul className="fx-list" aria-label="Letters">
            {captain && person(captain, "C")}
            {alternates.map((id) => person(id, "A"))}
          </ul>
          {!captain && (
            <p>
              {alternates.length === 3
                ? "Three alternates, no captain. Promote an alternate or remove an A before naming another skater captain."
                : "You have no captain."}
            </p>
          )}
          {captain && club.leaders?.since && (
            <p className="fx-muted">Captain since {shortDate(club.leaders.since)}.</p>
          )}
          {open && pick.captain && (
            <>
              <p>
                Your staff would choose{" "}
                {[
                  !captain && `${l.players[pick.captain].name} as captain`,
                  added.length > 0 &&
                    `${added.map((id) => l.players[id].name).join(" and ")} as ${added.length > 1 ? "alternates" : "an alternate"}`,
                ]
                  .filter(Boolean)
                  .join(", ")}
                .
              </p>
              <button onClick={() => act(nameSuggested)}>Take their advice</button>
            </>
          )}
          <p className="fx-muted">
            Strong leaders keep morale up while you lose and help players under 23. A captain who
            loses the C, or leaves during a season, costs morale for a while. An injured captain
            keeps the C. Goalies cannot wear a letter.
          </p>
        </div>
      </Panel>
    </Grid>
  );
}
