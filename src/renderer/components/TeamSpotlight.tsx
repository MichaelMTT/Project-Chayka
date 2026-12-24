import { useMemo, type CSSProperties, type ReactNode } from "react";
import { ordinal, rankedRates, RATES, showRate } from "../models/boxScore.mts";
import { clubField } from "../models/clubColors.mts";
import { clubResult } from "../models/gameContext.mjs";
import { shortDay } from "../models/matchStyle";
import { nameParts } from "../models/nhlClubs.mjs";
import { TeamHubLink } from "../pages/TeamHub";
import type { League, Player } from "../types";
import { Crest } from "./Artwork";

/** A club's record, form and league ranks, beside the team table. */
export function TeamSpotlight({ d, team, open, children }: { d: League; team: number; open: (p: Player) => void; children?: ReactNode }) {
  const { table, place } = useMemo(() => rankedRates(d, false), [d]);
  const { place: city, nickname } = nameParts(d.teams[team]);
  const record = d.overview.season.records.find((r) => r.team === team);
  const last = d.overview.season.games.filter((g) => !g.preseason && clubResult(g, team)).slice(-5);
  return <aside className="spotlight" aria-label="Club card" style={{ "--spot": clubField(d.teams[team]) } as CSSProperties}>
    <div className="spot-hero spot-club"><Crest d={d} team={team} />
      <div><span>{city}</span><h2>{nickname}</h2>{record && <p><b>{record.wins}–{record.losses}–{record.otl}</b>{record.points} points</p>}</div></div>
    <dl className="rank-list">{RATES.map(({ key, label }) => { const n = place(team, key); return <div key={key}>
      <dt>{label}</dt><dd>{showRate(key, table.get(team)?.[key] ?? null)}</dd><dd data-top={!!n && n <= 10}>{n ? ordinal(n) : "—"}</dd></div>; })}</dl>
    <ol className="last-five" aria-label="Last five games">{last.map((g) => { const r = clubResult(g, team)!; return <li key={g.day} data-outcome={r.outcome} title={`${shortDay(g.day)} ${r.home ? "vs" : "at"} ${d.teams[r.opponent]}`}>
      <Crest d={d} team={r.opponent} /><b>{r.scored}–{r.allowed}</b></li>; })}</ol>
    <div className="spot-actions">{children}<TeamHubLink d={d} team={team} open={open} /></div>
  </aside>;
}
