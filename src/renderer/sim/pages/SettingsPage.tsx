import { engine } from "../engine/registry.mts";
import { money, seasonLabel } from "../franchise/core.mts";
import { csvColumns, rosterFileFrom } from "../franchise/importer.mts";
import type { League } from "../franchise/types.mts";
import { ArtFolder } from "../ui/ArtFolder";
import { Backups } from "../ui/Backups";
import { act, download, leave, showRecaps, useFranchise } from "../ui/store";

export function SettingsPage({ l }: { l: League }) {
  const { info } = engine();
  const recaps = useFranchise((s) => s.recaps);
  const c = l.config;
  return (
    <main className="work fx-page">
      <h1>Settings</h1>
      <div className="fx-columns">
        <section>
          <h2>Career</h2>
          <p>Your career saves on this computer after every change.</p>
          <div className="fx-actions">
            <button
              className="primary"
              onClick={() => download(`${c.name} ${l.date}.json`, JSON.stringify(l))}
            >
              Export career
            </button>
            <button onClick={() => void leave()}>Close career</button>
          </div>
          <p className="fx-muted">
            Replays of your games stay on this computer and are not part of the export.
          </p>
          <p className="fx-muted">
            The game also keeps earlier copies of the career, one a month and one at each new phase.
          </p>
          <Backups key={l.date} id={l.id} />
          <h2>Roster file</h2>
          <p>Export this league's clubs and players, edit the file, and use it for a new career.</p>
          <div className="fx-actions">
            <button
              onClick={() =>
                download(`${c.name} roster.json`, JSON.stringify(rosterFileFrom(l), null, 1))
              }
            >
              Export rosters
            </button>
            <button
              onClick={() =>
                download(
                  "Project Chayka roster template.csv",
                  csvColumns.join(",") + "\n",
                  "text/csv",
                )
              }
            >
              CSV template
            </button>
          </div>
        </section>
        <section>
          <h2>Your own pictures</h2>
          <ArtFolder l={l} />
          <h2>After simulating</h2>
          <label className="fx-check">
            <input
              type="checkbox"
              checked={recaps}
              onChange={(e) => showRecaps(e.target.checked)}
            />
            Show a recap
          </label>
          <h2>Commissioner tools</h2>
          <label className="fx-check">
            <input
              type="checkbox"
              checked={!!c.commissioner}
              onChange={(e) =>
                act((n) => ({ ...n, config: { ...n.config, commissioner: e.target.checked } }))
              }
            />
            Let me edit contract clauses on player pages
          </label>
          <h2>Simulation engine</h2>
          <dl className="fx-facts">
            <div>
              <dt>Engine</dt>
              <dd>
                {info.name} {info.version}
              </dd>
            </div>
            <div>
              <dt>Coaching it models</dt>
              <dd>
                {info.models
                  .map(
                    (m) =>
                      ({
                        tactics: "Tactics",
                        lines: "Lines",
                        matching: "Line matching",
                        instruction: "Player instructions",
                        goalie: "Goalie changes",
                        "empty-net": "Empty net",
                        timeout: "Timeouts",
                      })[m] ?? m,
                  )
                  .join(", ") || "None"}
              </dd>
            </div>
          </dl>
          {info.preview && (
            <p className="fx-alert">
              Results and statistics come from a stand-in engine. They are not validated.
            </p>
          )}
          <h2>Game keys</h2>
          <dl className="fx-facts">
            {[
              ["Space", "Play or pause"],
              ["Left, right", "Back or forward 10 seconds"],
              ["+, -", "Faster or slower"],
              ["C", "Next camera"],
              ["N", "Player names"],
              ["Ctrl K", "Find a player"],
            ].map(([k, v]) => (
              <div key={k}>
                <dt>{v}</dt>
                <dd>{k}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section>
          <h2>League rules</h2>
          <dl className="fx-facts">
            {[
              ["Season", seasonLabel(l.season)],
              ["Clubs", c.clubs],
              ["Games", c.games],
              ["Salary cap", money(c.cap)],
              ["Cap floor", money(c.floor)],
              [
                "Cap growth",
                `${c.capGrowth ?? 0}%${c.capPath === "Varied" ? " on average" : " every year"}`,
              ],
              ["Minimum salary", money(c.minimum)],
              ["Roster", c.roster],
              ["Playoffs", `${c.playoffClubs} clubs, best of ${c.bestOf}`],
              ["Draft", c.draftRounds + " rounds"],
              ["Injuries", c.injuries ? "On" : "Off"],
              ["Players", l.source.label],
              ["Differences from real ratings", c.variation ?? "Real"],
            ].map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </main>
  );
}
