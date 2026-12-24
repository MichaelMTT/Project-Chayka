import { useState } from "react";
import type { Player } from "../types";
import type { Props, Stat } from "../types";
import { ratio, percentile, cell, schedule } from "../models/analytics.mjs";
import { ageOn, positionNeeds } from "../models/scoutModel.mjs";
import { depth, usd, commitments } from "../models/rosterModel.mjs";
type Row = { p: Player; s: Stat };
export function PeerTable({
  d,
  open,
  cols,
  visible,
  all,
}: Props & { cols: [string, string][]; visible: Row[]; all: Row[] }) {
  const [pins, set] = useState<Row[]>([]);
  const key = (r: Row) => r.p.offset + "-" + r.s.team;
  function download() {
    const lines = [
      [
        "Player",
        "Team",
        "Season",
        "League code",
        "Game type",
        ...cols.map(([k]) => k),
      ],
      ...visible.map(({ p, s }) => [
        p.name,
        d.teams[s.team],
        s.year,
        s.league,
        s.game_type,
        ...cols.map(([k]) => s.values[k]),
      ]),
    ];
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob(
        ["\uFEFF" + lines.map((row) => row.map(cell).join(",")).join("\r\n")],
        { type: "text/csv;charset=utf-8" },
      ),
    );
    link.download = "leaders.csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  }
  return (
    <div className="clubTools">
      <div className="clubFields">
        <button disabled={!visible.length} onClick={download}>
          Export filtered CSV
        </button>
        <label>
          Add a player, {pins.length} of 4
          <select
            disabled={pins.length >= 4}
            value=""
            onChange={(e) => {
              const row = visible.find((r) => key(r) === e.target.value);
              if (row) set([...pins, row]);
            }}
          >
            <option value="">Choose stat line</option>
            {visible
              .filter((r) => !pins.some((x) => key(x) === key(r)))
              .map((r) => (
                <option key={key(r)} value={key(r)}>
                  {r.p.name} · {r.p.position} · {d.teams[r.s.team]}
                </option>
              ))}
          </select>
        </label>
      </div>
      {!pins.length && <p>Choose up to four players to see their numbers side by side, with how each ranks at the position.</p>}
      {!!pins.length && (
        <>
          <p>
            Percentile within same position and minimum GP across clubs. Ties
            count half. Higher means a larger value, including goals against.
            Sample counts team lines. Changing competition or group clears pins.
          </p>
          {pins.map((r) => (
            <button
              key={key(r)}
              onClick={() => set(pins.filter((x) => x !== r))}
            >
              Unpin {r.p.name}
            </button>
          ))}
          <div style={{ overflowX: "auto" }}>
            <table>
              <caption>Value, percentile and number of players compared</caption>
              <thead>
                <tr>
                  <th>Metric</th>
                  {pins.map((r) => (
                    <th key={key(r)}>
                      <button onClick={() => open(r.p)}>
                        {r.p.name} · {r.p.position}
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {cols.map(([k, label]) => (
                  <tr key={k}>
                    <th scope="row">{label}</th>
                    {pins.map((r) => {
                      const value = r.s.values[k],
                        sample = all
                          .filter((x) => x.p.position === r.p.position)
                          .map((x) => x.s.values[k]);
                      const [rank, n] = percentile(sample, value);
                      return (
                        <td key={key(r)}>
                          {value == null ? "—" : Number(value.toFixed(3))} ·{" "}
                          {rank ?? "—"} · n={n}
                          {rank != null && (
                            <div>
                              <meter
                                aria-label={
                                  label + " percentile for " + r.p.name
                                }
                                max={100}
                                value={rank}
                              />
                            </div>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
export function LeagueReports({ d, open }: Props) {
  const { season, simulationDate: day, year } = d.overview;
  const [clubs, set] = useState<number[]>(
      d.controlledTeam == null ? [] : [d.controlledTeam],
    ),
    [pre, change] = useState(false);
  const game = schedule(season.games, d.controlledTeam, day, pre)[0];
  const opp = game?.teams.find((t) => t !== d.controlledTeam);
  const roster = (id: number) =>
    depth(d, id)
      .filter((r) => r.group.startsWith("NHL"))
      .map((r) => r.p);
  const reports = clubs.map((id) => {
    const players = roster(id),
      record = season.records.find((r) => r.team === id);
    const gp = record ? record.wins + record.losses + record.otl : 0;
    const ages = players
      .map((p) => ageOn(p, day))
      .filter((a): a is number => a != null);
    const cost = commitments(players)[0];
    return {
      team: d.teams[id],
      data: {
        "Standings points": record?.points ?? "—",
        Games: record ? gp : "—",
        "GF / game": record ? (ratio(record.gf, gp)?.toFixed(2) ?? "—") : "—",
        "GA / game": record ? (ratio(record.ga, gp)?.toFixed(2) ?? "—") : "—",
        "Signed NHL players": players.length,
        "Healthy depth": positionNeeds(players)
          .map((r) => r.position + " " + r.count)
          .join(" · "),
        "Mean age":
          (ratio(
            ages.reduce((a, b) => a + b, 0),
            ages.length,
          )?.toFixed(1) ?? "—") +
          " · " +
          ages.length +
          "/" +
          players.length,
        Expiring: players.filter((p) => p.term === 1).length,
        "Annual USD": usd(cost.amount) + " · " + cost.missing + " missing",
      },
    };
  });
  const players = opp == null ? [] : roster(opp);
  const prior = season.games.filter(
    (g) =>
      opp != null &&
      g.teams.includes(opp) &&
      d.controlledTeam != null &&
      g.teams.includes(d.controlledTeam) &&
      g.result &&
      g.preseason === pre &&
      g.day &&
      game &&
      g.day < game.day,
  );
  const leaders = players
    .flatMap((p) =>
      p.stats
        .filter(
          (s) =>
            s.team === opp &&
            s.year === year &&
            s.league === 0 &&
            s.game_type === (pre ? 9 : 0) &&
            !s.goalie &&
            s.values.points != null,
        )
        .map((s) => ({ p, points: s.values.points! })),
    )
    .sort((a, b) => b.points - a.points)
    .slice(0, 5);
  return (
    <details className="clubTools analytics" open>
      <summary>Club comparison and next opponent</summary>
      <div className="clubFields">
        <label>
          Compare up to four clubs
          <select
            disabled={clubs.length >= 4}
            value=""
            onChange={(e) => {
              if (e.target.value) set([...clubs, +e.target.value]);
            }}
          >
            <option value="">Choose club</option>
            {season.openingTeams
              .filter((t) => !clubs.includes(t))
              .map((t) => (
                <option key={t} value={t}>
                  {d.teams[t]}
                </option>
              ))}
          </select>
        </label>
        {clubs.map((t) => (
          <button key={t} onClick={() => set(clubs.filter((c) => c !== t))}>
            Remove {d.teams[t]}
          </button>
        ))}
      </div>
      <p>
        Current imported standings and signed NHL rosters. Age uses the
        simulation date. Commitments exclude affiliates and adjustments.
      </p>
      {reports.length > 0 && (
        <div style={{ overflowX: "auto" }}>
          <table>
            <caption>Club samples</caption>
            <thead>
              <tr>
                <th>Metric</th>
                {reports.map((r) => (
                  <th key={r.team}>{r.team}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {Object.keys(reports[0].data).map((k) => (
                <tr key={k}>
                  <th scope="row">{k}</th>
                  {reports.map((r) => (
                    <td key={r.team}>{r.data[k as keyof typeof r.data]}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <h3>Next opponent</h3>
      <label>
        <input
          type="checkbox"
          checked={pre}
          onChange={(e) => change(e.target.checked)}
        />{" "}
        Preseason only
      </label>
      {opp == null ? (
        <p>
          {day
            ? "No dated opponent in this schedule segment."
            : "Simulation date unavailable."}
        </p>
      ) : (
        <>
          <p>
            {game.day} · {game.teams[0] === d.controlledTeam ? "Home" : "Away"}{" "}
            · {d.teams[opp]}
          </p>
          <p>
            Prior meetings ·{" "}
            {prior
              .map(
                (g) =>
                  g.day +
                  " " +
                  d.teams[g.teams[0]] +
                  " " +
                  g.result!.home +
                  "–" +
                  g.result!.away +
                  " " +
                  d.teams[g.teams[1]],
              )
              .join(", ") || "None imported"}
          </p>
          <p>
            {pre ? "Preseason" : "Regular season"} scoring leaders ·{" "}
            {leaders.length || "No sample"}
          </p>
          {leaders.map(({ p, points }) => (
            <button key={p.offset} onClick={() => open(p)}>
              {p.name} · {points} PTS
            </button>
          ))}
          <p>
            Projected gaps vs four forward lines, three pairs and two goalies ·{" "}
            {players.length
              ? positionNeeds(players)
                  .filter((r) => r.need)
                  .map((r) => r.position + " " + r.need)
                  .join(", ") || "None"
              : "No sample"}
          </p>
          <p>
            Injured · {players.filter((p) => p.injury).length} of{" "}
            {players.length}
          </p>
          {players
            .filter((p) => p.injury)
            .map((p) => (
              <button key={p.offset} onClick={() => open(p)}>
                {p.name}
              </button>
            ))}
        </>
      )}
    </details>
  );
}
