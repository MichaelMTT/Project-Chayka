import { memo, type CSSProperties, type ReactNode } from "react";
import type { GameState, MatchEvent, MatchSetup, PlayerSheet } from "../engine/contract.mts";
import { periodName } from "../analytics/charts";
import { clock } from "../franchise/records.mts";
import { nth } from "../ui/PlayerCard";
import { Jersey } from "../ui/Jersey";
import { Crest, Face } from "../ui/parts";
import { isAffiliateGame } from "../franchise/affiliate.mts";
import { useFranchise } from "../ui/store";
import type { MatchController } from "./controller.mts";
import { cardAt, goalsBy, manpower, type CardKind } from "./cards.mts";

type Team = MatchSetup["teams"][number];
const last = (name: string) => name.split(" ").slice(1).join(" ") || name;
const first = (name: string) => (name.includes(" ") ? name.split(" ")[0] : "");
const words: Record<CardKind, string> = {
  goal: "Goal",
  "hat-trick": "Hat trick",
  penalty: "Penalty",
  save: "Big save",
  injury: "Injury",
  goalie: "New goalie",
  pulled: "Empty net",
  shootout: "Shootout",
};

/** The photo of a player on the ice. An invented player in a lab game has none. */
export function useFace(setup: MatchSetup) {
  const people = useFranchise((s) => s.league?.players);
  return (p: PlayerSheet, size: number) => {
    const who = people?.[p.id];
    const team = setup.teams.find((t) => t.players.some((q) => q.id === p.id));
    return who?.name === p.name ? <Face p={who} game={team?.colors} size={size} /> : null;
  };
}
/** Keep tonight's sweater visible until the right player's portrait is ready, even on a cold seek. */
const Shot = memo(function Shot({ p, team, size }: { p: PlayerSheet; team: Team; size: number }) {
  const who = useFranchise((s) => s.league?.players[p.id]);
  return (
    <span className="ev-shot" key={p.id}>
      {who?.name === p.name && <Face p={who} game={team.colors} size={size} eager />}
      <Jersey name={p.name} number={p.number} field={team.colors.field} trim={team.colors.trim} />
    </span>
  );
});
function Frame({
  kind,
  team,
  free,
  children,
  photo,
  live,
  aside,
  announceTeam = true,
}: {
  kind: CardKind | "player";
  team: Team;
  free: "left" | "right";
  photo?: ReactNode;
  children: ReactNode;
  aside?: ReactNode;
  live: boolean;
  announceTeam?: boolean;
}) {
  return (
    <div
      className="ev"
      data-kind={kind}
      data-at={free}
      data-live={live || undefined}
      role={live ? "status" : undefined}
      aria-atomic="true"
      style={{ "--field": team.colors.field, "--trim": team.colors.trim } as CSSProperties}
    >
      {announceTeam && <span className="sr-only">{team.name}. </span>}
      <div className="ev-back" aria-hidden="true">
        <Crest club={{ short: team.short, name: team.name, ...team.colors }} size={320} />
      </div>
      {photo && <div className="ev-photo">{photo}</div>}
      <div className="ev-words">{children}</div>
      {aside && <div className="ev-aside">{aside}</div>}
    </div>
  );
}
const Name = ({ p }: { p: PlayerSheet }) => (
  <b className="ev-name" data-long={last(p.name).length > 11 || undefined}>
    <small>
      {first(p.name)} <i>{p.number}</i>
    </small>
    {last(p.name)}
  </b>
);
/** Another player of the same play, small, beside the main one */
const Helper = ({
  p,
  team,
  note,
  total,
  drawn = false,
}: {
  p: PlayerSheet;
  team: Team;
  note: string;
  total?: string;
  drawn?: boolean;
}) => (
  <div className="ev-helper">
    <span>
      <Shot p={p} team={team} size={120} />
    </span>
    <div>
      {drawn && <small>{note} </small>}
      <b>
        <span className="sr-only">{p.name}</span>
        <span aria-hidden="true">{last(p.name)}</span>
      </b>
      {!drawn && <small>{note}</small>}
      {total && <small className="ev-total">{total}</small>}
    </div>
  </div>
);
/** Caps on the ice. Where each lands is fixed, so the ice looks the same when it is watched again. */
function Caps({ team }: { team: Team }) {
  const colors = [team.colors.field, team.colors.trim, "#f3f5f7", "#20262e"];
  return (
    <div className="ev-caps" aria-hidden="true">
      {Array.from({ length: 22 }, (_, i) => (
        <svg
          key={i}
          viewBox="0 0 48 30"
          style={
            {
              left: ((i * 37 + 5) % 97) + "%",
              top: 6 + ((i * 53) % 80) + "%",
              "--turn": ((i * 71) % 90) - 45 + "deg",
              "--at": i,
              width: 1.9 + ((i * 7) % 5) * 0.28 + "rem",
              color: colors[i % 4],
            } as CSSProperties
          }
        >
          <path d="M8 21C7 8 16 2 25 3s15 8 14 18q-15 5-31 0Z" fill="currentColor" />
          <path d="M8 20q-6 1-7 5 9 4 22 1l1-3Q15 23 8 20Z" fill="currentColor" />
          <path d="M8 20q-6 1-7 5 9 4 22 1l1-3Q15 23 8 20Z" fill="#000" opacity=".3" />
          <path d="M24 3q-7 8-5 20M8 21q15 5 31 0" fill="none" stroke="#000" opacity=".35" />
        </svg>
      ))}
    </div>
  );
}
/** The player of the moment, over the free end of the ice. */
export function EventCard({
  events,
  setup,
  match,
}: {
  /** Only those up to the playhead */
  events: MatchEvent[];
  setup: MatchSetup;
  match: MatchController;
}) {
  const league = useFranchise((s) => s.league);
  const replay = match.replay;
  const c = cardAt(events, {
    time: match.time,
    speed: replay?.speed ?? match.speed,
    replayed: replay?.event,
    goal: match.goal?.event,
  });
  if (!c) return null;
  const team = setup.teams[c.side === "home" ? 0 : 1],
    foe = setup.teams[c.side === "home" ? 1 : 0];
  const find = (id?: string) =>
    setup.teams.flatMap((t) => t.players.map((p) => ({ p, t }))).find((x) => x.p.id === id);
  const e = c.events[0];
  const at = `${periodName(e.period, setup.rules.playoff)} ${clock(e.clock)}`;
  const key = c.kind + e.id;
  // A timeline seek is not a new play. Keep the card readable without
  // restarting its entrance or asking assistive technology to announce it.
  const live = !match.recorded && !replay && match.time >= match.seen;
  const frame = { kind: c.kind, team, free: c.free, live };
  // The season so far is only known while the game is new. A recording is older than the statistics.
  const season = (id: string, stat: "g" | "a") => {
    if (match.recorded || !league?.players[id]) return null;
    const books = isAffiliateGame(setup.matchId) ? league.affiliate : league;
    const line = (setup.rules.playoff ? books.playoffStats : books.stats)[id];
    return line?.[stat] ?? 0;
  };
  const during = setup.rules.playoff ? "of the playoffs" : "of the season";

  if (c.kind === "penalty") {
    const called = c.events.map((x) => ({ x, who: find(x.player) }));
    const by = called[0].who;
    if (called.length > 1)
      return (
        <Frame key={key} {...frame} announceTeam={false}>
          <strong>Penalties</strong>
          <div className="ev-pair">
            {called.map(
              ({ x, who }) =>
                who && (
                  <div key={x.id} style={{ "--field": who.t.colors.field } as CSSProperties}>
                    <span>
                      <Shot p={who.p} team={who.t} size={160} />
                    </span>
                    <div>
                      <span className="sr-only">{who.t.name}. </span>
                      <b>{last(who.p.name)}</b>
                      <small>
                        {x.infraction}, {x.minutes} min
                      </small>
                    </div>
                  </div>
                ),
            )}
          </div>
        </Frame>
      );
    const fouled = find(e.other);
    return (
      <Frame
        key={key}
        {...frame}
        photo={by && <Shot p={by.p} team={team} size={360} />}
        aside={
          <>
            <div className="ev-minutes">
              <b>{e.minutes}</b>
              <small>{e.minutes === 1 ? "minute" : "minutes"}</small>
            </div>
            {fouled && fouled.t === foe && e.infraction !== "Fighting" && (
              <Helper p={fouled.p} team={fouled.t} note="Drawn by:" drawn />
            )}
          </>
        }
      >
        <strong>{words.penalty}</strong>
        {by && <Name p={by.p} />}
        <span>
          {e.infraction}
          {e.games ? `. Suspended ${e.games} ${e.games > 1 ? "games" : "game"}` : ""}
        </span>
      </Frame>
    );
  }
  const main = find(c.kind === "save" ? e.other : e.player);
  if (!main) return null;
  const photo = <Shot p={main.p} team={team} size={420} />;
  if (c.kind === "goal" || c.kind === "hat-trick") {
    const throwCaps = c.kind === "hat-trick" && live && match.goal?.event.id === e.id;
    const before = season(main.p.id, "g");
    // The engine records the last two teammates to touch the puck, newest first.
    // Resolve each slot independently so an unknown primary never promotes the secondary.
    const helpers = e.assists;
    const notes = [
      c.count > 3 ? `${c.count} goals tonight` : c.count === 2 && "Second tonight",
      before !== null && `${nth(before + c.count)} ${during}`,
      manpower(e.strength, c.side),
    ].filter(Boolean);
    return (
      <>
        {throwCaps && <Caps key={key + "caps"} team={team} />}
        <Frame
          key={key}
          {...frame}
          photo={photo}
          aside={
            <>
              {helpers?.map((id, slot) => {
                const helper = find(id);
                const role =
                  slot === 0 ? "Primary assist" : slot === 1 ? "Secondary assist" : "Assist";
                if (!helper || helper.t !== team || id === e.player || helpers.indexOf(id) !== slot)
                  return <p key={slot}>{role} unavailable</p>;
                const prior = season(id, "a");
                const total =
                  prior === null
                    ? undefined
                    : nth(
                        prior +
                          events.filter(
                            (x) => x.type === "goal" && x.id <= e.id && x.assists?.includes(id),
                          ).length,
                      ) +
                      " " +
                      during;
                return <Helper key={slot} p={helper.p} team={helper.t} note={role} total={total} />;
              })}
              {!helpers && <p>Assists unavailable</p>}
              {helpers?.length === 0 && <p>Unassisted</p>}
            </>
          }
        >
          <strong>{words[c.kind]}</strong>
          <Name p={main.p} />
          <span>
            {c.kind === "hat-trick"
              ? goalsBy(events, e)
                  .map((g) => `${periodName(g.period, setup.rules.playoff)} ${clock(g.clock)}`)
                  .join(", ")
              : notes.join(". ") || at}
          </span>
        </Frame>
      </>
    );
  }
  const shooter = c.kind === "save" ? find(e.player) : undefined;
  const scored = e.outcome === "goal";
  return (
    <Frame
      key={key}
      {...frame}
      photo={photo}
      aside={
        shooter && <Helper p={shooter.p} team={foe} note={`${Math.round(e.xg! * 100)}% to score`} />
      }
    >
      <strong>{c.kind === "shootout" ? (scored ? "Scores" : "No goal") : words[c.kind]}</strong>
      <Name p={main.p} />
      <span>
        {c.kind === "injury"
          ? // The engine's sentence starts with the name, which is already here.
            e.text.split(". ").slice(1).join(". ").replace(/\.$/, "") || "Leaves the game"
          : c.kind === "goalie"
            ? "Comes in to play goal"
            : c.kind === "pulled"
              ? "Leaves for an extra attacker"
              : c.kind === "shootout"
                ? "Shootout"
                : at}
      </span>
    </Frame>
  );
}
/** Somebody the viewer asked about: tonight in numbers. Stays until it is closed. */
export function LineCard({
  id,
  setup,
  state,
  onClose,
}: {
  id: string;
  setup: MatchSetup;
  state: GameState;
  onClose: () => void;
}) {
  const i = setup.teams.findIndex((t) => t.players.some((p) => p.id === id));
  const team = setup.teams[i],
    p = team?.players.find((x) => x.id === id),
    s = state.players[id];
  if (!p || !s) return null;
  const list: [string, ReactNode][] =
    p.position === "G"
      ? [
          ["Saves", s.sa - s.ga],
          ["Shots", s.sa],
          ["Goals against", s.ga],
        ]
      : [
          ["Goals", s.g],
          ["Assists", s.a],
          ["Shots", s.sog],
          ["Hits", s.hits],
          ["+/-", s.plusMinus > 0 ? "+" + s.plusMinus : s.plusMinus],
        ];
  return (
    <Frame
      kind="player"
      team={team}
      free="left"
      live={false}
      photo={<Shot p={p} team={team} size={360} />}
      aside={
        <button aria-label={`Close ${p.name}`} onClick={onClose}>
          ×
        </button>
      }
    >
      <Name p={p} />
      <span>
        {p.position}, {clock(s.toi)} on the ice
      </span>
      <dl>
        {list.map(([k, v]) => (
          <div key={k}>
            <dd>{v}</dd>
            <dt>{k}</dt>
          </div>
        ))}
      </dl>
    </Frame>
  );
}
