import { rightsKnowledge } from "../franchise/viewerKnowledge.mts";
import { tradeLinks } from "../franchise/tradeTree.mts";
import "./TradeTree.css";
import { clubTradeReports } from "../franchise/clubHistory.mts";
import { useLayoutEffect, useRef, useState } from "react";
import { clubName, clubOf, money, overall, seasonLabel, shortDate } from "../franchise/core.mts";
import {
  canNote,
  gamesOf,
  judgeDay,
  NOTE_DAYS,
  NOTE_LENGTH,
  noteTrade,
  sideSums,
} from "../franchise/pastTrades.mts";
import { rivalOf, rivalText, tradesWith } from "../franchise/rivals.mts";
import type { League, PastTrade, TradedPick, TradedPlayer } from "../franchise/types.mts";
import { TeamLink, Person } from "../ui/bits";
import { Grid, Panel } from "../ui/Layout";
import { Empty } from "../ui/parts";
import { act } from "../ui/store";
import { Table } from "../ui/Table";

const fullDate = (d: string) => `${shortDate(d)}, ${d.slice(0, 4)}`;
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
/** The user's trades: what was known then, and what came of it */
export function PastTrades({ l }: { l: League }) {
  const all = clubTradeReports(l);
  const [id, setId] = useState("");
  const follow = useRef(false);
  const report = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (follow.current) {
      report.current?.focus();
      follow.current = false;
    }
  }, [id]);
  if (!all.length)
    return (
      <Empty>
        Your trades appear here from now on, with what was known on the day. Trades from before this
        version were not kept in enough detail.
      </Empty>
    );
  const chosen = all.find((t) => t.id === id) ?? all[all.length - 1];
  return (
    <Grid cols="minmax(17rem,1fr) minmax(0,2.4fr)" className="fx-room">
      <Table<PastTrade>
        label="Your trades"
        rows={all}
        id={(t) => t.id}
        sort={{ key: "date", dir: -1 }}
        selected={(t) => t === chosen}
        cols={[
          {
            key: "date",
            label: "Date",
            text: true,
            value: (t) => t.date,
            show: (t) => (
              <button className="fx-name" aria-pressed={t === chosen} onClick={() => setId(t.id)}>
                {fullDate(t.date)}
              </button>
            ),
          },
          {
            key: "club",
            label: "With",
            text: true,
            value: (t) => clubName(clubOf(l, t.clubs[1])),
            show: (t) => clubOf(l, t.clubs[1]).short,
          },
          {
            key: "old",
            label: "A year old",
            value: (t) => Number(judgeDay(t) <= l.date),
            show: (t) => (judgeDay(t) <= l.date ? "Yes" : "No"),
          },
        ]}
      />
      <Detail
        key={JSON.stringify([l.id, l.user, chosen.id])}
        l={l}
        t={chosen}
        report={report}
        visit={(next) => {
          follow.current = true;
          setId(next);
        }}
      />
    </Grid>
  );
}
function Detail({
  l,
  t,
  visit,
  report,
}: {
  l: League;
  t: PastTrade;
  visit: (id: string) => void;
  report: React.RefObject<HTMLDivElement | null>;
}) {
  const links = tradeLinks(l, t);
  const [got, gave] = [sideSums(t.players[1]), sideSums(t.players[0])],
    ready = judgeDay(t) <= l.date,
    rival = rivalOf(l, t.clubs[1]),
    times = tradesWith(l, t.clubs[1]).length;
  return (
    <Panel title={`${fullDate(t.date)}, trade with ${clubName(clubOf(l, t.clubs[1]))}`}>
      <div
        ref={report}
        className="fx-mocknotes"
        tabIndex={0}
        role="group"
        aria-label={`Trade with ${clubName(clubOf(l, t.clubs[1]))} on ${fullDate(t.date)}`}
      >
        <p>
          {t.place && `You were number ${t.place} in the league that day. `}
          {ready
            ? `Since then, playoffs included, the players you got have ${plural(got.points, "point")} in ${plural(got.gp, "game")}, and those you gave ${plural(gave.points, "point")} in ${plural(gave.gp, "game")}.`
            : `It is too early to judge this trade. Look again from ${fullDate(judgeDay(t))}.`}
        </p>
        {rival && (
          <p>
            {rivalText(rival)}. You have made {plural(times, "trade")} with this club.
          </p>
        )}
        <section className="trade-tree" aria-label="Trade tree">
          <h3>Trade tree</h3>
          {links.length ? (
            <ul>
              {links.map((link) => (
                <li key={link.id}>
                  <button className="fx-name" onClick={() => visit(link.id)}>
                    {link.direction} · {fullDate(link.date)} · {clubOf(l, link.clubs[1]).short}
                  </button>
                  <span>{link.assets.join(" · ")}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p>No verified links to other saved trades for this club.</p>
          )}
          <p className="fx-muted">
            Links follow players and picks through this club’s saved trades. Other moves may be
            missing.
          </p>
        </section>
        <Note l={l} t={t} />
        <Side l={l} title="You got" players={t.players[1]} picks={t.picks[1]} from={t.clubs[1]} />
        <Side l={l} title="You gave" players={t.players[0]} picks={t.picks[0]} from={t.clubs[0]} />
        <p className="fx-muted">
          Protected picks can show a replacement after the draft. The expected peak is what your
          staff thought that day. Games and points count only for the new club, until the player
          left it. Playoffs are shown after the regular season.
        </p>
      </div>
    </Panel>
  );
}
function Note({ l, t }: { l: League; t: PastTrade }) {
  const [text, setText] = useState(t.note ?? "");
  if (!canNote(l, t))
    return t.note ? (
      <p>
        Your reason: <strong>{t.note}</strong>
      </p>
    ) : null;
  return (
    <form
      className="fx-actions"
      onSubmit={(e) => {
        e.preventDefault();
        act((x) => {
          if (x !== l) throw Error("Reopen this report before saving a note.");
          return noteTrade(x, t.id, text);
        }, "Reason saved.");
      }}
    >
      <label className="fx-tradenote">
        <span>Why did you make this trade? You can write it down for {NOTE_DAYS} days.</span>
        <input value={text} maxLength={NOTE_LENGTH} onChange={(e) => setText(e.target.value)} />
      </label>
      <button disabled={text.trim() === (t.note ?? "")}>Save</button>
    </form>
  );
}
const lineText = (x: TradedPlayer, k: 0 | 1) => {
  const { gp, g, a, w } = x.since[k];
  return `${plural(gp, "game")}, ${x.position === "G" ? plural(w, "win") : plural(g + a, "point")}`;
};
function Side({
  l,
  title,
  players,
  picks,
  from,
}: {
  l: League;
  title: string;
  players: TradedPlayer[];
  picks: TradedPick[];
  /** The club that gave them up */
  from: string;
}) {
  const now = (id: string) => {
    const p = l.players[id];
    if (!p) return "Unavailable";
    if (p.status === "retired") return "Retired";
    return (
      <>
        {rightsKnowledge(l, p)?.label ?? overall(p)} overall,{" "}
        {p.clubId ? clubOf(l, p.clubId).short : "free agent"}
      </>
    );
  };
  return (
    <>
      <h3>{title}</h3>
      {!players.length && !picks.length && <p className="fx-muted">Nothing.</p>}
      {players.length > 0 && (
        <table className="fx-table fx-pasttrade">
          <thead>
            <tr>
              <th data-text>Player</th>
              <th data-text>Then</th>
              <th data-text>For the new club</th>
              <th data-text>Now</th>
            </tr>
          </thead>
          <tbody>
            {players.map((x) => (
              <tr key={x.id}>
                <td data-text>
                  <Person l={l} id={x.id} name={x.name} />
                </td>
                <td data-text>
                  {x.salary != null ? `${x.overall} overall, ` : ""}age {x.age}
                  {x.salary != null && x.range && `, expected peak ${x.range[0]}–${x.range[1]}`}
                  <br />
                  <span className="fx-muted">
                    {x.salary
                      ? `${money(x.salary)} × ${x.years}${x.kept ? `, ${Math.round(x.kept * 100)}% kept by ${clubOf(l, from).short}` : ""}`
                      : "No contract"}
                  </span>
                </td>
                <td data-text>
                  {lineText(x, 0)}
                  {x.since[1].gp > 0 && (
                    <>
                      <br />
                      Playoffs: {lineText(x, 1)}
                    </>
                  )}
                  {x.left && (
                    <>
                      <br />
                      <span className="fx-muted">Left {fullDate(x.left)}</span>
                    </>
                  )}
                </td>
                <td data-text>{now(x.id)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {picks.length > 0 && (
        <table className="fx-table fx-pasttrade">
          <thead>
            <tr>
              <th data-text>Pick</th>
              <th data-text>Drafted</th>
              <th data-text>By</th>
              <th data-text>Now</th>
            </tr>
          </thead>
          <tbody>
            {picks.map((k) => {
              const m = k.taken,
                games = m && gamesOf(l, m.id);
              return (
                <tr key={k.id}>
                  <td data-text>
                    {k.label}
                    {k.terms && (
                      <>
                        <br />
                        <span className="fx-muted">{k.terms}</span>
                      </>
                    )}
                  </td>
                  <td data-text>
                    {m ? (
                      <>
                        {m.overall}. <Person l={l} id={m.id} name={m.name} />
                      </>
                    ) : (
                      <span className="fx-muted">No selection recorded</span>
                    )}
                  </td>
                  <td data-text>
                    {m && <TeamLink l={l} id={m.clubId} />}
                    {m?.clubId === from && k.terms && (
                      <span className="fx-muted">Selected by the club that sent this pick</span>
                    )}
                  </td>
                  <td data-text>
                    {m && (
                      <>
                        {now(m.id)}
                        <br />
                        <span className="fx-muted">
                          {games
                            ? `${plural(games, "game")} in the league`
                            : "No games in the league"}
                        </span>
                      </>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </>
  );
}
