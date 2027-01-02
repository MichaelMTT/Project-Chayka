import { openingPlan } from "../franchise/contractAdvice.mts";
import { calendarGames, isExhibition } from "../franchise/preseason.mts";
import { affiliateToday } from "../franchise/affiliate.mts";
import { SeriesResult } from "../ui/SeriesResult";
import { type CSSProperties, type ReactNode, useMemo, useState } from "react";
import {
  clubName,
  clubOf,
  available,
  money,
  averageOverall,
  overall,
  expiringContracts,
  roster,
  shortDate,
} from "../franchise/core.mts";
import { staffAdvisory } from "../franchise/briefing.mts";
import { payroll } from "../franchise/market.mts";
import { officeOf } from "../franchise/office.mts";
import {
  conferenceOf,
  points,
  recordText,
  savePct,
  standings,
  threes,
} from "../franchise/records.mts";
import { blocker, nextUserGame, linesNow, stageOf, userGame } from "../franchise/season.mts";
import { alive, nameOf, seriesText, stageNow } from "../franchise/events.mts";
import { backText } from "../franchise/medical.mts";
import type { Game, League, Player, SeasonLine } from "../franchise/types.mts";
import { ClubCell } from "../ui/bits";
import { PlayerList, Portrait } from "../ui/PlayerCard";
import { Grid, Panel } from "../ui/Layout";
import { Lottery, useLottery } from "../ui/Lottery";
import { StageHero, StagePanel, Summer } from "../ui/SeasonStage";
import { Crest, Empty, Tabs } from "../ui/parts";
import {
  go,
  moveOn,
  openClub,
  openPage,
  openScoutCandidates,
  openGame,
  openPlayer,
  useFranchise,
  watchGame,
} from "../ui/store";
import { Fit } from "../ui/Fit";
import { Stakes } from "../ui/Stakes";
import { AffiliateHome } from "./AffiliateHome";
import { HomeInbox } from "./Inbox";
import { RaceList } from "./Awards";
import { Matchup } from "./Preview";
import { ScenarioStatus } from "./Scenarios";
import { finishText, otherColumns, outcome } from "../franchise/eras.mts";

/** With extra staff rows, let the existing panel scroll instead of hiding injury links. */
function TeamDetails({ extra, children }: { extra: boolean; children: ReactNode }) {
  return extra ? <>{children}</> : <Fit parts=".fx-facts > div, h3, li">{children}</Fit>;
}

export function Home({ l }: { l: League }) {
  return l.level ? <AffiliateHome l={l} /> : <MainHome l={l} />;
}
function MainHome({ l }: { l: League }) {
  const { busy } = useFranchise();
  const stage = stageNow(l),
    { picks, seen, show } = useLottery(l);
  // The draw stays open after its last pick, until the user continues.
  const [watching, setWatching] = useState(
    () => !!picks && seen < picks.length && !l.draft?.made.length,
  );
  const [drawn, setDrawn] = useState(l.draft);
  if (!!drawn !== !!l.draft) {
    setDrawn(l.draft);
    setWatching(!!picks && seen < picks.length && !l.draft?.made.length);
  }
  const game = nextUserGame(l),
    today = userGame(l),
    stop = blocker(l);
  const mine = l.schedule.filter((g) => [g.home, g.away].includes(l.user));
  const own = clubOf(l, l.user);
  const cap = payroll(l, l.user);
  const plan = useMemo(() => openingPlan(l), [l]);
  const staff = staffAdvisory(l);
  const notices = [];
  if (!staff.scouts.length)
    notices.push({ label: "Find scouts", value: "None active", open: openScoutCandidates });
  if (staff.ending.length)
    notices.push({
      label: "Staff expiring",
      value: `${staff.ending.length} \u00b7 ${shortDate(staff.lastDay)}`,
      open: () => openPage("Front office", "Staff"),
    });
  // Between seasons and after the last game there is no opponent to show.
  const quiet =
    stage === "Draft" ||
    stage === "Free agency" ||
    (stage === "Playoffs" && !game && (!alive(l, l.user) || !today));
  const shown = quiet ? undefined : (game ?? mine.at(-1));
  const series = shown?.series && l.series.find((s) => s.id === shown.series);
  const stats = stage === "Camp" && l.preseason ? l.preseason.stats : linesNow(l, l.user);
  const mineOut = roster(l, l.user).filter((p) => !available(l, p));
  const top = Object.entries(stats)
    .map(([id, s]) => ({ p: l.players[id], s }))
    .filter((x) => x.p?.clubId === l.user);
  const skaters = top
    .filter((x) => x.p.position !== "G")
    .sort((a, b) => points(b.s) - points(a.s))
    .slice(0, 5);
  const goalies = top
    .filter((x) => x.p.position === "G")
    .sort((a, b) => b.s.gp - a.s.gp)
    .slice(0, 2);
  const best = roster(l, l.user)
    .sort((a, b) => overall(b) - overall(a))
    .slice(0, 5);
  if (watching && picks)
    return <Lottery l={l} picks={picks} seen={seen} show={show} done={() => setWatching(false)} />;
  const panel = <StagePanel l={l} stage={stage} picks={picks} />;
  return (
    <main className="work fx-page fx-home">
      <h1 className="sr-only">{clubName(own)}</h1>
      {stop && stage !== "Draft" && (
        <p className="fx-alert" role="alert">
          {stop.page === "Contracts" && <strong>Required to advance. </strong>}
          {stop.text}
        </p>
      )}
      {plan && (
        <p className="fx-alert" aria-label="Opening payroll estimate">
          <strong>Projected opening payroll {money(plan.projected)}</strong> at current assignments,{" "}
          {money(plan.gap)} below the {money(plan.floor)} floor. Cap {money(plan.ceiling)}.{" "}
          {plan.player ? (
            <>
              Check contract advice before July. Terms are uncertain.
              <button onClick={() => openPlayer(plan.player.id)}>
                {plan.action} · {plan.player.name}
              </button>
            </>
          ) : (
            <>
              Review recalls or replacements.
              <button
                onClick={() =>
                  plan.crowded
                    ? openPage("Contracts", "Payroll")
                    : openPage("Free agents", "Available")
                }
              >
                {plan.action}
              </button>
            </>
          )}
        </p>
      )}
      <div className="fx-summary-links" role="group" aria-label="Team overview">
        <button id="cap-link" onClick={() => openPage("Contracts", "Payroll")}>
          Cap space <b>{money(cap.space)}</b>
        </button>
        <button id="roster-link" onClick={() => openPage("Roster", "Players")}>
          Roster{" "}
          <b>
            {cap.count}/{l.config.roster}
          </b>
        </button>
        <button id="expiry-link" onClick={() => openPage("Contracts", "Extensions")}>
          Expiring contracts <b>{expiringContracts(l, l.user)}</b>
        </button>
        <button id="health-link" onClick={() => openPage("Roster", "Injuries")}>
          Unavailable <b>{mineOut.length}</b>
        </button>
        {notices.map(({ label, value, open }) => (
          <button key={label} onClick={open}>
            {label} <b>{value}</b>
          </button>
        ))}
        <button id="owner-link" onClick={() => openPage("Front office", "Owner")}>
          Owner trust <b>{officeOf(l).trust}/100</b>
        </button>
      </div>
      <SeriesResult l={l} />
      <ScenarioStatus l={l} />
      <Grid className="fx-home-grid" rows="minmax(0,var(--hero)) auto minmax(0,1fr)">
        {quiet && (
          <StageHero
            l={l}
            stage={stage}
            again={
              picks
                ? () => {
                    show(0);
                    setWatching(true);
                  }
                : undefined
            }
          />
        )}
        {shown && (
          <Matchup l={l} g={shown} faces>
            <strong>
              {today ? (
                "Tonight"
              ) : shown.result ? (
                <button
                  className="fx-score"
                  aria-label={`${shown.result.score[1]} to ${shown.result.score[0]}. Open the report`}
                  onClick={() => openGame(shown.id)}
                >
                  {shown.result.score[1]}–{shown.result.score[0]}
                </button>
              ) : (
                shortDate(shown.date)
              )}
            </strong>
            <span>
              {!shown.series && shown === mine[0] ? "Season opener" : stageOf(l, shown)}
              {series && (series.wins[0] || series.wins[1])
                ? ", " + seriesText(series, nameOf(l))
                : ""}
            </span>
            {today ? (
              <>
                <button
                  className="primary"
                  disabled={!!busy || !!stop}
                  onClick={() => void watchGame(today)}
                >
                  Watch game
                </button>
                <button disabled={!!busy || !!stop} onClick={() => void moveOn("day")}>
                  {affiliateToday(l) ? "Simulate both games" : "Simulate today"}
                </button>
              </>
            ) : (
              game && (
                <button
                  id="home-set-lines"
                  disabled={!!busy}
                  onClick={() => openPage("Coaching", "Lines", "NHL")}
                >
                  Set lines
                </button>
              )
            )}
            {!shown.result && !today && <button onClick={() => openGame(shown.id)}>Preview</button>}
          </Matchup>
        )}
        {quiet ? (
          <Summer l={l} />
        ) : (
          <div className="fx-ahead">
            <Stakes l={l} />
            <Strip l={l} />
          </div>
        )}
        {["Camp", "Playoffs", "Draft", "Free agency"].includes(stage) ? (
          panel
        ) : (
          <ConferenceTable l={l} />
        )}
        <HomeInbox l={l} stopped={!!stop} />
        {stage === "Deadline" && panel}
        <Leaders l={l} stats={stats} own={[...skaters, ...goalies]} best={best} />
        <Panel
          className="fx-home-club"
          title="Team"
          more={
            <>
              <button onClick={() => go("Front office", "Finances")}>Finances</button>
              <button onClick={() => go("Front office", "Owner")}>Owner</button>
            </>
          }
        >
          <TeamDetails extra={notices.length > 0}>
            <dl className="fx-facts">
              {notices.map(({ label, value, open }) => (
                <div key={label}>
                  <dt>
                    <button className="fx-name" onClick={open}>
                      {label}
                    </button>
                  </dt>
                  <dd>{value}</dd>
                </div>
              ))}
              <div>
                <dt>
                  <button
                    className="fx-name"
                    id="home-summary-0"
                    onClick={() => openPage("Contracts", "Payroll")}
                  >
                    Cap space
                  </button>
                </dt>
                <dd data-bad={cap.space < 0 || undefined}>{money(cap.space)}</dd>
              </div>
              <div>
                <dt>
                  <button
                    className="fx-name"
                    id="home-summary-1"
                    onClick={() => openPage("Roster", "Players")}
                  >
                    Roster
                  </button>
                </dt>
                <dd>
                  {cap.count} of {l.config.roster}
                </dd>
              </div>
              <div>
                <dt>Average overall</dt>
                <dd>{averageOverall(l, l.user).toFixed(1)}</dd>
              </div>
              <div>
                <dt>
                  <button
                    className="fx-name"
                    id="home-summary-2"
                    onClick={() => openPage("Contracts", "Extensions")}
                  >
                    Expiring contracts
                  </button>
                </dt>
                <dd>{expiringContracts(l, l.user)}</dd>
              </div>
              <div>
                <dt>
                  <button
                    className="fx-name"
                    id="home-summary-3"
                    onClick={() => openPage("Front office", "Owner")}
                  >
                    Owner trust
                  </button>
                </dt>
                <dd>{officeOf(l).trust} of 100</dd>
              </div>
            </dl>
            <h3>
              <button className="fx-name" onClick={() => openPage("Roster", "Injuries")}>
                Unavailable{" "}
                {mineOut.length > 0 && <span className="fx-count">{mineOut.length}</span>}
              </button>
            </h3>
            {mineOut.length ? (
              <PlayerList
                l={l}
                list={mineOut}
                about={(p) =>
                  p.injury
                    ? `${p.injury.description}, back ${backText(l, p)}`
                    : p.suspension
                      ? `Suspended, ${p.suspension.games} left`
                      : "On waivers"
                }
              />
            ) : (
              <Empty>Everyone can play.</Empty>
            )}
          </TeamDetails>
        </Panel>
      </Grid>
    </main>
  );
}
/** The last games and the next ones */
export function Strip({ l }: { l: League }) {
  const table = useMemo(() => standings(l), [l]),
    today = userGame(l);
  const mine = calendarGames(l).filter((g) => [g.home, g.away].includes(l.user));
  const next = mine.findIndex((g) => !g.result),
    at = next < 0 ? mine.length : next;
  const strip = mine.slice(Math.max(0, at - 4), at + 5);
  return (
    <div className="fx-strip" aria-label="Schedule">
      {strip.map((g) => {
        const home = g.home === l.user,
          foe = home ? g.away : g.home;
        const r = g.result;
        const [us, them] = r ? (home ? r.score : [r.score[1], r.score[0]]) : [0, 0];
        const mark = r ? outcome(l.config, us, them, r.finish) : "";
        return (
          <button
            key={g.id}
            id={"home-game-" + g.id}
            aria-label={[
              shortDate(g.date),
              home ? "vs" : "at",
              clubName(clubOf(l, foe)),
              r ? mark + " " + us + "–" + them : "Preview",
            ].join(" ")}
            onClick={() => openGame(g.id)}
            data-now={g === today || undefined}
          >
            <time>{shortDate(g.date)}</time>
            <span>
              <Crest club={clubOf(l, foe)} size={30} /> {home ? "vs" : "at"} {clubOf(l, foe).short}
            </span>
            <strong data-outcome={mark}>
              {r
                ? `${mark} ${us}–${them}`
                : isExhibition(g)
                  ? "Preseason"
                  : recordText(table.find((x) => x.clubId === foe)!)}
            </strong>
          </button>
        );
      })}
    </div>
  );
}
/** The user's part of the conference */
export function ConferenceTable({ l }: { l: League }) {
  const own = clubOf(l, l.user),
    conference = conferenceOf(l, own.conference);
  const place = Math.max(
    0,
    Math.min(conference.length - 8, conference.findIndex((r) => r.clubId === l.user) - 3),
  );
  return (
    <Panel
      className="fx-home-table"
      title={own.conference}
      more={<button onClick={() => go("League", "Standings")}>Standings</button>}
    >
      <Fit parts="tbody > tr" keep="[data-mine]">
        <table className="fx-table">
          <thead>
            <tr>
              <th>Team</th>
              <th>GP</th>
              <th>W</th>
              <th>L</th>
              {otherColumns(l.config).map((c) => (
                <th key={c.key}>{c.label}</th>
              ))}
              <th>PTS</th>
            </tr>
          </thead>
          <tbody>
            {conference.slice(place, place + 8).map((r, i) => (
              <tr key={r.clubId} data-mine={r.clubId === l.user || undefined}>
                <td>
                  <span className="fx-rank">{place + i + 1}</span>
                  <button
                    id={"home-team-" + r.clubId}
                    className="fx-name"
                    aria-label={"Open " + clubName(clubOf(l, r.clubId))}
                    onClick={() => openClub(r.clubId)}
                  >
                    <ClubCell l={l} id={r.clubId} />
                  </button>
                </td>
                <td>{r.gp}</td>
                <td>{r.w}</td>
                <td>{r.l}</td>
                {otherColumns(l.config).map((c) => (
                  <td key={c.key}>{r[c.key] ?? 0}</td>
                ))}
                <td>
                  <b>{r.pts}</b>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Fit>
    </Panel>
  );
}
/** The club's leading scorer, with a photo when there is one */
function Star({ l, p, s }: { l: League; p: Player; s: SeasonLine }) {
  return (
    <button
      className="fx-star"
      style={{ "--spot": p.clubId ? clubOf(l, p.clubId).field : "#34343a" } as CSSProperties}
      onClick={() => openPlayer(p.id)}
    >
      <Portrait l={l} p={p} size={150} />
      <span>
        <strong>{p.name}</strong>
        <span>
          <b>{s.g}</b> goals <b>{s.a}</b> assists <b>{points(s)}</b> points
        </span>
      </span>
    </button>
  );
}
/** Who leads the club and the league */
export function Leaders({
  l,
  stats,
  own,
  best,
}: {
  l: League;
  stats: Record<string, SeasonLine>;
  own: { p: Player; s: SeasonLine }[];
  best: Player[];
}) {
  const [by, setBy] = useState<"Awards" | "Club" | "Points" | "Goals">(
    l.phase === "Regular season" && Object.keys(stats).length ? "Awards" : "Club",
  );
  const camp = !l.level && l.phase === "Training camp" && l.preseason;
  const value = by === "Goals" ? (s: SeasonLine) => s.g : points;
  const list =
    by === "Club"
      ? own.map((x) => x.p)
      : Object.entries(stats)
          .filter(([id, s]) => l.players[id] && s.gp)
          .sort(([a, x], [b, y]) => value(y) - value(x) || x.gp - y.gp || (a < b ? -1 : 1))
          .slice(0, 7)
          .map(([id]) => l.players[id]);
  const top = list[0];
  return (
    <Panel
      title={
        camp
          ? Object.keys(stats).length
            ? "Preseason leaders"
            : "Camp ratings"
          : by === "Awards"
            ? "Awards race"
            : "Leaders"
      }
      more={
        <button
          onClick={() => (by === "Awards" ? go("League", "Awards") : go("Statistics", "Leaders"))}
        >
          {by === "Awards" ? "All races" : "Statistics"}
        </button>
      }
    >
      <div className="fx-fill fx-leaders">
        <Tabs
          label="Leaders"
          list={
            camp
              ? (["Club", "Points", "Goals"] as const)
              : (["Awards", "Club", "Points", "Goals"] as const)
          }
          names={{ Club: clubOf(l, l.user).short }}
          value={by}
          onChange={setBy}
        />
        {by === "Awards" ? (
          <RaceList l={l} />
        ) : top ? (
          <>
            <Star l={l} p={top} s={stats[top.id]} />
            <PlayerList
              fit
              l={l}
              list={list.slice(1)}
              note={(p) => (p.position === "G" ? threes(savePct(stats[p.id])) : value(stats[p.id]))}
            />
          </>
        ) : by === "Club" ? (
          <PlayerList l={l} list={best} fit />
        ) : (
          <Empty>No games played yet.</Empty>
        )}
      </div>
    </Panel>
  );
}
