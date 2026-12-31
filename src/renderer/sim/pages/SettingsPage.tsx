import { TickerSpeed } from "../ui/Ticker";
import { useLayoutEffect, useRef, useState } from "react";
import { engine } from "../engine/registry.mts";
import { money, seasonLabel } from "../franchise/core.mts";
import { csvColumns, rosterFileFrom } from "../franchise/importer.mts";
import type { League } from "../franchise/types.mts";
import { Grid, Panel, Top } from "../ui/Layout";
import { ArtFolder, CareerArtwork } from "../ui/ArtFolder";
import { Backups } from "../ui/Backups";
import { Tabs } from "../ui/parts";
import { act, download, leave, showRecaps, useFranchise } from "../ui/store";
import { useMotionPreference } from "../ui/motion";
import "./settings.css";

const scopes = ["This career", "App settings"] as const;

export function SettingsPage({ l, onBack }: { l?: League; onBack?: () => void }) {
  const [scope, setScope] = useState<(typeof scopes)[number]>(l ? "This career" : "App settings");
  const page = useRef<HTMLElement>(null);
  const launchedFromMenu = !l;
  useLayoutEffect(() => {
    if (launchedFromMenu) page.current?.focus({ preventScroll: true });
  }, [launchedFromMenu]);
  const career = l && scope === "This career";
  return (
    <main
      className={`work fx-page fx-settings${l ? "" : " fx-start"}`}
      ref={page}
      tabIndex={l ? undefined : -1}
    >
      <Top
        title="Settings"
        note={
          career
            ? "Changes to this career save automatically."
            : "Applies to all careers on this computer."
        }
        tabs={l && <Tabs list={scopes} value={scope} onChange={setScope} label="Settings scope" />}
      >
        {onBack && <button onClick={onBack}>Back to main menu</button>}
      </Top>
      {career ? <CareerSettings l={l} /> : <AppSettings />}
    </main>
  );
}

function AppSettings() {
  const recaps = useFranchise((s) => s.recaps);
  const reduce = useMotionPreference((s) => s.reduce);
  const setReduce = useMotionPreference((s) => s.setReduce);
  return (
    <Grid className="fx-settings-grid">
      <Panel title="Display">
        <label className="fx-check">
          <input type="checkbox" checked={reduce} onChange={(e) => setReduce(e.target.checked)} />
          Always reduce interface motion
        </label>
        <p className="fx-muted">
          Reduces menu animation and pauses the league ticker. The game also follows your system’s
          reduced motion preference.
        </p>
        <TickerSpeed />
        <h3>After simulating</h3>
        <label className="fx-check">
          <input type="checkbox" checked={recaps} onChange={(e) => showRecaps(e.target.checked)} />
          Show a recap
        </label>
      </Panel>
      <Panel title="Artwork">
        <ArtFolder />
      </Panel>
      <Panel title="Controls">
        <h3>Career</h3>
        <dl className="fx-facts">
          <div>
            <dt>Find a player or team</dt>
            <dd>Ctrl+K</dd>
          </div>
          <div>
            <dt>Back</dt>
            <dd>Alt+Left or mouse Back</dd>
          </div>
        </dl>
        <h3>Game viewer</h3>
        <dl className="fx-facts">
          {[
            ["Space", "Play or pause"],
            ["Left, right", "Back or forward 10 seconds"],
            ["+, −", "Faster or slower"],
            ["C", "Next camera"],
            ["N", "Player names"],
            ["H", "Next moment"],
          ].map(([k, v]) => (
            <div key={k}>
              <dt>{v}</dt>
              <dd>{k}</dd>
            </div>
          ))}
        </dl>
      </Panel>
    </Grid>
  );
}

function CareerSettings({ l }: { l: League }) {
  const c = l.config;
  return (
    <Grid className="fx-settings-grid">
      <Grid rows="minmax(0,1.35fr) minmax(0,1fr)">
        <Panel title="Career files and backups">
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
            Import a career from the main menu. Replays stay on this computer and are not included
            in the export.
          </p>
          <p className="fx-muted">
            The game keeps an earlier copy each month and at the start of each new phase.
          </p>
          <Backups key={l.date} id={l.id} open />
        </Panel>
        <Panel title="Roster files">
          <p>
            A roster file starts a new career. JSON includes current trade and movement clauses.
            Modified clauses keep the list size only. Future clauses, extensions and retained salary
            are omitted. CSV has no clauses.
          </p>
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
          <p className="fx-muted">
            Moving a Blue Line career? Export it in Blue Line Settings, then choose Import a career
            on the Project Chayka main menu.
          </p>
        </Panel>
      </Grid>
      <Panel title="Career options">
        <h3>Commissioner tools</h3>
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
        <CareerArtwork l={l} />
        <EngineDetails />
      </Panel>
      <Panel title="League rules">
        <dl className="fx-facts fx-spread">
          {[
            ["Season", seasonLabel(l.season)],
            ["Teams", c.clubs],
            ["Games per team", c.games],
            ["Salary cap", money(c.cap)],
            ["Cap floor", money(c.floor)],
            [
              "Cap growth",
              `${c.capGrowth ?? 0}%${c.capPath === "Varied" ? " on average" : " every year"}`,
            ],
            ["Minimum salary", money(c.minimum)],
            ["Roster size", c.roster],
            ["Playoffs", `${c.playoffClubs} teams, best of ${c.bestOf}`],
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
      </Panel>
    </Grid>
  );
}

function EngineDetails() {
  const { info } = engine();
  return (
    <>
      <h3>Simulation engine</h3>
      <dl className="fx-facts">
        <div>
          <dt>Engine</dt>
          <dd>
            {info.name} {info.version}
          </dd>
        </div>
        <div>
          <dt>Coaching options</dt>
          <dd>
            {info.models
              .map(
                (m) =>
                  ({
                    tactics: "Team systems",
                    lines: "Lines",
                    "next-unit": "Next change",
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
    </>
  );
}
