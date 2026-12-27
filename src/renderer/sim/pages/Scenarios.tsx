import { useMemo } from "react";
import {
  ageOf,
  averageOverall,
  clubName,
  clubOf,
  money,
  overall,
  roster,
} from "../franchise/core.mts";
import { payroll } from "../franchise/market.mts";
import {
  goalOf,
  ranked,
  scenarioOf,
  scenarios,
  scenarioText,
  startScenario,
} from "../franchise/scenarios.mts";
import type { Config, League } from "../franchise/types.mts";
import { Grid, Panel } from "../ui/Layout";
import { PlayerList } from "../ui/PlayerCard";
import { Crest } from "../ui/parts";
import { enter, useFranchise } from "../ui/store";

export const ownRules = "Your own rules";
/** The choices at the top of New career */
export const starts = [ownRules, ...scenarios.map((s) => s.name)];

/** What a scenario asks and the club it gives, before the career starts */
export function ScenarioStart({
  name,
  config,
  make,
  onBack,
}: {
  name: string;
  config: Config;
  make: (config: Config, user?: string) => League;
  onBack: () => void;
}) {
  const s = scenarios.find((x) => x.name === name)!;
  const busy = useFranchise((x) => x.busy);
  const { l, error } = useMemo(() => {
    try {
      return { l: startScenario(s.id, config, make), error: "" };
    } catch (e) {
      return { l: null, error: e instanceof Error ? e.message : String(e) };
    }
    // `make` is new on each render and follows from the league it makes.
  }, [s, config]);
  const own = l && roster(l, l.user);
  return (
    <Grid cols="minmax(0,1.2fr) minmax(0,1fr)" className="fx-scenario">
      <Panel title={goalOf(s)}>
        <p>{s.start}</p>
        <p className="fx-muted">
          {s.era
            ? "The clubs and players are invented. Scoring, the salary cap, contracts, rosters and the draft are today's."
            : `Today's rules, with ${s.rules?.clubs ?? config.clubs} clubs and ${config.games} games.`}{" "}
          The career goes on after the last season of the scenario.
        </p>
        {l && own && (
          <>
            <div className="fx-champion">
              <Crest club={clubOf(l, l.user)} size={130} />
              <div>
                <strong>{clubName(clubOf(l, l.user))}</strong>
                <span>
                  Ranked {ranked(l).indexOf(l.user) + 1} of {l.clubs.length} by strength
                </span>
              </div>
            </div>
            <dl className="fx-facts">
              <div>
                <dt>Average overall</dt>
                <dd>{averageOverall(l, l.user).toFixed(1)}</dd>
              </div>
              <div>
                <dt>Average age</dt>
                <dd>{(own.reduce((n, p) => n + ageOf(l, p), 0) / own.length).toFixed(1)}</dd>
              </div>
              <div>
                <dt>Cap space</dt>
                <dd>{money(payroll(l, l.user).space)}</dd>
              </div>
              <div>
                <dt>First-round picks, next three drafts</dt>
                <dd>{l.picks.filter((p) => p.round === 1 && p.owner === l.user).length}</dd>
              </div>
            </dl>
          </>
        )}
        {error && (
          <p className="fx-alert" role="alert">
            {error}
          </p>
        )}
        <div className="fx-actions">
          <button className="primary" disabled={!l || !!busy} onClick={() => l && enter(l)}>
            Start career
          </button>
          <button onClick={onBack}>Back</button>
        </div>
      </Panel>
      <Panel title="Best players of the club">
        {l && own && (
          <div inert>
            <PlayerList
              l={l}
              list={[...own].sort((a, b) => overall(b) - overall(a)).slice(0, 12)}
              about={(p) => `${p.position}, ${ageOf(l, p)} years old`}
            />
          </div>
        )}
      </Panel>
    </Grid>
  );
}
/** The goal on the Home page. Nothing in a career without a scenario. */
export function ScenarioStatus({ l }: { l: League }) {
  const s = scenarioOf(l);
  return s ? (
    <p>
      <b>{s.name}.</b> {scenarioText(l)}
    </p>
  ) : null;
}
