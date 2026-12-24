import { useRef } from "react";
import { CardStats } from "../components/CardStats";
import { PhotoControls } from "../components/PhotoControls";
import { CardHero, CardSkills } from "../components/PlayerCard";
import PlayerEditor from "../components/PlayerEditor";
import { ProfileEquipment } from "../components/ProfileEquipment";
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
          {(age(p, d) ?? 0) >= 27 && " Exact potential can follow overall even when stored potential changes."}
        </p>
        <PlayerEditor d={d} p={p} />
      </>}
      <CardSkills p={p} />
      <CardStats d={d} p={p} categories={categories} seasonName={seasonName}>
        {(lines) => <>
        {[false, true].map((g) => {
          const rows = lines.filter((l) => l.goalie === g).map(rates);
          const columns = Object.entries(g ? goalie : skater);
          return rows.length ? (
            <div className="sheet" key={String(g)}>
              <table>
                <thead>
                  <tr>
                    <th>Season</th>
                    <th>Club</th>
                    {columns.map(([k, v]) => (
                      <th key={k}>{v}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((l, i) => (
                    <tr key={i}>
                      <td>
                        {seasonName(l.year)} ·{" "}
                        {leagues[l.league] ?? "League " + l.league}{" "}
                        {categories[l.game_type] ?? l.game_type}
                      </td>
                      <td>{d.teams[l.team] ?? "—"}</td>
                      {columns.map(([k]) => (
                        <td key={k}>{fmt(k, l.values[k])}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null;
        })}
        </>}
      </CardStats>
      {editing && <details className="pc-tools">
        <summary>Appearance and equipment</summary>
        <PhotoControls p={p} version={d.version} />
        <ProfileEquipment p={p} version={d.version} />
      </details>}
    </main>
  );
}
