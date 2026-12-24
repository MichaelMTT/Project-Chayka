import { useRef } from "react";
import { Crest } from "../components/Artwork";
import { CardStats } from "../components/CardStats";
import { PhotoControls } from "../components/PhotoControls";
import { CardHero, CardSkills } from "../components/PlayerCard";
import PlayerEditor from "../components/PlayerEditor";
import { ProfileEquipment } from "../components/ProfileEquipment";
import { useSort, type Column } from "../components/SortHeading";
import { useWatchlist } from "../components/WatchControls";
import { rates } from "../models/analytics.mjs";
import { injuryText } from "../models/feedback.mjs";
import {
  age,
  breakdown,
  categories,
  fmt,
  goalie,
  leagues,
  seasonName,
  skater,
} from "../models/format";
import type { League, Player } from "../types";

export function Profile({
  d,
  p,
  close,
  saved,
}: {
  saved?: string;
  d: League;
  p: Player;
  close: () => void;
}) {
  const editing = sessionStorage.getItem("blue-edit-mode") === "on";
  const profilePage = useRef<HTMLElement>(null);
  function dismiss() {
    const editor = profilePage.current?.querySelector(".editbox");
    if (editor?.getAttribute("aria-busy") === "true") return;
    if (
      editor?.getAttribute("data-dirty") === "true" &&
      !window.confirm("Discard pending player edits?")
    )
      return;
    close();
  }
  const watch = useWatchlist(d);
  const tracked = watch.players.includes(p);
  return (
    <main ref={profilePage} className="work profile profile-page player-card">
      <div className="pc-actions">
        <button onClick={dismiss}>← Back</button>
        <details>
          <summary>Watchlists</summary>
          {watch.controls}
        </details>
        {watch.active && (
          <button className="watchPlayer" aria-pressed={tracked} onClick={() => watch.toggle(p)}>
            {tracked ? "Remove from watchlist" : "Add to watchlist"}
          </button>
        )}
      </div>
      {saved && <p role="status">{saved}</p>}
      <CardHero p={p} d={d} years={age(p, d)} contract={breakdown(p)} />
      {p.injury && <p className="notice">{injuryText(p.injury)}</p>}
      {editing && <>
        <p>Changing potential does not recalculate overall. Load the edited manual slot and check Player Info.
          {(age(p, d) ?? 0) >= 27 && " For players 27 and older, NHL 27 can show a different potential from the stored one."}
        </p>
        <PlayerEditor d={d} p={p} />
      </>}
      <CardSkills p={p} />
      <CardStats d={d} p={p} categories={categories} seasonName={seasonName}>
        {(lines) => [false, true].map((g) => {
          const rows = lines.filter((l) => l.goalie === g).map(rates);
          return rows.length > 0 && <SeasonTable key={String(g)} d={d} rows={rows} columns={Object.entries(g ? goalie : skater)} />;
        })}
      </CardStats>
      {editing && <details className="pc-tools">
        <summary>Appearance and equipment</summary>
        <PhotoControls p={p} version={d.version} />
        <ProfileEquipment p={p} version={d.version} />
      </details>}
    </main>
  );
}

function SeasonTable({ d, rows, columns }: { d: League; rows: ReturnType<typeof rates>[]; columns: [string, string][] }) {
  const stage = (l: (typeof rows)[number]) => `${leagues[l.league] ?? "League " + l.league} ${(categories[l.game_type] ?? String(l.game_type)).toLowerCase()}`;
  const { rows: sorted, headings } = useSort(rows, [
    { key: "season", label: "Season", value: (l) => l.year },
    { key: "stage", text: true, label: "League", value: stage },
    { key: "club", text: true, label: "Club", value: (l) => d.teams[l.team] },
    ...columns.map(([key, label]): Column<(typeof rows)[number]> => ({ key, label, value: (l) => l.values[key] })),
  ]);
  return <div className="sheet"><table><thead><tr>{headings}</tr></thead><tbody>
    {sorted.map((l) => <tr key={[l.year, l.league, l.team, l.game_type].join("/")}>
      <td>{seasonName(l.year)}</td><td>{stage(l)}</td>
      <td><span className="club-cell"><Crest d={d} team={l.team} />{d.teams[l.team] ?? "—"}</span></td>
      {columns.map(([k]) => <td key={k}>{fmt(k, l.values[k])}</td>)}
    </tr>)}
  </tbody></table></div>;
}
