import { Play, SkipBack, SkipForward, Square } from "lucide-react";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { CSSProperties } from "react";
import { periodName } from "../analytics/charts";
import { winnerOf } from "../franchise/horn.mts";
import { clock } from "../franchise/records.mts";
import { Empty, Pick, useLogo } from "../ui/parts";
import type { MatchController } from "./controller.mts";
import { EventCard } from "./EventCard";
import { playText } from "./MatchCentre";
import { kinds, moments, type Kind } from "./playback.mts";
import { defaultView, Rink } from "./Rink";

/** The moments of a finished game beside the ice, each one a click away. */
export function Moments({ match, user }: { match: MatchController; user: string }) {
  useSyncExternalStore(match.subscribe, match.snapshot);
  const [kind, setKind] = useState<Kind>("Goals");
  const [club, setClub] = useState("Both");
  const logo = useLogo(match.setup.teams[0].name, 240);
  const { setup } = match,
    { events } = match.tape;
  const side = club === "Both" ? undefined : club;
  const list = useMemo(() => moments(events, kind, side), [events.length, kind, side]);
  const winner = match.report?.finish === "SO" ? winnerOf(match.report) : null;
  const now = match.replay?.event;
  const at = list.findIndex((e) => e.id === now?.id);
  // While several are watched in a row, the row goes on from the new one.
  const go = (i: number) =>
    match.queue.length ? match.watchAll(list.slice(i)) : match.watch(list[i]);
  const ref = useRef<HTMLOListElement>(null);
  // The other tabs show the game as it ended.
  useEffect(() => () => match.endReplay(), [match]);
  useEffect(() => {
    ref.current
      ?.querySelector("[aria-current]")
      ?.scrollIntoView({ block: "nearest", behavior: "auto" });
  }, [now?.id]);
  const short = (s: string) => setup.teams[s === "home" ? 0 : 1];
  const sides = [...setup.teams].sort(
    (a, b) => Number(b.clubId === user) - Number(a.clubId === user),
  );
  return (
    <div className="fx-moments">
      <section>
        <div className="mx-rink">
          <Rink match={match} view={{ ...defaultView, names: true }} logo={logo} />
          {now && <EventCard match={match} setup={setup} events={match.events()} />}
          {!now && <p className="fx-moments-hint">Choose a moment to watch it.</p>}
        </div>
        <div className="fx-actions">
          {!now && winner && (
            <button onClick={() => match.watch(winner.event)}>Watch shootout winner</button>
          )}
          <button disabled={at < 1} onClick={() => go(at - 1)}>
            <SkipBack size={16} /> Previous
          </button>
          {now ? (
            <button className="primary" onClick={() => match.endReplay()}>
              <Square size={16} /> Stop
            </button>
          ) : (
            <button
              className="primary"
              disabled={!list.length}
              onClick={() => match.watchAll(list)}
            >
              <Play size={16} /> Watch all {list.length}
            </button>
          )}
          <button disabled={at < 0 || at === list.length - 1} onClick={() => go(at + 1)}>
            <SkipForward size={16} /> Next
          </button>
        </div>
      </section>
      <section>
        <div className="fx-actions">
          <Pick label="Show" value={kind} list={kinds} onChange={setKind} />
          <Pick
            label="Club"
            value={club}
            list={["Both", ...sides.map((t) => (t === setup.teams[0] ? "home" : "away"))]}
            names={{ home: setup.teams[0].short, away: setup.teams[1].short }}
            onChange={setClub}
          />
        </div>
        {!list.length && <Empty>This game had none.</Empty>}
        <ol className="mx-plays" ref={ref} aria-label="Moments">
          {list.map((e) => (
            <li key={e.id} data-type={e.type}>
              <button
                aria-current={e.id === now?.id || undefined}
                onClick={() => match.watch(e)}
                style={{ "--stripe": e.side ? short(e.side).colors.trim : "#777" } as CSSProperties}
              >
                <span>
                  {periodName(e.period, setup.rules.playoff)} {clock(e.clock)}
                </span>
                <b>{e.side && short(e.side).short}</b>
                <strong>
                  {e.type === "goal" ? "Goal. " : ""}
                  {playText(e, setup)}
                </strong>
                {e.type === "goal" && (
                  <em>
                    {e.score[1]}–{e.score[0]}
                  </em>
                )}
              </button>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
