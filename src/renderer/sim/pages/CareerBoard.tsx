import { gmLabel } from "../franchise/managers.mts";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { Archive, ArrowLeft, ArrowUpRight, ChevronRight, History, Trophy } from "lucide-react";
import {
  careerBoardClubs,
  careerBoardSnapshot,
  careerBoardTotals,
  careerStoryClub,
} from "../franchise/careerBoardScope.mts";
import type {
  CareerDevelopment,
  CareerDraft,
  CareerRecord,
  CareerSeason,
} from "../franchise/careerMetrics.mts";
import { DrawnFace } from "../ui/DrawnFace";
import { ageAt } from "../franchise/coach.mts";
import { clubName, longDate, seasonLabel } from "../franchise/core.mts";
import { overtimes } from "../franchise/eras.mts";
import type { CareerEntry, Saved } from "../franchise/storage.mts";
import type { League } from "../franchise/types.mts";
import { Grid, Panel, Top } from "../ui/Layout";
import { Portrait } from "../ui/PlayerCard";
import { Crest, Pick } from "../ui/parts";
import "./careerBoard.css";

type Props = {
  entries: CareerEntry[];
  saved: Saved[];
  onBack: () => void;
  onOpen: (id: string, playerId?: string) => void;
  onForget: (id: string) => void;
  onReset: () => void;
};
type Totals = ReturnType<typeof careerBoardTotals>;

const pct = (n: number | null) => (n === null ? "—" : (100 * n).toFixed(1) + "%");
const count = (n: number, noun: string) => n + " " + noun + (n === 1 ? "" : "s");
const keyOf = (s: CareerSeason) => JSON.stringify([s.careerId, s.clubId, s.season]);

function record(r: CareerRecord | null, seasons: CareerSeason[]) {
  const ot = seasons.some((s) => overtimes[s.era].loserPoint);
  const ties = seasons.some((s) => !overtimes[s.era].shootout);
  return {
    label: ["W", "L", ...(ot ? ["OTL"] : []), ...(ties ? ["T"] : [])].join("–"),
    value: r?.gp ? [r.w, r.l, ...(ot ? [r.otl] : []), ...(ties ? [r.t] : [])].join("–") : "—",
  };
}

function Scoreboard({ totals: t }: { totals: Totals }) {
  const r = record(t.regular, t.seasons);
  const postseason = t.seasons.some((s) => s.playoffs);
  const qualified = t.seasons.some((s) => s.playoffAppearance !== null);
  const partial = t.seasons.some((s) => s.completed && !s.honorsComplete);
  const rounds = t.seasons.some((s) => s.roundsWon !== null);
  return (
    <div className="cb-score">
      <div>
        <span className="cb-label">Regular season · {r.label}</span>
        <strong data-long={r.value.length > 10 || undefined}>{r.value}</strong>
        <span>
          {count(t.regular.gp, "game")}
          {t.regular.pointsPct !== null && " · " + pct(t.regular.pointsPct) + " of points"}
        </span>
      </div>
      <div>
        <span className="cb-label">Playoffs · W–L</span>
        <strong>{postseason ? t.playoffs.w + "–" + t.playoffs.l : "—"}</strong>
        <span>
          {qualified ? count(t.playoffAppearances, "berth") : "No results"}
          {rounds && " · " + count(t.roundsWon, "round") + " won"}
        </span>
      </div>
      <div data-won={t.championships > 0 || undefined}>
        <span className="cb-label">Championships</span>
        <strong>
          <Trophy aria-hidden />
          {t.championships}
        </strong>
        <span>
          {count(t.finals, "final")} ·{" "}
          {partial ? count(t.honors.length, "confirmed award") : count(t.honors.length, "award")}
        </span>
      </div>
    </div>
  );
}

function SeasonMark({
  title,
  season: s,
  show,
}: {
  title: string;
  season: CareerSeason | null;
  show: (s: CareerSeason) => void;
}) {
  if (!s?.regular)
    return (
      <div className="cb-card">
        <span className="cb-label">{title}</span>
        <span>No comparable completed season yet.</span>
      </div>
    );
  const r = record(s.regular, [s]);
  return (
    <button className="cb-card cb-mark" onClick={() => show(s)}>
      <span className="cb-label">
        {title} · {seasonLabel(s.season)}
      </span>
      <strong>{s.clubName}</strong>
      <span>
        {r.value} · {s.regular.pts} pts
      </span>
      <span className="cb-rate">
        {pct(s.regular.pointsPct)} <ChevronRight aria-hidden />
      </span>
    </button>
  );
}

function PlayerStory({
  title,
  story,
  empty,
  leagues,
  entries,
  onOpen,
  showEstimate,
}: {
  title: string;
  story: CareerDevelopment | CareerDraft | null;
  empty: string;
  leagues: Map<string, League>;
  entries: Map<string, CareerEntry>;
  showEstimate?: boolean;
  onOpen: Props["onOpen"];
}) {
  const league = story && leagues.get(story.careerId);
  const p = story && league?.players[story.playerId];
  const club = story && careerStoryClub(entries.get(story.careerId)?.snapshot, story);
  const content = (
    <>
      <span className="cb-label">{title}</span>
      {story ? (
        <>
          <span className="cb-player">
            {p && league && <Portrait p={p} l={league} size={88} />}
            <strong>{story.playerName}</strong>
          </span>
          {"improvement" in story ? (
            <>
              <b>
                +{story.improvement} overall · {story.fromOverall} → {story.toOverall}
              </b>
              <span>
                {seasonLabel(story.fromSeason)} to {seasonLabel(story.toSeason)}
              </span>
            </>
          ) : (
            <>
              <b>
                #{story.overallPick} in {story.draftYear} · {count(story.games, "game")}
              </b>
              {showEstimate && story.shortfall !== null && story.expected ? (
                <span>
                  Peak {story.observedOverall} · projected {story.expected.join("–")}
                </span>
              ) : (
                <span>{count(story.seasons, "season")} across all clubs</span>
              )}
            </>
          )}
          <span className="cb-credit">
            {club}
            {!p && " · Profile unavailable"}
          </span>
          {p && <ArrowUpRight aria-hidden />}
        </>
      ) : (
        <span>{empty}</span>
      )}
    </>
  );
  return p && story ? (
    <button
      className="cb-card cb-story"
      onClick={() => onOpen(story.careerId, story.playerId)}
      title={"Open " + story.playerName + " in this career"}
    >
      {content}
    </button>
  ) : (
    <div className="cb-card cb-story">{content}</div>
  );
}

function result(s: CareerSeason) {
  if (s.champion) return "Champions";
  if (s.runnerUp) return "Finalists";
  if (!s.completed) return "In progress";
  if (s.playoffAppearance === false) return "Missed playoffs";
  if (s.playoffAppearance === null) return "Unknown";
  return s.roundsWon === null ? "Playoffs" : count(s.roundsWon, "round") + " won";
}

function Seasons({
  totals: t,
  entries,
  leagues,
  onOpen,
}: {
  totals: Totals;
  entries: Map<string, CareerEntry>;
  leagues: Map<string, League>;
  onOpen: Props["onOpen"];
}) {
  const sameSeason = t.worstSeason && t.bestSeason && keyOf(t.worstSeason) === keyOf(t.bestSeason);
  const links = { onOpen, leagues, entries };
  const rows = useRef(new Map<string, HTMLDetailsElement>());
  function show(s: CareerSeason) {
    const row = rows.current.get(keyOf(s));
    if (row) {
      row.open = true;
      row.querySelector("summary")?.focus({ preventScroll: true });
      row.scrollIntoView({ block: "center" });
    }
  }
  return (
    <>
      {t.bestSeason ? (
        <>
          <div className="cb-pair">
            <SeasonMark
              title={sameSeason ? "Season record" : "Best season"}
              season={t.bestSeason}
              show={show}
            />
            {!sameSeason && <SeasonMark title="Worst season" season={t.worstSeason} show={show} />}
          </div>
          <p className="cb-note">
            {sameSeason
              ? "Best and worst seasons need two distinct results to compare."
              : "Ranked by points percentage above or below the league average. Win rate breaks ties."}
          </p>
        </>
      ) : (
        <p className="cb-note">
          Best and worst seasons need completed standings and a league average.
        </p>
      )}
      <div className="cb-stories">
        <PlayerStory
          title="Best development"
          story={t.development}
          {...links}
          empty="Needs a recorded gain between camps with your club."
        />
        <PlayerStory
          title="Most seasons by a pick"
          story={t.draftSuccess}
          {...links}
          empty="No eligible draft pick has a recorded playing history yet."
        />
        <PlayerStory
          title="Biggest draft miss"
          story={t.draftDisappointment}
          {...links}
          showEstimate
          empty="No qualifying miss. Requires a draft projection and several healthy seasons."
        />
      </div>
      <h2>
        Season history{" "}
        <span>
          {t.completedSeasons} completed · {t.leagueLeaders} atop the league
        </span>
      </h2>
      {!t.seasons.length && <p className="cb-note">No seasons recorded yet.</p>}
      {t.seasons.map((s) => {
        const e = entries.get(s.careerId);
        const l = leagues.get(s.careerId);
        const r = record(s.regular, [s]);
        const key = keyOf(s);
        return (
          <details
            key={key}
            className="cb-season"
            ref={(node) => {
              if (node) rows.current.set(key, node);
              else rows.current.delete(key);
            }}
          >
            <summary>
              <ChevronRight aria-hidden />
              <b>{seasonLabel(s.season)}</b>
              <span>
                {s.clubName}
                {e?.snapshot.commissioner && " · Commissioner"}
              </span>
              <span>{r.value}</span>
              <b>{pct(s.regular?.pointsPct ?? null)}</b>
              <span data-won={s.champion || undefined}>{result(s)}</span>
            </summary>
            <div className="cb-detail">
              <div className="fx-actions">
                <strong>
                  {e?.snapshot.name} · {overtimes[s.era].name}
                </strong>
                {l ? (
                  <button onClick={() => onOpen(s.careerId)}>Open career</button>
                ) : (
                  <span>{e?.status === "deleted" ? "Save deleted" : "Save unavailable"}</span>
                )}
              </div>
              <p>
                {s.regular
                  ? r.label +
                    " · " +
                    count(s.regular.gp, "game") +
                    " · " +
                    count(s.regular.pts, "point")
                  : "Regular-season record unavailable"}{" "}
                · League average {pct(s.leaguePointsPct)}
              </p>
              <p>
                Playoffs{" "}
                {s.playoffAppearance === false
                  ? "· Did not qualify"
                  : s.playoffs
                    ? s.playoffs.w + "–" + s.playoffs.l
                    : "· No recorded games"}
                {s.roundsWon !== null && " · " + count(s.roundsWon, "round") + " won"}
                {s.leagueLeader && " · First in the league"}
              </p>
              {s.playoffSeries.map((series, i) => {
                const opponent = l?.clubs.find((c) => c.id === series.opponentId);
                return (
                  <p key={i}>
                    Round {series.round}
                    {opponent && " vs " + clubName(opponent)} · {series.w}–{series.l}
                    {series.result === "in-progress" && " · In progress"}
                  </p>
                );
              })}
              {s.completed && !s.honorsComplete && <p>Some awards have no saved club.</p>}
              {s.honors.map((h, i) => (
                <div key={i} className="fx-actions">
                  <Trophy aria-hidden /> {h.name}
                  {l?.players[h.playerId] ? (
                    <button onClick={() => onOpen(s.careerId, h.playerId)}>{h.playerName}</button>
                  ) : (
                    h.playerName
                  )}
                  {h.value}
                </div>
              ))}
            </div>
          </details>
        );
      })}
    </>
  );
}

/** The launch menu supplies validated summaries and only the saves it already has in memory. */
export function CareerBoard({ entries, saved, onBack, onOpen, onForget, onReset }: Props) {
  const title = useRef<HTMLSpanElement>(null);
  const [career, setCareer] = useState("");
  const [profile, setProfile] = useState("");
  const [club, setClub] = useState("");
  const [era, setEra] = useState("");
  useLayoutEffect(() => title.current?.focus({ preventScroll: true }), []);
  const byId = useMemo(() => new Map(entries.map((e) => [e.id, e])), [entries]);
  const leagues = useMemo(() => {
    const open = new Map<string, League>();
    for (const { id, league } of saved)
      if (league && byId.get(id)?.status === "available") open.set(id, league);
    return open;
  }, [saved, byId]);

  const managers = new Map<string, string>();
  for (const entry of entries) {
    const gm = leagues.get(entry.id)?.gm;
    if (entry.gmId && gm && gm.id === entry.gmId) managers.set(entry.gmId, gm.name);
  }
  const selectedGM = managers.has(profile) ? profile : "";
  const owned = selectedGM ? entries.filter((e) => e.gmId === selectedGM) : entries;
  const clubs = [...new Set(owned.flatMap((e) => careerBoardClubs(e.snapshot)))].sort();
  const team = clubs.includes(club) ? club : "";
  const eras = [
    ...new Set(
      owned.flatMap(({ snapshot }) =>
        snapshot.seasons.filter((s) => !team || s.clubName === team).map((s) => s.era),
      ),
    ),
  ];
  const rule = eras.find((x) => x === era);
  const filters = { club: team, era: rule };
  const filtered = owned.flatMap((e) => {
    const view = careerBoardSnapshot(e.snapshot, filters);
    return view ? [{ ...e, visibleSeasons: view.seasons.length }] : [];
  });
  const selected = filtered.find((e) => e.id === career);
  const scope = selected ? [selected] : filtered;
  const t = careerBoardTotals(
    scope.map((e) => e.snapshot),
    filters,
  );
  const current = selected && leagues.get(selected.id);
  const manager = current?.gm ?? current?.coach;
  const organization = current?.clubs.find((c) => c.id === selected?.snapshot.clubId);

  return (
    <main
      className="work fx-page fx-career"
      onKeyDown={(event) => {
        if (event.key === "Escape" && !event.defaultPrevented) onBack();
      }}
    >
      <Top
        title={
          <span ref={title} tabIndex={-1}>
            My Career
          </span>
        }
        note={count(entries.length, "local career")}
      >
        {managers.size > 0 && (
          <Pick
            label="General manager"
            hide
            value={selectedGM}
            list={["", ...managers.keys()]}
            names={Object.fromEntries([["", "All GMs"], ...managers])}
            onChange={(v) => {
              setProfile(v);
              setClub("");
              setEra("");
              setCareer("");
            }}
          />
        )}
        {clubs.length > 1 && (
          <Pick
            label="Club"
            hide
            value={team}
            list={["", ...clubs]}
            names={{ "": "All clubs" }}
            onChange={(v) => {
              setClub(v);
              setEra("");
              setCareer("");
            }}
          />
        )}
        {eras.length > 1 && (
          <Pick
            label="Overtime rules"
            hide
            value={rule ?? ""}
            list={["", ...eras]}
            names={Object.fromEntries([
              ["", "All eras"],
              ...eras.map((r) => [r, overtimes[r].name]),
            ])}
            onChange={(v) => {
              setEra(v);
              setCareer("");
            }}
          />
        )}
        <button onClick={onBack}>
          <ArrowLeft aria-hidden /> Main menu
        </button>
      </Top>
      {!entries.length ? (
        <Grid>
          <Panel className="cb-empty">
            <History aria-hidden />
            <h2>No career history yet</h2>
            <p>
              Save a career to start tracking your record, playoff runs and player development on
              this computer.
            </p>
            <button onClick={onBack} className="primary">
              Back to main menu
            </button>
          </Panel>
        </Grid>
      ) : (
        <Grid className="cb-grid">
          <Panel title="Careers" className="cb-rail">
            <button className="cb-choice" aria-pressed={!selected} onClick={() => setCareer("")}>
              <History aria-hidden />
              {team || rule || selectedGM ? "Matching careers" : "All careers"} · {filtered.length}
            </button>
            {filtered.map(({ id, snapshot: s, status, legacy, visibleSeasons }) => {
              const league = leagues.get(id);
              const c = league?.clubs.find((c) => c.id === s.clubId);
              return (
                <button
                  key={id}
                  className="cb-choice"
                  aria-pressed={selected?.id === id}
                  onClick={() => setCareer(id)}
                >
                  {c ? <Crest club={c} size={72} /> : <Archive aria-hidden />}
                  <span>
                    <strong>{s.clubName}</strong>
                    {league?.gm ? (
                      <span>GM · {gmLabel(league.gm)}</span>
                    ) : (
                      league?.coach && <span>Legacy GM · {league.coach.name}</span>
                    )}
                    <span>
                      {s.startYear} start · {count(visibleSeasons, "season")}
                    </span>
                    <span>{longDate(s.date)}</span>
                    {s.commissioner && <span>Commissioner</span>}
                    {legacy && <span>Legacy career</span>}
                    {!league && (
                      <span>
                        {status === "deleted" ? "Archived · Save deleted" : "Save unavailable"}
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
            <details className="cb-policy">
              <summary>About local history</summary>
              <p>
                Each career counts once. Saving, restoring or importing the same career replaces its
                record. A new ID counts separately. Older careers with the same seed and start year
                may share an ID.
              </p>
              <p>
                Deleting a save keeps its summary. Forgetting a career or resetting the board hides
                its history until you save again. Your save files stay intact.
              </p>
              <button onClick={onReset}>Reset all history</button>
            </details>
          </Panel>
          <Panel
            key={JSON.stringify([selected?.id, team, rule])}
            className="cb-board"
            label="Career record"
          >
            <div className="cb-context">
              {current && manager && organization && (
                <DrawnFace
                  size={180}
                  className="cb-gm-face"
                  of={{
                    look: manager.look,
                    age: "age" in manager ? manager.age : ageAt(manager.birth, current.date),
                    field: organization.field,
                    trim: organization.trim,
                  }}
                />
              )}
              <h2 aria-live="polite">
                {manager
                  ? (current?.gm ? "GM · " : "Legacy GM · ") + manager.name
                  : team || selected?.snapshot.clubName || "Career totals"}{" "}
                <span>{count(t.seasonsManaged, "season")} managed</span>
              </h2>
              {selected && (
                <>
                  <button onClick={() => onForget(selected.id)}>Forget career</button>
                  {leagues.has(selected.id) && (
                    <button className="primary" onClick={() => onOpen(selected.id)}>
                      Open career
                    </button>
                  )}
                </>
              )}
            </div>
            <Scoreboard totals={t} />
            {t.gaps.length > 0 && (
              <details className="cb-gaps">
                <summary>What counts and what’s missing</summary>
                {t.gaps.map((g, i) => (
                  <p key={i}>{g}</p>
                ))}
              </details>
            )}
            <Seasons totals={t} entries={byId} leagues={leagues} onOpen={onOpen} />
          </Panel>
        </Grid>
      )}
    </main>
  );
}
