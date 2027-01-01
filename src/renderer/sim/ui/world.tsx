import { directory, options } from "../franchise/rosterDirectory.mts";
import { upcoming } from "./worldCoverage.mts";
import { Globe2, UserRound } from "lucide-react";
import { useLayoutEffect, useRef, useState, useMemo, type ReactNode } from "react";
import { faceOf, plain } from "../franchise/art.mts";
import {
  available,
  catalogue,
  placeName,
  share,
  type Chooser,
  type Entry,
  type Fixture,
  type Listed,
  type Place,
  type SeasonView,
  type WorldTeam,
} from "../franchise/hockeyWorld.mts";
import { shortDate } from "../franchise/core.mts";
import { threes } from "../franchise/records.mts";
import type { League } from "../franchise/types.mts";
import { observedRate } from "../franchise/worldProgress.mts";
import { useArt } from "./art";
import { Name } from "./bits";
import { Crest, Flag, Picture } from "./parts";
import {
  replayGame,
  openPlayer,
  openClub,
  openDirectory,
  openListing,
  openPage,
  openTeam,
  openWorld,
} from "./store";
import { Table, type Col } from "./Table";

/** The optional directory, only for the career that was started with this edition of it */
export const useSports = (l: Pick<League, "sportsEdition">) =>
  useArt((s) => (l.sportsEdition && l.sportsEdition === s.sports?.edition ? s.sports : undefined));
/** What the career could load, for choosing among it */
export function useAvailable(l: Chooser) {
  const tables = useArt((s) => s.background),
    sports = useSports(l);
  const { realCompetitions, unofficialLeagues, sportsEdition } = l;
  return useMemo(
    () =>
      options(
        available({ realCompetitions, unofficialLeagues, sportsEdition }, { tables, sports }),
        realCompetitions,
      ),
    [realCompetitions, unofficialLeagues, sportsEdition, tables, sports],
  );
}
export function useCatalogue(l: League) {
  const tables = useArt((s) => s.background),
    sports = useSports(l);
  return useMemo(() => directory(catalogue(l, { tables, sports }), l), [l, tables, sports]);
}

const initials = (name: string) =>
  // A league that is known by its letters keeps them.
  name.match(/^[A-Z]{2,4}(?= \(|$)/)?.[0] ??
  name
    .replace(/\(.*\)/, "")
    .split(/[\s-]+/)
    .map((w) => w.match(/[\p{L}\d]/u)?.[0] ?? "")
    .join("")
    .slice(0, 3)
    .toUpperCase();
/** Local artwork first, then the picture in the career's directory, then letters on a plain mark */
function Mark({
  file,
  image,
  name,
  size,
}: {
  file?: string;
  image?: string;
  name: string;
  size: number;
}) {
  return (
    <Picture file={file} size={size} className="fx-crest fx-logo">
      {image ? (
        <img data-provider className="fx-crest" width={size} height={size} alt="" src={image} />
      ) : (
        <Crest
          club={{ short: initials(name), field: "#2b4058", trim: "#6f8296", name: "" }}
          size={size}
        />
      )}
    </Picture>
  );
}
export function LeagueMark({
  l,
  e,
  size = 28,
}: {
  l: Pick<League, "sportsEdition">;
  e: Entry;
  size?: number;
}) {
  const marks = useArt((s) => s.leagues),
    sports = useSports(l);
  return (
    <Mark
      file={marks.get(e.mark) ?? marks.get(e.name.toUpperCase())}
      image={e.field && sports?.images[e.name]}
      name={e.name}
      size={size}
    />
  );
}
export function TeamMark({
  l,
  e,
  team,
  size = 24,
}: {
  l: League;
  e: Entry;
  team: WorldTeam;
  size?: number;
}) {
  const art = useArt((s) => s.art),
    sports = useSports(l);
  const club = team.clubId && l.clubs.find((c) => c.id === team.clubId);
  if (club && e.kind === "main") return <Crest club={club} size={size} />;
  const mark = (
    <Mark
      file={art?.logos.get(plain(team.art))}
      image={e.field && sports?.images[e.name + "/" + team.name]}
      name={team.name}
      size={size}
    />
  );
  return team.nation ? (
    <Flag nation={team.nation} size={size}>
      {mark}
    </Flag>
  ) : (
    mark
  );
}
export const PlaceMark = ({ code, size = 20 }: { code: string; size?: number }) => (
  <Flag nation={code} size={size}>
    <Globe2 className="fx-globe" size={size * 0.8} aria-hidden="true" />
  </Flag>
);
/** The main league and its affiliates have their own pages */
export const visitLeague = (e: Entry) =>
  e.kind === "main"
    ? openPage("League", "Standings", "NHL")
    : e.kind === "affiliate"
      ? openPage("League", "Standings", "AHL")
      : openWorld(e.id);
export const visitTeam = (e: Entry, team: WorldTeam) =>
  team.clubId
    ? openClub(team.clubId, e.kind === "affiliate" ? "AHL" : "NHL")
    : openTeam(team.id, e.id);

export function TeamButton({
  l,
  e,
  id,
  size,
  here,
}: {
  l: League;
  e: Entry;
  id: string;
  size?: number;
  /** The team whose page this is, which needs no link to itself */
  here?: boolean;
}) {
  const team = e.teams.find((t) => t.id === id);
  if (!team) return <>{id}</>;
  const cell = (
    <span className="fx-club">
      <TeamMark l={l} e={e} team={team} size={size} />
      <span>{team.name}</span>
    </span>
  );
  return here ? (
    <strong className="fx-name">{cell}</strong>
  ) : (
    <button className="fx-name" onClick={() => visitTeam(e, team)}>
      {cell}
    </button>
  );
}
/** Where one is, and the way up */
export function Crumbs({ e, team, here }: { e: Entry; team?: WorldTeam; here: string }) {
  const steps: [string, () => void][] = [
    ["Hockey World", () => openDirectory()],
    [placeName(e.country), () => openDirectory(e.country)],
    ...((team || here !== e.name ? [[e.name, () => openWorld(e.id)]] : []) as [
      string,
      () => void,
    ][]),
    ...((team && here !== team.name ? [[team.name, () => openTeam(team.id, e.id)]] : []) as [
      string,
      () => void,
    ][]),
  ];
  return (
    <nav className="fx-crumbs" aria-label="Breadcrumb">
      <ol>
        {steps.map(([name, run]) => (
          <li key={name}>
            <button className="fx-name" onClick={run}>
              {name}
            </button>
          </li>
        ))}
        <li aria-current="page">{here}</li>
      </ol>
    </nav>
  );
}

/** A photo from the local folder or a plain figure. Never a drawn face, which would invent one. */
export function ListedFace({ r, size }: { r: Listed; size: number }) {
  const art = useArt((s) => s.art);
  return (
    <Picture file={art ? faceOf(art, r) : undefined} size={size} className="fx-face">
      <span className="fx-face fx-noface">
        <UserRound size={size * 0.62} aria-hidden="true" />
      </span>
    </Picture>
  );
}
export const PersonButton = ({ l, e, r }: { l: League; e: Entry; r: Listed }) =>
  r.p ? (
    <Name l={l} p={r.p} />
  ) : (
    <button className="fx-name" onClick={() => openListing(e.id, r.team, r.id)}>
      <ListedFace r={r} size={40} />
      {r.name}
    </button>
  );
export const pointsOf = (r: Listed) => (r.line ? r.line.g + r.line.a : 0);
export const saveRate = (r: Listed) => (r.line ? observedRate(r.line, true) : null);

/** Players of one league or one team. Rows open the same page as the name in them. */
export function PeopleTable({
  l,
  e,
  rows,
  goalies,
  team = true,
  label,
  empty,
  filter,
  size,
  extra = [],
}: {
  l: League;
  e: Entry;
  rows: Listed[];
  goalies: boolean;
  team?: boolean;
  label: string;
  empty: ReactNode;
  filter?: string;
  size?: number;
  extra?: Col<Listed>[];
}) {
  const names = new Map(e.teams.map((t) => [t.id, t.name]));
  const cols: Col<Listed>[] = [
    {
      key: "name",
      label: "Player",
      text: true,
      value: (r) => r.name,
      show: (r) => <PersonButton l={l} e={e} r={r} />,
    },
    { key: "pos", label: "Pos", text: true, value: (r) => r.position },
    { key: "age", label: "Age", value: (r) => r.age },
    ...(team
      ? [
          {
            key: "team",
            label: "Team",
            text: true,
            value: (r: Listed) => names.get(r.team),
            show: (r: Listed) => <TeamButton l={l} e={e} id={r.team} />,
          },
        ]
      : []),
    ...extra,
    { key: "gp", label: "GP", value: (r) => r.line?.gp ?? 0 },
    ...(goalies
      ? ([
          { key: "w", label: "W", value: (r) => r.line?.w ?? 0 },
          { key: "sa", label: "SA", title: "Shots against", value: (r) => r.line?.sa ?? 0 },
          { key: "ga", label: "GA", title: "Goals against", value: (r) => r.line?.ga ?? 0 },
          { key: "sv", label: "SV%", value: saveRate, show: (r) => threes(saveRate(r)) },
        ] satisfies Col<Listed>[])
      : ([
          { key: "g", label: "G", value: (r) => r.line?.g ?? 0 },
          { key: "a", label: "A", value: (r) => r.line?.a ?? 0 },
          { key: "pts", label: "PTS", value: pointsOf, show: (r) => <b>{pointsOf(r)}</b> },
          {
            key: "ppg",
            label: "P/GP",
            title: "Points per game",
            value: (r) => (r.line?.gp ? pointsOf(r) / r.line.gp : null),
            show: (r) => (r.line?.gp ? (pointsOf(r) / r.line.gp).toFixed(2) : "—"),
          },
        ] satisfies Col<Listed>[])),
  ];
  return (
    <Table<Listed>
      wide
      key={label}
      label={label}
      rows={rows}
      id={(r) => r.id}
      cols={cols}
      size={size}
      filter={filter}
      sort={{ key: goalies ? "gp" : "pts", dir: -1 }}
      empty={empty}
      onSelectRow={
        rows.some((r) => !r.p)
          ? (r) => (r.p ? openPlayer(r.p.id) : openListing(e.id, r.team, r.id))
          : undefined
      }
    />
  );
}

export function StandingsTable({
  l,
  e,
  view,
  mine,
  label = e.name + " standings",
  rows = view.table,
}: {
  l: League;
  e: Entry;
  view: SeasonView;
  mine?: string;
  rows?: Place[];
  label?: string;
}) {
  type R = Place & { rank: number };
  const names = new Map(e.teams.map((t) => [t.id, t.name]));
  const cols: Col<R>[] = [
    { key: "rank", label: "#", value: (r) => -r.rank, show: (r) => r.rank },
    {
      key: "club",
      label: "Team",
      text: true,
      value: (r) => names.get(r.id),
      show: (r) => <TeamButton l={l} e={e} id={r.id} />,
    },
    { key: "gp", label: "GP", value: (r) => r.gp },
    { key: "w", label: "W", value: (r) => r.w },
    { key: "l", label: "L", value: (r) => r.l },
    { key: "otl", label: "OTL", value: (r) => r.otl },
    { key: "pts", label: "PTS", value: (r) => r.pts, show: (r) => <b>{r.pts}</b> },
    {
      key: "pct",
      label: "P%",
      title: "Share of possible points",
      value: share,
      show: (r) => threes(share(r)),
    },
    { key: "gf", label: "GF", value: (r) => r.gf },
    { key: "ga", label: "GA", value: (r) => r.ga },
  ];
  return (
    <Table<R>
      wide
      label={label}
      rows={rows.map((r, i) => ({ ...r, rank: i + 1 }))}
      id={(r) => r.id}
      cols={cols}
      size={64}
      selected={(r) => r.id === mine}
      empty="No standings yet."
      onSelectRow={(r) => {
        const team = e.teams.find((t) => t.id === r.id);
        if (team) visitTeam(e, team);
      }}
    />
  );
}
/** Games under the day they are played: away team, score, home team */
export function Games({
  l,
  e,
  list,
  team,
  label,
  day = true,
}: {
  l: League;
  e: Entry;
  list: Fixture[];
  team?: string;
  label: string;
  /** Left out where the day is a heading already */
  day?: boolean;
}) {
  const days = [...new Set(list.map((g) => g.date))];
  const dialog = useRef<HTMLDialogElement>(null);
  const [selected, select] = useState<Fixture>();
  useLayoutEffect(() => {
    if (selected) dialog.current?.showModal();
  }, [selected]);
  const game =
    e.kind === "cup" && selected?.score
      ? l.cup?.games.find((g) => g.id === selected.id && g.score)
      : undefined;
  const name = (id: string) => e.teams.find((t) => t.id === id)?.name ?? id;
  return (
    <>
      <table className="fx-table fx-worldgames" aria-label={label}>
        <colgroup>
          <col />
          <col className="fx-worldscore" />
          <col />
        </colgroup>
        {days.map((d) => (
          <tbody key={d}>
            {day && (
              <tr className="fx-worldday">
                <th colSpan={3} scope="rowgroup" data-text>
                  {shortDate(d)}
                </th>
              </tr>
            )}
            {list
              .filter((g) => g.date === d)
              .map((g) => (
                <tr key={g.id}>
                  <td data-text>
                    <TeamButton l={l} e={e} id={g.away} size={20} here={g.away === team} />
                  </td>
                  <td>
                    <button
                      className="fixture-link"
                      aria-label={`Game details: ${name(g.away)} at ${name(g.home)}, ${g.date}`}
                      onClick={() => {
                        select(g);
                      }}
                    >
                      {g.score ? (
                        <b>
                          {g.score[1]}–{g.score[0]}
                          {g.finish !== "REG" && <small> {g.finish}</small>}
                        </b>
                      ) : (
                        <span className="fx-muted">at</span>
                      )}
                    </button>
                    {g.stage && g.stage !== "Group" && (
                      <small className="fx-muted">{g.stage}</small>
                    )}
                  </td>
                  <td data-text>
                    <TeamButton l={l} e={e} id={g.home} size={20} here={g.home === team} />
                  </td>
                </tr>
              ))}
          </tbody>
        ))}
      </table>
      <dialog
        ref={dialog}
        className="world-fixture"
        onClose={() => select(undefined)}
        aria-label="Game details"
        onKeyDown={(ev) => ev.stopPropagation()}
      >
        {selected && (
          <>
            <h2>{e.name}</h2>
            <p>
              {shortDate(selected.date)}, {selected.date.slice(0, 4)}{" "}
              {selected.stage && " · " + selected.stage} ·{" "}
              {selected.score
                ? "Final" +
                  (selected.finish && selected.finish !== "REG" ? " · " + selected.finish : "")
                : !upcoming(l, e, selected)
                  ? "Score unavailable"
                  : "Scheduled"}
            </p>
            {[selected.away, selected.home].map((id, i) => (
              <div className="fixture-side" key={id}>
                <span onClick={() => dialog.current?.close()}>
                  <TeamButton l={l} e={e} id={id} />
                </span>
                <strong>{selected.score?.[1 - i] ?? (i ? "Home" : "Away")}</strong>
              </div>
            ))}
            {selected.score && !game && (
              <p className="fx-muted">No individual box score is available.</p>
            )}
            <footer>
              {game && (
                <button
                  onClick={() => {
                    dialog.current?.close();
                    void replayGame(game);
                  }}
                >
                  Watch game
                </button>
              )}
              <button onClick={() => dialog.current?.close()}>Close</button>
            </footer>
          </>
        )}
      </dialog>
    </>
  );
}
export const byDate = (a: Fixture, b: Fixture) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
