import { useRef, useState } from "react";
import { CalendarDays, Users, Trophy, Settings2 } from "lucide-react";
import {
  availableClubs,
  careerKey,
  commitResult,
  replayMatch,
  completeDay,
  newCareer,
  nextDay,
  overall,
  readCareer,
  setTactic,
  simulate,
  standings,
  type Career,
  type Club,
  type Fixture,
  type Match,
  type Tactic,
} from "./standalone.mjs";
import { Spectator } from "./Spectator";

function ClubMark({ club }: { club: Club }) {
  return (
    <span className="sa-mark" style={{ background: club.color }}>
      {club.short}
    </span>
  );
}
const initial = () => {
  try {
    return { career: readCareer(localStorage.getItem(careerKey)), error: "" };
  } catch {
    return {
      career: null,
      error:
        "The saved career could not be read. It is preserved until you explicitly start a new one.",
    };
  }
};
export function Standalone({ onBack }: { onBack?: () => void }) {
  const [state, setState] = useState(initial);
  const career = state.career;
  const [clubId, setClubId] = useState(availableClubs()[0].id);
  const [page, setPage] = useState<"Career" | "Roster" | "Standings">("Career");
  const [match, setMatch] = useState<{ fixture: Fixture; match: Match } | null>(null);
  const [demo, preview] = useState(false);
  const [error, setError] = useState("");
  const importFile = useRef<HTMLInputElement>(null);
  function save(c: Career) {
    try {
      localStorage.setItem(careerKey, JSON.stringify(c));
      setState({ career: c, error: "" });
      setError("");
      return true;
    } catch {
      setError("Could not save the career. No changes were recorded.");
      return false;
    }
  }
  function exportCareer() {
    if (!career) return;
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(career, null, 2)], { type: "application/json" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "blue-line-career.json";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function importCareer(file?: File) {
    if (!file) return;
    try {
      if (file.size > 5 * 1024 * 1024) throw Error("Career file exceeds 5 MB.");
      const restored = readCareer(await file.text());
      if (!restored) throw Error("Empty career file.");
      if (
        (career || state.error) &&
        !window.confirm("Replace the current standalone career with this file?")
      )
        return;
      if (save(restored)) setPage("Career");
    } catch (e) {
      setError("Career import rejected: " + String(e));
    }
  }
  const controlled = career?.clubs.find((c) => c.id === career.controlled);
  const day = career ? nextDay(career) : null;
  const club = (id: string) => career!.clubs.find((c) => c.id === id)!;
  const schedule =
    career?.fixtures.filter((f) => f.home === career.controlled || f.away === career.controlled) ??
    [];
  const records = career ? standings(career) : [];
  const own = records.find((r) => r.clubId === career?.controlled);
  if (demo) {
    const example = newCareer("nor", 47),
      fixture = example.fixtures[0];
    return (
      <div className="sa-app">
        <Spectator
          career={example}
          fixture={fixture}
          match={simulate(example, fixture)}
          onBack={() => preview(false)}
        />
      </div>
    );
  }
  return (
    <div
      className="sa-app"
      style={
        {
          "--club-accent":
            controlled?.color ?? availableClubs().find((c) => c.id === clubId)?.color,
        } as React.CSSProperties
      }
    >
      <input
        ref={importFile}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={(e) => {
          void importCareer(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <header className="sa-header">
        <div className="sa-brand">
          <div className="sa-brand-symbol">BL</div>
          <div>
            <strong>BLUE LINE</strong>
            <span>CAREER MODE</span>
          </div>
        </div>
        <div className="sa-header-actions">
          {controlled && (
            <>
              <ClubMark club={controlled} />
              <strong>{controlled.name}</strong>
            </>
          )}
          {onBack && (
            <button
              onClick={() => {
                if (
                  !match ||
                  career?.results.some((r) => r.fixtureId === match.fixture.id) ||
                  window.confirm("Leave this match without recording its result?")
                )
                  onBack();
              }}
            >
              Companion mode
            </button>
          )}
        </div>
      </header>
      {(state.error || error) && (
        <div className="sa-error" role="alert">
          {error || state.error}
        </div>
      )}
      {!career ? (
        <main className="sa-main sa-start">
          <div className="sa-start-heading">
            <small>STANDALONE CAREER</small>
            <h1>Choose your club</h1>
            <p>Six clubs · Ten rounds · Home and away</p>
          </div>
          <section className="sa-panel">
            <div className="sa-clubs">
              {availableClubs().map((c) => (
                <button
                  key={c.id}
                  className={clubId === c.id ? "sa-chosen" : ""}
                  aria-pressed={clubId === c.id}
                  onClick={() => setClubId(c.id)}
                >
                  <ClubMark club={c} />
                  <strong>{c.name}</strong>
                </button>
              ))}
            </div>
            <button
              className="primary"
              onClick={() => {
                if (!state.error || window.confirm("Replace unreadable standalone career data?"))
                  save(newCareer(clubId, Date.now() >>> 0));
              }}
            >
              Start career
            </button>{" "}
            <button onClick={() => preview(true)}>Watch demo</button>{" "}
            <button onClick={() => importFile.current?.click()}>Import career</button>
          </section>
        </main>
      ) : match ? (
        <Spectator
          career={career}
          fixture={match.fixture}
          match={match.match}
          onBack={() => setMatch(null)}
          onRecord={
            career.results.some((r) => r.fixtureId === match.fixture.id)
              ? undefined
              : () => {
                  try {
                    if (save(commitResult(career, match.fixture, match.match.result)))
                      setMatch(null);
                  } catch (e) {
                    setError(String(e));
                  }
                }
          }
        />
      ) : (
        <main className="sa-main">
          <div className="sa-title">
            <div>
              <small>SEASON 1</small>
              <h1>{page === "Career" ? "Club overview" : page}</h1>
            </div>
            <span className="sa-round">
              {day ? "Round " + day + " / " + career.fixtures.at(-1)!.day : "Season complete"}
            </span>
          </div>
          <div className="sa-nav">
            {(
              [
                ["Career", CalendarDays],
                ["Roster", Users],
                ["Standings", Trophy],
              ] as const
            ).map(([label, Icon]) => (
              <button
                key={label}
                aria-current={page === label ? "page" : undefined}
                onClick={() => setPage(label)}
              >
                <Icon size={17} />
                {label}
              </button>
            ))}
          </div>
          {page === "Career" && (
            <>
              <div className="sa-kpis">
                <section>
                  <span>RECORD</span>
                  <strong>
                    {own?.w}-{own?.l}-{own?.otl}
                  </strong>
                </section>
                <section>
                  <span>LEAGUE POSITION</span>
                  <strong>#{records.findIndex((r) => r.clubId === career.controlled) + 1}</strong>
                </section>
                <section>
                  <span>POINTS</span>
                  <strong>{own?.pts}</strong>
                </section>
                <section>
                  <span>GOAL DIFFERENTIAL</span>
                  <strong>{(own?.gf ?? 0) - (own?.ga ?? 0)}</strong>
                </section>
              </div>
              <div className="sa-career-grid">
                <section className="sa-panel">
                  <div className="sa-panel-title">
                    <h2>{day ? "Round " + day + " fixtures" : "Season complete"}</h2>
                    <button disabled={day === null} onClick={() => save(completeDay(career))}>
                      Simulate remaining round
                    </button>
                  </div>
                  {career.fixtures
                    .filter((f) => f.day === day)
                    .map((f) => {
                      const result = career.results.find((r) => r.fixtureId === f.id);
                      return (
                        <div key={f.id} className="sa-fixture">
                          <div>
                            <ClubMark club={club(f.home)} />
                            <span>{club(f.home).name}</span>
                          </div>
                          <strong>{result ? result.home + " – " + result.away : "vs"}</strong>
                          <div>
                            <ClubMark club={club(f.away)} />
                            <span>{club(f.away).name}</span>
                          </div>
                          <button
                            disabled={!!result}
                            onClick={() => setMatch({ fixture: f, match: simulate(career, f) })}
                          >
                            {result ? "Played" : "Watch match"}
                          </button>
                        </div>
                      );
                    })}
                  {!day && (
                    <p>
                      All regular-season fixtures have been completed. View the final standings.
                    </p>
                  )}
                </section>
                <section className="sa-panel">
                  <h2>
                    <Settings2 size={18} /> Tactical approach
                  </h2>
                  <p className="sa-muted">Changes apply to future fixtures.</p>
                  <div className="sa-tactics">
                    {(["Balanced", "Pressure", "Counter"] as Tactic[]).map((t) => (
                      <button
                        key={t}
                        aria-pressed={career.tactics[career.controlled] === t}
                        onClick={() => save(setTactic(career, t))}
                      >
                        <strong>{t}</strong>
                        <span>
                          {t === "Balanced"
                            ? "Standard possession and shot selection."
                            : t === "Pressure"
                              ? "More offensive-zone time and attempts; more risk."
                              : "Fewer attacks; improved finishing opportunities."}
                        </span>
                      </button>
                    ))}
                  </div>
                </section>
              </div>
              <section className="sa-panel">
                <h2>Club schedule</h2>
                <table>
                  <thead>
                    <tr>
                      <th>Round</th>
                      <th>Opponent</th>
                      <th>Venue</th>
                      <th>Result</th>
                    </tr>
                  </thead>
                  <tbody>
                    {schedule.map((f) => {
                      const home = f.home === career.controlled;
                      const opponent = club(home ? f.away : f.home);
                      const r = career.results.find((r) => r.fixtureId === f.id);
                      return (
                        <tr key={f.id}>
                          <td>{f.day}</td>
                          <td>{opponent.name}</td>
                          <td>{home ? "Home" : "Away"}</td>
                          <td>
                            {r
                              ? (home ? r.home + "–" + r.away : r.away + "–" + r.home) +
                                " " +
                                r.finish
                              : "Scheduled"}{" "}
                            {r?.tactics && (
                              <button
                                onClick={() => {
                                  const replay = replayMatch(career, f);
                                  if (replay) setMatch({ fixture: f, match: replay });
                                  else setError("Replay unavailable for this result.");
                                }}
                              >
                                Replay
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </section>
            </>
          )}
          {page === "Roster" && (
            <section className="sa-panel">
              <h2>{controlled?.name} roster</h2>
              <table>
                <thead>
                  <tr>
                    {[
                      "Player",
                      "Pos",
                      "Age",
                      "OVR",
                      "Offense",
                      "Defense",
                      "Skating",
                      "Salary",
                      "Years",
                      "Goals",
                    ].map((x) => (
                      <th key={x}>{x}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {career.players
                    .filter((p) => p.clubId === career.controlled)
                    .map((p) => (
                      <tr key={p.id}>
                        <td>{p.name}</td>
                        <td>{p.position}</td>
                        <td>{p.age}</td>
                        <td>{overall(p)}</td>
                        <td>{p.offense}</td>
                        <td>{p.defense}</td>
                        <td>{p.skating}</td>
                        <td>${p.salary.toLocaleString()}</td>
                        <td>{p.years}</td>
                        <td>
                          {
                            career.results
                              .flatMap((r) => r.goals)
                              .filter((g) => g.playerId === p.id).length
                          }
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </section>
          )}
          {page === "Standings" && (
            <section className="sa-panel">
              <h2>League standings</h2>
              <table>
                <thead>
                  <tr>
                    {["#", "Club", "GP", "W", "L", "OTL", "PTS", "GF", "GA"].map((x) => (
                      <th key={x}>{x}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {records.map((r, i) => (
                    <tr key={r.clubId} className={r.clubId === career.controlled ? "selected" : ""}>
                      <td>{i + 1}</td>
                      <td>
                        <ClubMark club={club(r.clubId)} /> {club(r.clubId).name}
                      </td>
                      {[r.gp, r.w, r.l, r.otl, r.pts, r.gf, r.ga].map((v, i) => (
                        <td key={i}>{v}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}
          <footer className="sa-footer">
            <span>Career saved locally · 10-round regular season</span>
            <div className="sa-footer-actions">
              <button onClick={exportCareer}>Export career</button>
              <button onClick={() => importFile.current?.click()}>Import career</button>
              <button
                onClick={() => {
                  if (window.confirm("Start over? This replaces this standalone career only.")) {
                    if (save(newCareer(career.controlled, Date.now() >>> 0))) setPage("Career");
                  }
                }}
              >
                Restart career
              </button>
            </div>
          </footer>
        </main>
      )}
    </div>
  );
}
