import { PositionTraining } from "../ui/Plans";
import { trainingRole } from "../franchise/lines.mts";
import { backText } from "../franchise/medical.mts";
import { useMemo, useState } from "react";
import type { Lines, PlayerSheet } from "../engine/contract.mts";
import { followTactics, isTryout, mainOf } from "../franchise/affiliate.mts";
import { clubName, clubOf, available, healthy, roster, shortDate } from "../franchise/core.mts";
import { lastDay, promisesNow, promiseState, promiseText } from "../franchise/promises.mts";
import { chooseWorkload, startFor, usualWorkload, workloads } from "../franchise/goalies.mts";
import { shortText } from "../franchise/assistant.mts";
import {
  lineLockStatus,
  repairLines,
  setLineLock,
  setLines,
  sittingOut,
} from "../franchise/lines.mts";
import { payroll } from "../franchise/market.mts";
import { listedPositions } from "../franchise/positions.mts";
import { LineupPresets } from "./LineupPresets";
import { IceTime } from "./IceTime";
import { Leaders } from "./Leaders";
import { RosterPlan } from "./RosterPlan";
import { nextUserGame } from "../franchise/season.mts";
import { type Club, type League, type Player } from "../franchise/types.mts";
import { InstructionTable, MatchupForm, TacticsForm } from "../match/Coach";
import { Name } from "../ui/bits";
import { Badge, Spotlight } from "../ui/PlayerCard";
import { Grid, Panel, Top } from "../ui/Layout";
import { LineEditor } from "../ui/LineEditor";
import { Crest, Empty, Pick, Tabs } from "../ui/parts";
import { act, coach, openPlayerFromButton, useTab } from "../ui/store";

import { tabsAt, tabsOf } from "../ui/pages.mts";

export const sheet = (p: Player): PlayerSheet => ({
  id: p.id,
  name: p.name,
  number: p.number,
  position: p.position,
  shoots: p.shoots,
  ratings: p.ratings,
});
export function Coaching({ l }: { l: League }) {
  const farm = !!l.level,
    tabs = tabsAt(tabsOf.Coaching, l.level);
  const [tab, setTab] = useTab("Coaching", tabs);
  const [asking, setAsking] = useState(false);
  const [seen, setSeen] = useState("");
  const club = clubOf(l, l.user);
  const own = useMemo(() => roster(l, l.user), [l]);
  const edit = (f: (c: typeof club, n: League) => void) =>
    coach(l, (x) => {
      const n = structuredClone(x);
      f(clubOf(n, n.user), n);
      return n;
    });
  const { lines } = repairLines(l, club);
  const preview = l.players[seen] ?? (lines ? l.players[lines.forwards[0][1]] : undefined);
  const fi = lines?.forwards.flat().indexOf(preview?.id ?? "") ?? -1;
  const di = lines?.defence.flat().indexOf(preview?.id ?? "") ?? -1;
  const slot =
    fi >= 0
      ? (["LW", "C", "RW"] as const)[fi % 3]
      : di >= 0
        ? (["LD", "RD"] as const)[di % 2]
        : preview?.position === "G"
          ? "G"
          : undefined;
  const fit = own.filter((p) => available(l, p));
  const unavailable = own
    .filter((p) => !available(l, p))
    .map((p) => ({
      id: p.id,
      name: p.name,
      position: listedPositions(p),
      reason:
        !healthy(l, p) && p.injury
          ? `Injured, back ${backText(l, p)}`
          : p.suspension
            ? `Suspended · ${p.suspension.games} games left`
            : "On waivers",
    }));
  // Players out for a week or more do not count against the limit. Home leaves them out too.
  const { count } = payroll(mainOf(l), l.user);
  const fill = own.filter((p) => isTryout(p.id)).length;
  const short = shortText(l) || "You need 18 skaters and 2 goalies who can play.";
  const names = (id: string) => l.players[id]?.name.split(" ").slice(1).join(" ") ?? "";
  const next = nextUserGame(l);
  const foe = next && clubOf(l, next.home === l.user ? next.away : next.home);
  return (
    <main className="work fx-page">
      <Top
        title="Lines & Systems"
        note={
          farm
            ? `${clubName(club)}, ${own.length - fill} players${fill ? ` and ${fill} on tryouts` : ""}`
            : `${count} of ${l.config.roster} NHL roster spots used`
        }
        tabs={<Tabs label="Coaching" list={tabs} value={tab} onChange={setTab} />}
      >
        {!farm && (
          <button aria-expanded={asking} onClick={() => setAsking(!asking)}>
            Ask the assistant
          </button>
        )}
      </Top>
      {asking && !farm && <RosterPlan l={l} close={() => setAsking(false)} />}
      {tab === "Captains" && <Leaders l={l} />}
      {tab === "Lines" &&
        (lines ? (
          <>
            <div className="coaching-lineup-tools">
              <button
                aria-pressed={club.lines === null}
                onClick={() => coach(l, (n) => setLines(n, null))}
              >
                Best lines
              </button>
              <LineupPresets l={l} key={l.level ?? "NHL"} />
              <span className="coaching-lineup-mode">
                <b>{club.lines ? "Manual lineup" : "Automatic lineup"}</b>
                <span className="fx-muted">
                  {club.lines
                    ? "Best lines adjusts unlocked spots automatically."
                    : "Edit any spot to set your own lineup."}
                </span>
              </span>
              <Goalies l={l} edit={edit} lines={lines} />
            </div>
            <div className="fx-fill coaching-lineup">
              <div className="coaching-lineup-main">
                <LineEditor
                  key={l.level ?? "NHL"}
                  systems={{
                    tactics: club.tactics,
                    change: (t) => edit((c) => Object.assign(c.tactics, t)),
                    following: farm && !mainOf(l).affiliate.benches[l.user]?.tactics,
                  }}
                  lines={lines}
                  players={fit.map((p) => ({
                    ...sheet(p),
                    alternate: p.alternate,
                    familiarity: trainingRole(p),
                  }))}
                  unavailable={unavailable}
                  locks={lineLockStatus(l, club).map((s) => ({
                    ...s,
                    name: l.players[s.playerId].name,
                  }))}
                  onLock={(spot, id) => coach(l, (n) => setLineLock(n, spot, id))}
                  onChange={(x) => coach(l, (n) => setLines(n, x))}
                  onPoint={setSeen}
                  onProfile={openPlayerFromButton}
                  picture={(id) => <Badge l={l} p={l.players[id]} size="big" />}
                />
                <Promised l={l} />
                <SittingOut l={l} club={club} />
              </div>
              {preview && (
                <Spotlight l={l} p={preview} slot={slot}>
                  {!l.level && <PositionTraining key={preview.id} l={l} p={preview} />}
                </Spotlight>
              )}
            </div>
          </>
        ) : (
          <div className="fx-fill coaching-lineup-empty">
            <Empty>
              {short}{" "}
              {farm ? "Check the affiliate roster." : "Recall a player or ask the assistant."}
            </Empty>
            {unavailable.length > 0 && (
              <Panel title="Unavailable">
                <ul>
                  {unavailable.map((p) => (
                    <li key={p.id}>
                      {p.name} · {p.position} · {p.reason}
                    </li>
                  ))}
                </ul>
              </Panel>
            )}
          </div>
        ))}
      {tab === "Ice time" &&
        (lines ? (
          <>
            <Promised l={l} />
            <div className="fx-fill coaching-ice-time">
              <IceTime l={l} lines={lines} edit={edit} />
            </div>
          </>
        ) : (
          <Empty>
            {short} {farm ? "Check the affiliate roster." : "Recall a player or ask the assistant."}
          </Empty>
        ))}
      {tab === "Tactics" && (
        <Grid cols="minmax(0,1fr) minmax(0,1.25fr)">
          <Panel title="Team systems">
            <div className="fx-fill fx-tactics">
              <p className="fx-muted">
                Set how your team plays. You can adjust these settings from the bench during a game.
              </p>
              {farm && (
                <p>
                  <button
                    aria-pressed={!mainOf(l).affiliate.benches[l.user]?.tactics}
                    onClick={() =>
                      act(followTactics, "The affiliate now uses the NHL team’s systems.")
                    }
                  >
                    Use NHL team systems
                  </button>{" "}
                  <span className="fx-muted">
                    Edit the settings below to give the affiliate its own systems.
                  </span>
                </p>
              )}
              <TacticsForm
                value={club.tactics}
                onChange={(t) => edit((c) => Object.assign(c.tactics, t))}
              />
            </div>
          </Panel>
          <Panel
            title={
              <>
                Line matching
                {foe && (
                  <small className="fx-muted">
                    <Crest club={foe} size={30} /> {clubName(foe)}, your next opponent
                  </small>
                )}
              </>
            }
          >
            {lines ? (
              <MatchupForm
                lines={lines}
                foe={foe ? repairLines(l, foe).lines : null}
                names={names}
                value={club.matching}
                onChange={(r) => edit((c) => (c.matching = r))}
                picture={(id) => <Badge l={l} p={l.players[id]} />}
              />
            ) : (
              <Empty>Set your lines first.</Empty>
            )}
          </Panel>
        </Grid>
      )}
      {tab === "Instructions" && (
        <Grid className="fx-coach-orders" cols="minmax(0,1fr) 21.5rem">
          <Panel label="Player instructions">
            <p className="fx-muted">— follows team settings. Highlighted orders override them.</p>
            <InstructionTable
              players={own.map(sheet)}
              value={club.instructions}
              onChange={(id, i) => edit((c) => (c.instructions[id] = i))}
              onPoint={setSeen}
              name={(id) => <Name l={l} p={l.players[id]} />}
            />
          </Panel>
          <Spotlight l={l} p={own.find((p) => p.id === seen) ?? own[0]} />
        </Grid>
      )}
    </main>
  );
}
/** How much the first goalie plays, and who starts next */
function Goalies({
  l,
  lines,
  edit,
}: {
  l: League;
  lines: Lines;
  edit: (f: (c: Club, n: League) => void) => void;
}) {
  const club = clubOf(l, l.user),
    game = nextUserGame(l);
  const start = game && startFor(l, club, game, lines.goalies);
  const other = start && lines.goalies.find((id) => id !== start.id);
  const usual = usualWorkload(l, lines.goalies);
  return (
    <div className="fx-actions">
      <Pick
        label="Goalie workload"
        value={club.goalieRest ? "rest" : String(club.workload ?? "auto")}
        list={["auto", ...workloads.map(String), "own", ...(l.level ? [] : ["rest"])]}
        names={{
          auto: `Assistant decides (${usual})`,
          own: "Always use the listed starter",
          rest: "Goalie coach: back-to-backs only",
        }}
        onChange={(v) => edit((_, n) => chooseWorkload(n, v))}
      />
      {start && other && (
        <>
          <span className="coaching-next-start">
            Next game: <b>{l.players[start.id].name}</b> starts.{" "}
            <span className="fx-muted">{start.why}.</span>
          </span>
          <button onClick={() => edit((c) => (c.start = { game: game.id, id: other }))}>
            Start {l.players[other].name}
          </button>
        </>
      )}
    </div>
  );
}
/** What the user promised players for this season, where the lines are set */
function Promised({ l }: { l: League }) {
  const list = promisesNow(l);
  if (!list.length) return null;
  return (
    <ul className="fx-vows" aria-label="Ice-time commitments">
      {list.map((p) => (
        <li key={p.id} data-late={!!p.promise!.warned || undefined}>
          <b>{p.name}:</b> {promiseText(p, p.promise!.kind).toLowerCase()}.{" "}
          {promiseState(p, p.promise!)}
          {p.promise!.warned ? `. Waits until ${shortDate(lastDay(p.promise!))}` : ""}
        </li>
      ))}
    </ul>
  );
}
/** Saved lines stay as they are, so say when a better player has no spot in them */
function SittingOut({ l, club }: { l: League; club: Club }) {
  const list = sittingOut(l, club);
  if (!list.length) return null;
  return (
    <ul className="fx-vows" aria-label="Better players who sit out">
      {list.map((x) => (
        <li key={x.player.id} data-late>
          <b>{x.player.name} sits out:</b> {x.now} {x.place}, where {x.over.name} is {x.is}
        </li>
      ))}
    </ul>
  );
}
