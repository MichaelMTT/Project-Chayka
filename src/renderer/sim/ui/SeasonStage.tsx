import { offersForClub } from "../franchise/agenda.mts";
import type { CSSProperties, ReactNode } from "react";
import {
  clubName,
  clubOf,
  daysBetween,
  money,
  overall,
  roster,
  shortDate,
} from "../franchise/core.mts";
import { regularOpener } from "../franchise/preseason.mts";
import { seasonDates } from "../franchise/create.mts";
import {
  alive,
  daysText,
  nameOf,
  needed,
  picksNow,
  seriesOf,
  seriesText,
  seriesView,
  summer,
  type LotteryPick,
  type Stage,
} from "../franchise/events.mts";
import { payroll } from "../franchise/market.mts";
import { isRestricted } from "../franchise/restricted.mts";
import { onClock, turns } from "../franchise/scouting.mts";
import { evenly } from "../franchise/scoutViews.mts";
import { roundName } from "../franchise/season.mts";
import { theClub } from "../franchise/stakes.mts";
import { trophyWon, wonTitle, type Trophy } from "../franchise/trophies.mts";
import type { League } from "../franchise/types.mts";
import { ClubCell } from "./bits";
import { TrophyArt } from "./Trophy";
import { Panel } from "./Layout";
import { LotteryOdds, LotteryOrder } from "./Lottery";
import { Crest, Empty } from "./parts";
import { PlayerList } from "./PlayerCard";
import { celebrate, go, moveOn, openSeries, useFranchise, type Page } from "./store";

const Facts = ({ rows }: { rows: [string, ReactNode, boolean?][] }) => (
  <dl className="fx-facts">
    {rows.map(([name, value, bad]) => (
      <div key={name}>
        <dt>{name}</dt>
        <dd data-bad={bad || undefined}>{value}</dd>
      </div>
    ))}
  </dl>
);
const ending = (l: League) =>
  roster(l, l.user)
    .filter((p) => p.contract?.years === 1 && !p.contract.next)
    .sort((a, b) => overall(b) - overall(a) || evenly(a.id, b.id));
/** Home when the club has no game to look forward to: what is going on, and the next step */
export function StageHero({ l, stage, again }: { l: League; stage: Stage; again?: () => void }) {
  const { busy } = useFranchise();
  const own = clubOf(l, l.user),
    d = seasonDates(l.season),
    name = nameOf(l);
  const step = (label: string, run: () => void, first = true) => (
    <button className={first ? "primary" : ""} disabled={!!busy} onClick={run}>
      {label}
    </button>
  );
  let title = "",
    text = "",
    trophy: Trophy | null = null,
    buttons: ReactNode = null;
  if (stage === "Playoffs") {
    const s = seriesOf(l, l.user),
      round = roundName(l, Math.max(...l.series.map((x) => x.round)));
    title = `Playoffs, ${round.toLowerCase()}`;
    if (alive(l, l.user)) {
      if (s?.winner) {
        const foe = s.clubs.find((c) => c !== l.user)!;
        title = wonTitle(l, s, theClub(l, foe));
        trophy = trophyWon(l);
        text = `${trophy ? `You beat ${theClub(l, foe)} ` : ""}${Math.max(...s.wins)}–${Math.min(...s.wins)} in ${trophy ? "the " : ""}${roundName(l, s.round).toLowerCase()}. You wait for your next opponent.`;
      } else text = "You wait for your next opponent.";
      buttons = step("Go to your next game", () => void moveOn("game"));
    } else {
      if (s) title = "Your season is over";
      text = `${s ? `You are out. ${seriesText(s, name)}.` : "You missed the playoffs."} The draft is on ${shortDate(d.draft)}.`;
      buttons = (
        <>
          {step("Simulate to the end of the playoffs", () => void moveOn("phase"))}
          {step("The prospects", () => go("Draft"), false)}
        </>
      );
    }
  } else if (stage === "Draft") {
    const last = l.history[0]?.year === l.season ? l.history[0] : undefined;
    const won = last ? `${clubName(clubOf(l, last.champion))} won the championship. ` : "";
    const clock = onClock(l);
    if (!l.draft) {
      const n = picksNow(l, l.user).length;
      const days = `The draft is in ${daysBetween(l.date, d.draft)} days`,
        mine = last?.champion === l.user;
      title = mine ? "You are champions" : days;
      if (mine) trophy = trophyWon(l);
      text = `${mine ? days + ". " : won}You have ${n} ${n === 1 ? "pick" : "picks"}.`;
      buttons = (
        <>
          {step("Go to draft day", () => void moveOn("phase"))}
          {!!last?.awards.length &&
            step("Awards night", () => celebrate({ kind: "awards", year: last.year }), false)}
          {step("The prospects", () => go("Draft"), false)}
        </>
      );
    } else if (clock) {
      const next = turns(l).find((t) => t.overall >= clock.overall && t.clubId === l.user);
      title = l.draft.made.length ? `The draft is at pick ${clock.overall}` : "Draft day";
      text = next
        ? next.overall === clock.overall
          ? "You are on the clock."
          : `Your next pick is ${next.overall}.`
        : "You have no picks left.";
      buttons = (
        <>
          {step("Open the draft", () => go("Draft"))}
          {again && step("See the lottery again", again, false)}
        </>
      );
    } else {
      title = "The draft is over";
      text = `Contracts end and free agency opens on ${shortDate(d.market)}.`;
      buttons = (
        <>
          {step("Go to free agency", () => void moveOn("phase"))}
          {step("Your picks", () => go("Draft"), false)}
        </>
      );
    }
  } else {
    const rights = Object.values(l.players).filter(
        (p) => p.clubId === l.user && isRestricted(l, p),
      ).length,
      { space, count } = payroll(l, l.user),
      open = l.config.roster - count;
    title = `Free agency, day ${daysBetween(d.market, l.date) + 1}`;
    text = [
      `You have ${money(space)} in cap space`,
      open > 0 ? ` and ${open} open ${open === 1 ? "place" : "places"}` : "",
      rights ? `. ${rights} of your own still ${rights === 1 ? "needs" : "need"} a contract` : "",
      `. Training camp opens on ${shortDate(d.camp)}.`,
    ].join("");
    buttons = (
      <>
        {step("See the free agents", () => go("Free agents", "Available"))}
        {rights > 0 && step("Re-sign your players", () => go("Contracts", "Restricted"), false)}
        {step("Go to training camp", () => void moveOn("phase"), false)}
      </>
    );
  }
  return (
    <section
      className="fx-event"
      aria-label={title}
      style={{ "--home": own.field } as CSSProperties}
    >
      <Crest club={own} size={150} />
      <div>
        <h2>{title}</h2>
        <p>{text}</p>
      </div>
      {trophy && <TrophyArt l={l} trophy={trophy} />}
      <div className="fx-event-do">{buttons}</div>
    </section>
  );
}
/** The events of the summer, in place of the schedule */
export const Summer = ({ l }: { l: League }) => (
  <div className="fx-strip" aria-label="Events of the summer">
    {summer(l).map((m) => (
      <button
        key={m.name}
        data-now={m.state === "now" || undefined}
        aria-current={m.state === "now" ? "step" : undefined}
        onClick={() => go(m.page as Page, m.tab)}
      >
        <time>{shortDate(m.date)}</time>
        <strong>{m.name}</strong>
        <span>{m.state === "done" ? "Over" : m.date <= l.date ? "Now" : daysText(l, m.date)}</span>
      </button>
    ))}
  </div>
);
/** The series of the round that is being played */
function Round({ l }: { l: League }) {
  const round = Math.max(...l.series.map((s) => s.round)),
    name = nameOf(l);
  const list = l.series
    .filter((s) => s.round === round)
    .sort((a, b) => +b.clubs.includes(l.user) - +a.clubs.includes(l.user));
  return (
    <Panel
      className="fx-home-table"
      title={roundName(l, round)}
      more={<button onClick={() => go("League", "Playoffs")}>Playoffs</button>}
    >
      <ul className="fx-nowplaying">
        {list.map((s) => {
          const { next } = seriesView(l, s);
          return (
            <li key={s.id}>
              <button
                data-mine={s.clubs.includes(l.user) || undefined}
                onClick={() => openSeries(s.id)}
              >
                <ClubCell l={l} id={s.clubs[0]} />
                <b>
                  {s.wins[0]}–{s.wins[1]}
                </b>
                <ClubCell l={l} id={s.clubs[1]} />
                <small>
                  {seriesText(s, name)}
                  {next && `. Game ${s.wins[0] + s.wins[1] + 1}: ${shortDate(next.date)}`}
                </small>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="fx-muted">{needed(l)} wins take a series.</p>
    </Panel>
  );
}
/** What replaces the standings on Home. Null when the standings are what matters. */
export function StagePanel({
  l,
  stage,
  picks,
}: {
  l: League;
  stage: Stage;
  picks: LotteryPick[] | null;
}) {
  const d = seasonDates(l.season);
  if (stage === "Playoffs" && l.series.length) return <Round l={l} />;
  if (stage === "Draft")
    return (
      <Panel
        className="fx-home-table"
        title={picks ? "First picks" : l.draft ? "The draft" : "Before the lottery"}
        more={<button onClick={() => go("Draft")}>Draft</button>}
      >
        {picks ? (
          <LotteryOrder l={l} picks={picks} />
        ) : l.draft ? (
          <Empty>This league had no lottery.</Empty>
        ) : (
          <LotteryOdds l={l} />
        )}
      </Panel>
    );
  const cap = payroll(l, l.user);
  if (stage === "Free agency") {
    const best = Object.values(l.players)
      .filter((p) => p.status === "free")
      .sort((a, b) => overall(b) - overall(a) || evenly(a.id, b.id))
      .slice(0, 8);
    const rights = Object.values(l.players).filter(
      (p) => p.clubId === l.user && isRestricted(l, p),
    ).length;
    return (
      <Panel
        className="fx-home-table"
        title="Best free agents"
        more={
          rights ? (
            <button onClick={() => go("Contracts", "Restricted")}>{rights} to re-sign</button>
          ) : undefined
        }
      >
        {best.length ? (
          <PlayerList l={l} list={best} fit />
        ) : (
          <Empty>No free agents are left.</Empty>
        )}
      </Panel>
    );
  }
  if (stage === "Camp") {
    const open = regularOpener(l);
    const over = cap.count - l.config.roster;
    return (
      <Panel
        className="fx-home-table"
        title="Training camp"
        more={<button onClick={() => go("Roster", "Players")}>Roster</button>}
      >
        <Facts
          rows={[
            ["Opening night", `${shortDate(open)}, ${daysText(l, open).toLowerCase()}`],
            ["Players on the roster", `${cap.count} of ${l.config.roster}`, over > 0],
            ["Cap space", money(cap.space), cap.space < 0],
            l.preseason
              ? [
                  "Exhibitions played",
                  `${l.preseason.games.filter((g) => g.result && [g.home, g.away].includes(l.user)).length} of 4`,
                ]
              : ["Contracts in their last year", ending(l).length],
          ]}
        />
        <p>
          {over > 0
            ? `Send ${over} ${over === 1 ? "player" : "players"} down, or trade them, before your first game.`
            : cap.space < 0
              ? "Get under the salary cap before your first game."
              : l.config.nhlRules && cap.floorShortfall > 0
                ? `Add ${money(cap.floorShortfall)} in salaries to reach the salary floor.`
                : l.preseason
                  ? "Choose Ask the assistant on Roster to compare camp roles. Injuries and fatigue carry over."
                  : "Review camp roles and exhibition options under Ask the assistant on Roster."}
        </p>
        <div className="fx-actions">
          <button onClick={() => go("Coaching", "Lines")}>Lines</button>
          <button onClick={() => go("Contracts")}>Contracts</button>
        </div>
      </Panel>
    );
  }
  if (stage === "Deadline") {
    const n = offersForClub(l).length;
    return (
      <Panel
        title="Trade deadline"
        more={<button onClick={() => go("Trades", "Trade")}>Trade</button>}
      >
        <Facts
          rows={[
            [
              "Last day for trades",
              `${shortDate(d.deadline)}, ${daysText(l, d.deadline).toLowerCase()}`,
            ],
            ["Offers waiting for your answer", n],
          ]}
        />
        {n > 0 && (
          <div className="fx-actions">
            <button onClick={() => go("Trades", "Offers")}>See the offers</button>
          </div>
        )}
        <h3>Contracts that end this summer</h3>
        {ending(l).length ? (
          <PlayerList l={l} list={ending(l)} fit />
        ) : (
          <Empty>None of your players.</Empty>
        )}
      </Panel>
    );
  }
  return null;
}
