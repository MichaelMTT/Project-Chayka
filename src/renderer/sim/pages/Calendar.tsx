import { clubsOf } from "../franchise/filters.mts";
import { useMemo } from "react";
import { agenda, type Entry } from "../franchise/agenda.mts";
import { mainOf } from "../franchise/affiliate.mts";
import { addDays, clubName, clubOf, longDate, shortDate } from "../franchise/core.mts";
import { gamesOn } from "../franchise/season.mts";
import { finishText, outcome } from "../franchise/eras.mts";
import type { League } from "../franchise/types.mts";
import { ClubCell } from "../ui/bits";
import { Panel, Top } from "../ui/Layout";
import { Crest, Empty, Pick } from "../ui/parts";
import { keep, openClub, openGame, useFranchise } from "../ui/store";
import { openSubject, subjectText } from "./Inbox";

/** The chosen day is kept in the store, so Back finds it. It is forgotten once the career moves on. */
const chosen = "Calendar day";
export function Calendar({ l }: { l: League }) {
  const saved = useFranchise((s) => s.tab[chosen])?.split(" ");
  const date = saved?.[1] === l.date ? saved[0] : l.date;
  const setDate = (day: string) => keep(chosen, `${day} ${l.date}`);
  // Deadlines and other plans are the same whichever league the page shows.
  const plans = useMemo(() => agenda(mainOf(l)), [l]);
  const today = plans.filter((e) => e.date === date);
  const next = plans.filter((e) => e.date > l.date).slice(0, 12);
  const teamKey = "Schedule team " + (l.level ?? "NHL");
  const club = useFranchise((s) => s.tab[teamKey]) ?? l.user;
  const month = date.slice(0, 7);
  const first = new Date(month + "-01T12:00:00Z").getUTCDay();
  const days = new Date(Date.UTC(+month.slice(0, 4), +month.slice(5), 0)).getUTCDate();
  const games = gamesOn(l, date);
  const step = (n: number) => {
    const d = new Date(Date.UTC(+month.slice(0, 4), +month.slice(5) - 1 + n, 1, 12));
    setDate(d.toISOString().slice(0, 10));
  };
  return (
    <main className="work fx-page">
      <Top
        title="Schedule"
        tabs={
          <>
            <button onClick={() => step(-1)}>Previous month</button>
            <h2 className="fx-month-name">
              {new Date(month + "-01T12:00:00Z").toLocaleDateString("en-US", {
                month: "long",
                year: "numeric",
                timeZone: "UTC",
              })}
            </h2>
            <button onClick={() => step(1)}>Next month</button>
          </>
        }
      >
        <Pick
          label="Team"
          value={club}
          list={clubsOf(l).map((c) => c.id)}
          names={Object.fromEntries(l.clubs.map((c) => [c.id, clubName(c)]))}
          onChange={(id) => keep(teamKey, id)}
        />
      </Top>
      <div className="fx-grid fx-calendar">
        <section>
          <div className="fx-month">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
              <b key={d}>{d}</b>
            ))}
            {Array.from({ length: days }, (_, i) => {
              const day = `${month}-${String(i + 1).padStart(2, "0")}`;
              const g = l.schedule.find((x) => x.date === day && [x.home, x.away].includes(club));
              const home = g?.home === club,
                foe = g && clubOf(l, home ? g.away : g.home);
              const r = g?.result;
              const [us, them] = r ? (home ? r.score : [r.score[1], r.score[0]]) : [0, 0];
              const plan = plans.filter((e) => e.date === day);
              return (
                <div
                  key={day}
                  className="fx-date"
                  style={i ? undefined : { gridColumnStart: first + 1 }}
                >
                  <button
                    aria-pressed={day === date}
                    aria-label={[
                      longDate(day),
                      foe && `${home ? "against" : "at"} ${clubName(foe)}`,
                      ...plan.map((e) => e.short),
                    ]
                      .filter(Boolean)
                      .join(", ")}
                    data-today={day === l.date || undefined}
                    onClick={() => setDate(day)}
                  >
                    <span>{i + 1}</span>
                    {foe && (
                      <em>
                        <Crest club={foe} size={48} />
                        <span>
                          {home ? "vs" : "at"} {foe.short}
                        </span>
                      </em>
                    )}
                    {plan.length > 0 && (
                      <small>
                        {plan[0].short}
                        {plan.length > 1 && ` +${plan.length - 1}`}
                      </small>
                    )}
                  </button>
                  {r && (
                    <button
                      className="fx-score"
                      data-outcome={outcome(l.config, us, them, r.finish)}
                      aria-label={`${outcome(l.config, us, them, r.finish)} ${us} to ${them} ${home ? "against" : "at"} ${clubName(foe!)}. Open the report`}
                      onClick={() => openGame(g.id)}
                    >
                      {outcome(l.config, us, them, r.finish)} {us}–{them}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>
        <div className="fx-fill">
          <Panel
            className="fx-day"
            title={longDate(date)}
            more={
              <>
                <button aria-label="Previous day" onClick={() => setDate(addDays(date, -1))}>
                  ‹
                </button>
                <button onClick={() => setDate(l.date)}>Today</button>
                <button aria-label="Next day" onClick={() => setDate(addDays(date, 1))}>
                  ›
                </button>
              </>
            }
          >
            <Plans list={today} />
            {games.length ? (
              <table className="fx-table">
                <tbody>
                  {games.map((g) => (
                    <tr key={g.id} data-mine={[g.home, g.away].includes(l.user) || undefined}>
                      <td>
                        <button
                          id={"schedule-" + g.id + "-away"}
                          className="fx-name"
                          aria-label={"Open " + clubName(clubOf(l, g.away))}
                          onClick={() => openClub(g.away)}
                        >
                          <ClubCell l={l} id={g.away} />
                        </button>
                      </td>
                      <td>
                        {g.result ? (
                          <button
                            className="fx-score"
                            aria-label={`${clubOf(l, g.away).short} ${g.result.score[1]}, ${clubOf(l, g.home).short} ${g.result.score[0]}. Open the report`}
                            onClick={() => openGame(g.id)}
                          >
                            {g.result.score[1]}–{g.result.score[0]}
                          </button>
                        ) : (
                          "at"
                        )}
                      </td>
                      <td>
                        <button
                          id={"schedule-" + g.id + "-home"}
                          className="fx-name"
                          aria-label={"Open " + clubName(clubOf(l, g.home))}
                          onClick={() => openClub(g.home)}
                        >
                          <ClubCell l={l} id={g.home} />
                        </button>
                      </td>
                      <td>
                        {g.result ? (
                          <button onClick={() => openGame(g.id)}>
                            Report
                            {g.result.finish === "REG" ? "" : ", " + finishText(g.result.finish)}
                          </button>
                        ) : (
                          <button onClick={() => openGame(g.id)}>Preview</button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <Empty>No games.</Empty>
            )}
          </Panel>
          <Panel title="Coming up">
            {next.length ? <Plans list={next} dated /> : <Empty>Nothing is planned.</Empty>}
          </Panel>
        </div>
      </div>
    </main>
  );
}
function Plans({ list, dated }: { list: Entry[]; dated?: boolean }) {
  return (
    <ul className="fx-plans">
      {list.map((e, i) => (
        <li key={i}>
          {dated && <time dateTime={e.date}>{shortDate(e.date)}</time>}
          <span>{e.text}</span>
          {e.about && (
            <button
              aria-label={`Open ${subjectText(e.about)}`}
              onClick={() => openSubject(e.about!)}
            >
              Open
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}
