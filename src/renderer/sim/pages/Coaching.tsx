import { useMemo, useState } from "react";
import type { Lines, PlayerSheet } from "../engine/contract.mts";
import { followTactics, isTryout, mainOf } from "../franchise/affiliate.mts";
import { clubName, clubOf, available, roster, shortDate } from "../franchise/core.mts";
import { lastDay, promisesNow, promiseState, promiseText } from "../franchise/promises.mts";
import { startFor, usualWorkload, workloads } from "../franchise/goalies.mts";
import { shortText } from "../franchise/assistant.mts";
import { repairLines, setLines, sittingOut } from "../franchise/lines.mts";
import { payroll } from "../franchise/market.mts";
import { IceTime } from "./IceTime";
import { Leaders } from "./Leaders";
import { RosterPlan } from "./RosterPlan";
import { nextUserGame } from "../franchise/season.mts";
import { type Club, type League, type Player, type Workload } from "../franchise/types.mts";
import { InstructionTable, MatchupForm, TacticsForm } from "../match/Coach";
import { Name } from "../ui/bits";
import { Badge, Spotlight } from "../ui/PlayerCard";
import { Grid, Panel, Top } from "../ui/Layout";
import { LineEditor } from "../ui/LineEditor";
import { Crest, Empty, Pick, Tabs } from "../ui/parts";
import { act, coach, useTab } from "../ui/store";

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
  const fit = own.filter((p) => available(l, p));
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
            : `${count} of ${l.config.roster} players${own.length > count ? `, ${own.length - count} more hurt or on waivers` : ""}`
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
            <div className="fx-actions">
              <button
                aria-pressed={club.lines === null}
                onClick={() => coach(l, (n) => setLines(n, null))}
              >
                Best lines
              </button>
              <span className="fx-muted">
                {club.lines
                  ? "Saved lines. Choose Best lines to adjust automatically as players return."
                  : "Automatic lines. Edit a spot to save your own lineup."}
                {promisesNow(l).length > 0 && " Best lines keeps your promises."}
              </span>
            </div>
            <Promised l={l} />
            <SittingOut l={l} club={club} />
            <Goalies l={l} edit={edit} lines={lines} />
            <Grid cols="minmax(0,1fr) 21.5rem">
              <LineEditor
                lines={lines}
                players={fit.map(sheet)}
                onChange={(x) => coach(l, (n) => setLines(n, x))}
                onPoint={setSeen}
                picture={(id) => <Badge l={l} p={l.players[id]} size="big" />}
              />
              <Spotlight l={l} p={l.players[seen] ?? l.players[lines.forwards[0][1]]} />
            </Grid>
          </>
        ) : (
          <Empty>{short} Call someone up to set lines, or ask the assistant.</Empty>
        ))}
      {tab === "Ice time" &&
        (lines ? (
          <>
            <Promised l={l} />
            <IceTime l={l} lines={lines} edit={edit} />
          </>
        ) : (
          <Empty>{short} Call someone up to share the ice time, or ask the assistant.</Empty>
        ))}
      {tab === "Tactics" && (
        <Grid cols="minmax(0,1fr) minmax(0,1.25fr)">
          <Panel title="Team tactics">
            <div className="fx-fill fx-tactics">
              <p className="fx-muted">
                These go to the simulation engine at the start of every game. You can change them
                from the bench during a game.
              </p>
              {farm && (
                <p>
                  <button
                    aria-pressed={!mainOf(l).affiliate.benches[l.user]?.tactics}
                    onClick={() => act(followTactics, "The affiliate plays like the NHL club.")}
                  >
                    Same as the NHL club
                  </button>{" "}
                  <span className="fx-muted">
                    Players who are called up already know the system. Change anything below to give
                    the affiliate its own.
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
        <Grid cols="minmax(0,1fr) 21.5rem">
          <Panel label="Instructions">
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
  edit: (f: (c: Club) => void) => void;
}) {
  const club = clubOf(l, l.user),
    game = nextUserGame(l);
  const start = game && startFor(l, club, game, lines.goalies);
  const other = start && lines.goalies.find((id) => id !== start.id);
  const usual = usualWorkload(l, lines.goalies);
  return (
    <div className="fx-actions">
      <Pick
        label="Games for the first goalie"
        value={String(club.workload ?? "auto")}
        list={["auto", ...workloads.map(String), "own"]}
        names={{ auto: `Assistant decides (${usual})`, own: "Always the first in my lines" }}
        onChange={(v) =>
          edit((c) => {
            if (v === "auto") delete c.workload;
            else c.workload = v === "own" ? v : (Number(v) as Workload);
          })
        }
      />
      {start && other && (
        <>
          <span>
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
    <ul className="fx-vows" aria-label="What you promised">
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
