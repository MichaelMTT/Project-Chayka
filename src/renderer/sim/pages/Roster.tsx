import { useMemo, useState } from "react";
import { affiliateLineup, affiliateTable, setAffiliateLines } from "../franchise/affiliate.mts";
import type { Lines, PlayerSheet } from "../engine/contract.mts";
import {
  ageOf,
  clubName,
  clubOf,
  available,
  healthy,
  overall,
  roster,
  shortDate,
} from "../franchise/core.mts";
import { abilities, tierNames } from "../franchise/abilities.mts";
import { GOALIE_KNOWN, goalieKind, JUDGED, kinds, outlooks, trend } from "../franchise/growth.mts";
import { projections } from "../franchise/projections.mts";
import { moraleOf } from "../franchise/morale.mts";
import { lastDay, promisesNow, promiseState, promiseText } from "../franchise/promises.mts";
import { startFor, usualWorkload, workloads } from "../franchise/goalies.mts";
import { shortText } from "../franchise/assistant.mts";
import { repairLines, setLines, sittingOut } from "../franchise/lines.mts";
import { callUp, needsWaivers, payroll, sendDown } from "../franchise/market.mts";
import { IceTime } from "./IceTime";
import { Leaders } from "./Leaders";
import { RecallAdvice, recallKey } from "./RecallAdvice";
import { RosterPlan } from "./RosterPlan";
import { coaching, nextUserGame } from "../franchise/season.mts";
import {
  focuses,
  type Club,
  type Focus,
  type League,
  type Player,
  type Workload,
} from "../franchise/types.mts";
import { InstructionTable, MatchupForm, TacticsForm } from "../match/Coach";
import {
  basicCols,
  clubCol,
  Name,
  goalieCols,
  nameCol,
  potentialCol,
  skaterCols,
} from "../ui/bits";
import { Badge, Spotlight } from "../ui/PlayerCard";
import { Grid, Panel, Top } from "../ui/Layout";
import { Sure } from "../ui/Sure";
import { Injuries } from "../ui/Medical";
import { LineEditor } from "../ui/LineEditor";
import { PeakTable } from "../ui/Peaks";
import { Plans } from "../ui/Plans";
import { Crest, Empty, Pick, Rating, Tabs } from "../ui/parts";
import { PositionTable, PositionPick, usePosition } from "../ui/PositionTable";
import { atPosition } from "../franchise/positions.mts";
import { heightText, sizeOf } from "../franchise/size.mts";
import { act, keep, useFranchise, useTab } from "../ui/store";
import { Table, type Col } from "../ui/Table";

const tabs = [
  "Players",
  "Leaders",
  "Lines",
  "Ice time",
  "Tactics",
  "Instructions",
  "Affiliate",
  "Development",
  "Injuries",
] as const;
const sheet = (p: Player): PlayerSheet => ({
  id: p.id,
  name: p.name,
  number: p.number,
  position: p.position,
  shoots: p.shoots,
  ratings: p.ratings,
});
function Affiliate({ l }: { l: League }) {
  const [editing, setEditing] = useState(false);
  const table = affiliateTable(l);
  const record = table.find((r) => r.clubId === l.user)!;
  const { players, lines, missing } = affiliateLineup(l, l.user);
  const signed = players.filter((p) => l.players[p.id]);
  const dressed = [...lines.forwards.flat(), ...lines.defence.flat(), ...lines.goalies];
  const fill = dressed.filter((id) => !l.players[id]).length;
  return (
    <>
      <div className="fx-actions">
        <button onClick={() => setEditing(!editing)}>
          {editing ? "Affiliate roster" : "Edit affiliate lines"}
        </button>
        {editing && <button onClick={() => act((n) => setAffiliateLines(n))}>Best lines</button>}
        <span>
          <b>
            {[record.w, record.l, ...(record.t === undefined ? [] : [record.t]), record.otl].join(
              "-",
            )}
          </b>
          , {record.pts} points
        </span>
        <span className="fx-muted">
          {signed.length} available
          {fill > 0 && `, ${fill} ${fill === 1 ? "tryout" : "tryouts"} dressed`}
        </span>
      </div>
      {missing && (
        <p className="fx-muted">
          A player is unavailable. Best lines are in use until you edit them or the player returns.
        </p>
      )}
      {editing ? (
        <Grid cols="minmax(0,1fr)">
          <LineEditor
            lines={lines}
            players={players.map(sheet)}
            onChange={(x) => act((n) => setAffiliateLines(n, x))}
          />
        </Grid>
      ) : (
        <Players l={l} list={roster(l, l.user, "minors")} minors />
      )}
    </>
  );
}
export function Roster({ l }: { l: League }) {
  const [tab, setTab] = useTab("Roster", tabs);
  const [asking, setAsking] = useState(false);
  const [seen, setSeen] = useState("");
  const club = clubOf(l, l.user);
  const own = useMemo(() => roster(l, l.user), [l]);
  const edit = (f: (c: typeof club, n: League) => void) =>
    act((x) => {
      const n = structuredClone(x);
      f(clubOf(n, n.user), n);
      return n;
    });
  const { lines } = repairLines(l, club);
  const fit = own.filter((p) => available(l, p));
  // Players out for a week or more do not count against the limit. Home leaves them out too.
  const { count } = payroll(l, l.user);
  const short = shortText(l) || "You need 18 skaters and 2 goalies who can play.";
  const names = (id: string) => l.players[id]?.name.split(" ").slice(1).join(" ") ?? "";
  const next = nextUserGame(l);
  const foe = next && clubOf(l, next.home === l.user ? next.away : next.home);
  return (
    <main className="work fx-page">
      <Top
        title="Roster"
        note={`${count} of ${l.config.roster} players${own.length > count ? `, ${own.length - count} more hurt or on waivers` : ""}`}
        tabs={<Tabs label="Roster" list={tabs} value={tab} onChange={setTab} />}
      >
        <button aria-expanded={asking} onClick={() => setAsking(!asking)}>
          Ask the assistant
        </button>
      </Top>
      {asking && <RosterPlan l={l} close={() => setAsking(false)} />}
      {tab === "Players" && <Players l={l} list={own} />}
      {tab === "Leaders" && <Leaders l={l} />}
      {tab === "Affiliate" && <Affiliate l={l} />}
      {tab === "Lines" &&
        (lines ? (
          <>
            <div className="fx-actions">
              <button
                aria-pressed={club.lines === null}
                onClick={() => act((n) => setLines(n, null))}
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
                onChange={(x) => act((n) => setLines(n, x))}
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
      {tab === "Development" && <Development l={l} />}
      {tab === "Injuries" && <Injuries l={l} />}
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
function Players({ l, list, minors }: { l: League; list: Player[]; minors?: boolean }) {
  const scope = minors ? "Affiliate" : "Roster";
  const pos = usePosition(scope);
  const view = "Ratings:" + scope;
  const ratingsView = useFranchise((s) => s.tab[view] === "yes");
  const kind = ratingsView ? "Ratings" : pos.value === "G" ? "Goalies" : "Skaters";
  type Row = { p: Player; s: League["stats"][string] | undefined };
  const rows: Row[] = list.map((p) => ({
    p,
    s: (minors ? l.affiliate?.stats : l.stats)?.[p.id],
  }));
  const move: Col<Row> = {
    key: "move",
    label: "",
    value: () => null,
    show: ({ p }) =>
      minors ? (
        <span className="fx-recall">
          <button aria-label={`Ask staff about ${p.name}`} onClick={() => keep(recallKey, p.id)}>
            Ask
          </button>
          <button onClick={() => act((x) => callUp(x, p.id), `${p.name} recalled.`)}>
            Call up
          </button>
        </span>
      ) : l.waivers.some((w) => w.playerId === p.id) ? (
        <span className="fx-muted">On waivers</span>
      ) : (
        <Sure
          disabled={!healthy(l, p)}
          title={needsWaivers(l, p) ? "Has to clear waivers" : "Does not need waivers"}
          when={needsWaivers(l, p)}
          ask={`${p.name} has to clear waivers. Another club may claim them.`}
          yes="Send down"
          run={() =>
            act(
              (x) => sendDown(x, p.id),
              needsWaivers(l, p)
                ? `${p.name} is on waivers until tomorrow.`
                : `${p.name} sent to the affiliate.`,
            )
          }
        >
          Send down
        </Sure>
      ),
  };
  const ratings: Col<Row>[] = (
    [
      "skating",
      "shooting",
      "passing",
      "puck",
      "defence",
      "physical",
      "faceoffs",
      "goaltending",
    ] as const
  ).map((k) => ({
    key: k,
    label: {
      skating: "SKA",
      shooting: "SHO",
      passing: "PAS",
      puck: "PUC",
      defence: "DEF",
      physical: "PHY",
      faceoffs: "FO",
      goaltending: "GOA",
    }[k],
    title: k,
    value: (r) => r.p.ratings[k],
    show: (r) => <Rating v={r.p.ratings[k]} />,
  }));
  const about = (p: Player) => (sizeOf(l, p).estimated ? "~" : "");
  const size: Col<Row>[] = [
    {
      key: "height",
      label: "HT",
      title: "Height. ~ means estimated",
      value: (r) => sizeOf(l, r.p).height,
      show: (r) => about(r.p) + heightText(sizeOf(l, r.p).height),
    },
    {
      key: "weight",
      label: "WT",
      title: "Weight in pounds. ~ means estimated",
      value: (r) => sizeOf(l, r.p).weight,
      show: (r) => about(r.p) + sizeOf(l, r.p).weight,
    },
  ];
  const shown = rows.filter(
    (r) => atPosition(r.p, pos.value) && (kind !== "Skaters" || r.p.position !== "G"),
  );
  const asked = useFranchise((s) => (minors ? s.tab[recallKey] : ""));
  return (
    <div className="fx-fill">
      {list.some((p) => p.id === asked) && <RecallAdvice l={l} id={asked} />}
      <div className="fx-actions">
        <Tabs
          label="Player columns"
          list={["Skaters", "Goalies", "Ratings"] as const}
          value={kind}
          onChange={(next) => {
            keep(view, next === "Ratings" ? "yes" : "no");
            if (next === "Goalies") pos.onChange("G");
            if (next === "Skaters" && pos.value === "G") pos.onChange("All");
          }}
        />
        <PositionPick {...pos} skaters={kind === "Skaters"} />
        <span aria-live="polite">
          {shown.length} {shown.length === 1 ? "player" : "players"}
        </span>
      </div>
      <Table<Row>
        key={kind}
        label="Players"
        tight
        rows={shown}
        empty="No players at this position."
        id={(r) => r.p.id}
        sort={{ key: "ovr", dir: -1 }}
        cols={[
          { key: "no", label: "#", value: (r: Row) => r.p.number },
          nameCol<Row>(l),
          ...basicCols<Row>(l),
          ...(kind === "Ratings"
            ? [
                // A goalie is not judged by shots or faceoffs.
                ...ratings.filter(
                  (c) => pos.value !== "G" || ["goaltending", "skating", "puck"].includes(c.key),
                ),
                {
                  key: "gifts",
                  label: "Abilities",
                  text: true,
                  value: (r: Row) =>
                    r.p.abilities
                      ?.map((a) => `${abilities[a.key].name} (${tierNames[a.tier].toLowerCase()})`)
                      .join(", ") ?? "",
                },
              ]
            : [
                ...size,
                {
                  key: "mood",
                  label: "Morale",
                  title: "0 to 100",
                  value: (r: Row) => moraleOf(r.p),
                },
                // Contracts and Analytics have the rest, so a row fits beside the card.
                ...(kind === "Goalies"
                  ? goalieCols<Row>().filter((c) => !["sa", "ga", "hd"].includes(c.key))
                  : skaterCols<Row>().filter((c) => !["sp", "xg", "drawn", "pim"].includes(c.key))),
              ]),
          move,
        ].sort((a, b) => Number(b.key === "name") - Number(a.key === "name"))}
      />
    </div>
  );
}
const shows = ["This season", "History", "Plans"] as const;
function Development({ l }: { l: League }) {
  const [show, setShow] = useState<(typeof shows)[number]>("This season");
  const pick = <Pick label="Show" value={show} list={shows} onChange={setShow} />;
  if (show === "Plans")
    return (
      <>
        <div className="fx-actions">{pick}</div>
        <Plans l={l} />
      </>
    );
  const list = Object.values(l.players).filter(
    (p) => p.clubId === l.user && ["club", "minors", "rights"].includes(p.status),
  );
  const kindIn = kinds(l),
    project = projections(l),
    why = outlooks(l, (p) => {
      const { learns, middle } = project(p);
      return { learns, peak: middle };
    });
  type Row = { p: Player };
  if (show === "History")
    return (
      <>
        <div className="fx-actions">
          {pick}
          <span className="fx-muted">
            The potential your staff expected at each training camp. It stays as it was written, so
            you can see how it held up. Point at one for the overall and what they saw the season
            before, or open the player for the full list.
            {!l.scouting.peaks && " The first ones come at the next camp."}
          </span>
        </div>
        <PeakTable l={l} list={list} />
      </>
    );
  return (
    <>
      <div className="fx-actions">{pick}</div>
      <p className="fx-muted">
        Players develop five times a year: January 1, March 1, the end of the season, June 20 and
        training camp, which counts most. Skater coaching {Math.round(coaching(l, l.user, false))},
        goalie coaching {Math.round(coaching(l, l.user, true))}. Focus moves a skater's growth
        toward one skill. Staff review their projections at camp. Through age {JUDGED}, point at the
        Camp column to see what may move a player's potential.
      </p>
      <PositionTable<Row>
        label="Development"
        rows={list.map((p) => ({ p }))}
        id={(r) => r.p.id}
        sort={{ key: "pot", dir: -1 }}
        cols={[
          nameCol(l),
          ...basicCols<Row>(l),
          potentialCol(l),
          {
            key: "gain",
            label: "Gain",
            title: "How far the middle of the projection is above the overall now",
            value: (r) => Math.round(Math.max(0, project(r.p).middle - overall(r.p))),
          },
          {
            key: "camp",
            label: "Camp",
            title: `Where your staff expect potential to go at the next camp, through age ${JUDGED}.`,
            text: true,
            value: (r) => (ageOf(l, r.p) > JUDGED ? "—" : trend(r.p, why(r.p))),
            show: (r) => {
              if (ageOf(l, r.p) > JUDGED) return "—";
              const reasons = why(r.p);
              return (
                <span title={reasons.map((x) => x.text).join(", ") || undefined}>
                  {trend(r.p, reasons)}
                </span>
              );
            },
          },
          {
            key: "since",
            label: "Change",
            title: "Change in overall since the season began",
            value: (r) => (r.p.growth.length ? overall(r.p) - r.p.growth.at(-1)!.overall : null),
            show: (r) =>
              r.p.growth.length
                ? (overall(r.p) > r.p.growth.at(-1)!.overall ? "+" : "") +
                  (overall(r.p) - r.p.growth.at(-1)!.overall)
                : "—",
          },
          {
            key: "where",
            label: "Status",
            text: true,
            value: (r) =>
              ({ club: "Roster", minors: "Affiliate", rights: "Unsigned" })[r.p.status as "club"],
          },
          {
            key: "type",
            label: "Type",
            title:
              "What a skater is best at, which decides the skills that grow most. For goalies from 23 on: late, streaky or steady.",
            text: true,
            value: (r) =>
              kindIn(r.p) ??
              (r.p.position === "G" && ageOf(l, r.p) >= GOALIE_KNOWN ? goalieKind(r.p) : "—"),
          },
          {
            key: "focus",
            label: "Focus",
            text: true,
            value: (r) => r.p.focus,
            show: (r) =>
              r.p.position === "G" ? (
                "—"
              ) : (
                <select
                  aria-label={`Focus for ${r.p.name}`}
                  value={r.p.focus}
                  onChange={(e) => {
                    const focus = e.target.value as Focus;
                    act((x) => ({
                      ...x,
                      players: { ...x.players, [r.p.id]: { ...x.players[r.p.id], focus } },
                    }));
                  }}
                >
                  {focuses
                    .filter((f) => f !== "Goaltending")
                    .map((f) => (
                      <option key={f}>{f}</option>
                    ))}
                </select>
              ),
          },
        ]}
      />
    </>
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
