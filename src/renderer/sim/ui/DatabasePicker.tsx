import { useState, type ReactNode } from "react";
import {
  deepest,
  depthNames,
  depthOf,
  depths,
  preset,
  sizeOf,
  sizes,
  sizeText,
  totals,
  withDepth,
  type Database,
  type Depth,
} from "../franchise/database.mts";
import { matches } from "../franchise/filters.mts";
import { placeName, type Entry } from "../franchise/hockeyWorld.mts";
import type { League } from "../franchise/types.mts";
import { Grid, Panel } from "./Layout";
import { Empty } from "./parts";
import { LeagueMark, PlaceMark } from "./world";

/** Off, results or everything, for one league or a whole country */
function Depths({
  of,
  value,
  most,
  onChange,
}: {
  of: string;
  value: Depth | null;
  most: Depth;
  onChange: (d: Depth) => void;
}) {
  return (
    <div className="db-depth" role="group" aria-label={of}>
      {depths.map((d) => {
        const no = d === "full" && most !== "full";
        return (
          <button
            key={d}
            aria-pressed={value === d}
            disabled={no}
            title={no ? "No named players are listed for this" : undefined}
            onClick={() => onChange(d)}
          >
            {depthNames[d]}
          </button>
        );
      })}
    </div>
  );
}
const n = (v: number) => v.toLocaleString("en-US");
/** Which outside leagues a career loads: a size to start from, then each country and league */
export function DatabasePicker({
  l,
  list,
  value,
  onChange,
  sources,
}: {
  l: Pick<League, "sportsEdition">;
  list: Entry[];
  value: Database | undefined;
  onChange: (v: Database | undefined) => void;
  /** Extra packs that can be switched on, before a career starts */
  sources?: ReactNode;
}) {
  const [q, setQ] = useState("");
  const size = sizeOf(list, value),
    sum = totals(list, value);
  const shown = list.filter((e) =>
    matches([e.name, placeName(e.country), ...e.teams.map((t) => t.name)].join("\n"), q),
  );
  const countries = [...new Set(shown.map((e) => e.country))].sort((a, b) =>
    placeName(a).localeCompare(placeName(b)),
  );
  const set = (of: Entry[], d: Depth) =>
    onChange(
      withDepth(
        list,
        value,
        of.map((e) => e.id),
        d,
      ),
    );
  return (
    <Grid className="db" cols="minmax(13rem,0.85fr) minmax(0,2.5fr) minmax(12rem,0.8fr)">
      <Panel title="Database size">
        <div className="nc-starts" role="group" aria-label="Database size">
          {sizes.map((s) => {
            const t = totals(list, preset(list, s));
            return (
              <button key={s} aria-pressed={size === s} onClick={() => onChange(preset(list, s))}>
                <b>{s}</b>
                <small>{sizeText[s]}</small>
                <small>
                  {t.leagues
                    ? `${t.leagues} outside leagues, ${n(t.players)} players`
                    : "No outside leagues"}
                </small>
              </button>
            );
          })}
        </div>
        {sources}
      </Panel>
      <Panel
        title="Leagues"
        more={
          <input
            type="search"
            aria-label="Find a league, country or team"
            placeholder="Find a league or team"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        }
      >
        <table className="fx-table db-leagues" aria-label="Leagues to load">
          <thead>
            <tr>
              <th scope="col" data-text>
                League
              </th>
              <th scope="col">Teams</th>
              <th scope="col">Players</th>
              <th scope="col" data-text>
                Detail
              </th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row" data-text>
                NHL and AHL
              </th>
              <td colSpan={2} />
              <td data-text className="fx-muted">
                Always playable
              </td>
            </tr>
          </tbody>
          {countries.map((c) => {
            const own = shown.filter((e) => e.country === c);
            const now = new Set(own.map((e) => depthOf(e, value)));
            // Leagues without players count as full when they are as deep as they go.
            const all = own.every((e) => depthOf(e, value) === deepest(e));
            const most = own.some((e) => deepest(e) === "full") ? "full" : "results";
            return (
              <tbody key={c} data-country={c}>
                <tr className="db-country">
                  <th scope="rowgroup" colSpan={3} data-text>
                    <span>
                      <PlaceMark code={c} /> {placeName(c)}
                    </span>
                  </th>
                  <td data-text>
                    {own.length > 1 && (
                      <Depths
                        of={"All leagues in " + placeName(c)}
                        value={all ? most : now.size === 1 ? [...now][0] : null}
                        most={most}
                        onChange={(d) => set(own, d)}
                      />
                    )}
                  </td>
                </tr>
                {own.map((e) => {
                  const d = depthOf(e, value);
                  const players = e.teams.reduce((k, t) => k + (t.players ?? 0), 0);
                  return (
                    <tr key={e.id} data-choice={e.id} data-depth={d}>
                      <th scope="row" data-text>
                        <span>
                          <LeagueMark l={l} e={e} size={24} />
                          <span>
                            {e.name}
                            <small>{e.level ?? e.group}</small>
                          </span>
                        </span>
                      </th>
                      <td>{e.teams.length}</td>
                      <td>{players ? n(players) : "—"}</td>
                      <td data-text>
                        <Depths
                          of={e.name}
                          value={d}
                          most={deepest(e)}
                          onChange={(x) => set([e], x)}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            );
          })}
        </table>
        {!shown.length && <Empty>No league, country or team has that name.</Empty>}
      </Panel>
      <Panel title="Your hockey world">
        <div className="db-sum" role="status">
          <strong>{size}</strong>
          <dl>
            {(
              [
                ["Outside leagues", sum.leagues],
                ["With players", sum.full],
                ["Countries and regions", sum.countries],
                ["Teams", sum.teams],
                ["Named players", sum.players],
                ["Games a season", sum.games],
              ] as const
            ).map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{n(v)}</dd>
              </div>
            ))}
          </dl>
        </div>
        <h3>Game speed</h3>
        <p className="fx-muted">
          Advancing days is equally fast at every size. Outside leagues are simulated when you open
          them.
        </p>
        <h3>What to know</h3>
        <p className="fx-muted">
          Full leagues let scouts review named players. Results only hides players. Only career
          players with confirmed eligibility can be drafted or signed.
        </p>
        <p className="fx-muted">You can change this later in League, Hockey World.</p>
      </Panel>
    </Grid>
  );
}
