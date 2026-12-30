import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { clubName, recordText2 } from "./text";
import { dress, localTeams, looksFor, originalLooks } from "../franchise/art.mts";
import { ratingSummary } from "../franchise/localRatings.mts";
import { conferences } from "../franchise/names.mts";
import {
  challengeConfig,
  salaryLimits,
  checkConfig,
  createLeague,
  defaultConfig,
} from "../franchise/create.mts";
import { leagueFromFile, readRosterFile, type Checked } from "../franchise/importer.mts";
import { setupFor } from "../franchise/lines.mts";
import { overtimeOf, overtimes, type Overtime } from "../franchise/eras.mts";
import { goalOf, scenarios } from "../franchise/scenarios.mts";
import { variations, type Variation } from "../franchise/variation.mts";
import { backUp, checkLeague, listLeagues, loadLeague, type Saved } from "../franchise/storage.mts";
import type { Config, League } from "../franchise/types.mts";
import { ageAt, beCoach, coachProblem, isYou } from "../franchise/coach.mts";
import { longDate, clubOf, money, overall, roster, seasonLabel } from "../franchise/core.mts";
import { canUseArt, useArt } from "../ui/art";
import { Grid, Panel, Top } from "../ui/Layout";
import { MoneyInput } from "../ui/MoneyInput";
import { CoachEditor, newCoach } from "../ui/CoachEditor";
import { DrawnFace } from "../ui/DrawnFace";
import { Crest, Pick, StaffFace } from "../ui/parts";
import { Badge } from "../ui/PlayerCard";
import { Sure } from "../ui/Sure";
import { Backups } from "../ui/Backups";
import { askFirst, demo, enter, fail, remove, useFranchise } from "../ui/store";
import { ownRules, ScenarioStart } from "./Scenarios";
import { BetaUpdates } from "../ui/BetaUpdates";
import { SettingsPage } from "./SettingsPage";

export function Start() {
  const art = useArt((s) => s.art);
  /** The start chosen for a new career, or null while the careers are listed */
  const [making, setMaking] = useState<string | null>(null);
  const [settings, setSettings] = useState(false);
  const [saved, setSaved] = useState<Saved[] | null>(null);
  const settingsButton = useRef<HTMLButtonElement>(null);
  const returningFromSettings = useRef(false);
  const importButton = useRef<HTMLButtonElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const read = () =>
    listLeagues()
      .then((l) =>
        setSaved(l.sort((a, b) => (b.league?.date ?? "").localeCompare(a.league?.date ?? ""))),
      )
      .catch((e) => {
        setSaved([]);
        fail(Error("Saved careers could not be read. " + String(e)));
      });
  useEffect(() => void read(), []);
  useLayoutEffect(() => {
    if (!settings && returningFromSettings.current) {
      settingsButton.current?.focus({ preventScroll: true });
      returningFromSettings.current = false;
    }
  }, [settings]);
  if (making) return <Create first={making} onBack={() => setMaking(null)} />;
  if (settings)
    return (
      <SettingsPage
        onBack={() => {
          returningFromSettings.current = true;
          setSettings(false);
        }}
      />
    );
  return (
    <main className="work fx-page fx-start">
      <Top title="Project Chayka" note="Your careers are on this computer.">
        <button className="primary" onClick={() => setMaking(ownRules)}>
          New career
        </button>
        <button ref={importButton} onClick={() => file.current?.click()}>
          Import a career
        </button>
        <button
          onClick={() => {
            const looks = art && looksFor(art, 32);
            const teams = art && looks ? localTeams(art, looks) : undefined;
            const l = teams
              ? createLeague({ ...defaultConfig(), name: "NHL", seed: 47 }, undefined, teams)
              : createLeague({ ...defaultConfig(), clubs: 8, playoffClubs: 4, seed: 47 });
            void demo(setupFor(l, l.schedule[0]));
          }}
        >
          Play an exhibition
        </button>
        <button ref={settingsButton} onClick={() => setSettings(true)}>
          Settings
        </button>
        <input
          ref={file}
          hidden
          type="file"
          accept=".json,application/json"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (!f) return;
            try {
              const l = checkLeague(JSON.parse(await f.text()));
              const same = (await listLeagues()).find((s) => s.id === l.id);
              if (same)
                askFirst(
                  {
                    text: "You already have this career. Replace it with the file? A copy of yours is kept.",
                    yes: "Replace it",
                    run: async () => {
                      if (same.league) await backUp(same.league, "replaced");
                      enter(l);
                    },
                  },
                  importButton.current,
                );
              else enter(l);
            } catch (x) {
              fail(x);
            }
          }}
        />
      </Top>
      <Grid cols="minmax(0,1.9fr) minmax(18rem,1fr)">
        <Panel title="Your careers">
          {saved && !saved.length && (
            <p className="fx-empty">No careers yet. Start one, or import a career file.</p>
          )}
          <ul className="fx-saves">
            {saved?.map(({ id, league: l, error }) =>
              !l ? (
                <li key={id}>
                  <div>
                    <strong>Damaged career</strong>
                    <span className="fx-muted">{error} Go back to an earlier copy of it.</span>
                    <Backups id={id} open />
                  </div>
                </li>
              ) : (
                <li
                  key={l.id}
                  data-club
                  style={{ "--spot": clubOf(l, l.user).field } as CSSProperties}
                >
                  <Crest club={clubOf(l, l.user)} size={110} />
                  {l.coach && <StaffFace l={l} s={l.staff.find(isYou)!} size={128} />}
                  <div>
                    <strong>{clubName(l, l.user)}</strong>
                    {l.coach && <span>Head coach {l.coach.name}</span>}
                    <span>
                      {l.config.name}, {seasonLabel(l.season)}
                    </span>
                    <span className="fx-muted">
                      {longDate(l.date)}, {recordText2(l)}
                    </span>
                    <div className="fx-faces">
                      {roster(l, l.user)
                        .sort((a, b) => overall(b) - overall(a))
                        .slice(0, 7)
                        .map((p) => (
                          <span key={p.id} title={p.name}>
                            <Badge l={l} p={p} size="big" />
                          </span>
                        ))}
                    </div>
                    <Backups id={l.id} />
                  </div>
                  <button className="primary" onClick={() => loadLeague(l.id).then(enter, fail)}>
                    Continue
                  </button>
                  <Sure
                    ask={`Delete the ${clubName(l, l.user)} career? This cannot be undone.`}
                    yes="Delete"
                    run={() => void remove(l.id).then(read, fail)}
                  >
                    Delete
                  </Sure>
                </li>
              ),
            )}
          </ul>
        </Panel>
        <Grid rows="max-content minmax(0,1fr)" className="fx-startside">
          <Panel title="What a career is">
            <ul className="fx-notes">
              <li>
                Choose a team to manage. Set its lineup, negotiate contracts and trades, and oversee
                scouting and staff.
              </li>
              <li>Simulate to the next game, or watch your games from the bench.</li>
              <li>An exhibition is one game to watch. Nothing is saved.</li>
            </ul>
            <BetaUpdates />
          </Panel>
          <Panel title="Scenarios">
            <ul className="fx-list fx-spread">
              {scenarios.map((s) => (
                <li key={s.id}>
                  <span>
                    <b>{s.name}</b>
                    <small className="fx-muted">{goalOf(s)}</small>
                  </span>
                  <button onClick={() => setMaking(s.name)}>Open</button>
                </li>
              ))}
            </ul>
          </Panel>
        </Grid>
      </Grid>
    </main>
  );
}
type Step = "Club" | "Coach" | "League";
/** Club, coach and league rules, one after the other. Every step is ready as it opens. */
function Create({ first, onBack }: { first: string; onBack: () => void }) {
  const art = useArt((s) => s.art);
  const [c, setConfig] = useState<Config>(() => {
    const base: Config = { ...defaultConfig(), variation: "Slight" };
    const looks = art && looksFor(art, base.clubs);
    return art && looks && localTeams(art, looks) ? { ...base, name: "NHL" } : base;
  });
  const [id, setId] = useState("NOR");
  const [own, setOwn] = useState(true);
  const [data, setData] = useState<Checked | null>(null);
  const [error, setError] = useState("");
  const [start, setStart] = useState(first);
  const [step, setStep] = useState<Step>("Club");
  const [made, setMade] = useState<League | null>(null);
  const [suggested, setSuggested] = useState(true);
  const [coach, setCoach] = useState(() => newCoach(c.startYear));
  const busy = useFranchise((s) => s.busy);
  const put = (v: Partial<Config>) => setConfig((o) => ({ ...o, ...v }));
  const looks = art && looksFor(art, c.clubs);
  const teams = !data && own && art && looks ? localTeams(art, looks) : undefined;
  const plain = originalLooks(c.clubs);
  // The id is the short name of the original club, whatever the club looks like.
  const clubs = data
    ? data.file.clubs.map((x) => ({
        id: x.short,
        city: x.city,
        nickname: x.nickname,
        short: x.short,
        field: x.field ?? "#38383c",
        trim: x.trim ?? "#d6d6da",
        division: x.division ?? "",
      }))
    : (own && looks ? looks : plain).map((x, i) => ({ ...x, id: plain[i].short }));
  const per = Math.max(1, clubs.length / 4);
  const chosen = clubs.some((x) => x.id === id) ? id : clubs[0]?.id;
  const config = data ? { ...c, clubs: data.file.clubs.length as Config["clubs"] } : c;
  const wrong = [...checkConfig(config), ...(data?.errors ?? [])];
  const amount = (k: "cap" | "floor" | "minimum", label: string) => (
    <div className="fx-field">
      <span>{label}</span>
      <MoneyInput
        label={label}
        {...salaryLimits(c.cap)[k]}
        value={c[k]}
        onChange={(v) => put({ [k]: v })}
      />
    </div>
  );
  const number = (
    k: "games" | "roster" | "draftRounds" | "startYear" | "capGrowth",
    label: string,
    step = 1,
  ) => (
    <label>
      {label}
      <input
        type="number"
        step={step}
        value={c[k] ?? 0}
        onChange={(e) => put({ [k]: Math.round(+e.target.value) })}
      />
    </label>
  );
  /** With the clubs and players of the art folder when it has them */
  const make = (rules: Config, user?: string) => {
    const from = own && art ? looksFor(art, rules.clubs) : null,
      known = art && from ? localTeams(art, from) : undefined;
    if (known) return createLeague(rules, user, known);
    return from ? dress(createLeague(rules, user), from) : createLeague(rules, user);
  };
  // A scenario sets its own rules, whatever was typed under the user's own.
  const era = !!scenarios.find((s) => s.name === start)?.era;
  const fixed = useMemo(
    () => ({
      ...challengeConfig(),
      ...(!era && { name: c.name }),
      seed: c.seed,
      variation: c.variation,
    }),
    [art, own, era, c.name, c.seed, c.variation],
  );
  function create() {
    setError("");
    try {
      const l = scenario
        ? made
        : data
          ? leagueFromFile(config, data, chosen)
          : make(c, chosen.toLowerCase());
      if (l) enter(beCoach(l, coach));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }
  const scenario = start !== ownRules,
    steps: readonly Step[] = scenario ? ["Club", "Coach"] : ["Club", "Coach", "League"],
    at = steps.indexOf(step),
    last = at === steps.length - 1;
  const date = scenario && made ? made.date : `${c.startYear}-09-01`,
    club =
      scenario && made ? clubOf(made, made.user) : (clubs.find((x) => x.id === chosen) ?? clubs[0]);
  /** What keeps this step from being finished */
  const stop = {
    Club: scenario ? (made ? "" : "This start is not ready.") : (data?.errors?.[0] ?? ""),
    Coach: coachProblem(coach, date) ?? "",
    League: wrong[0] ?? "",
  };
  const blocked = steps.slice(0, at + 1).some((s) => stop[s]);
  const alert = error || (step === "Coach" ? "" : stop[step]);
  return (
    <main className="work fx-page nc">
      <Top
        title="New career"
        tabs={
          <ol className="nc-steps" aria-label="Steps">
            {steps.map((s, i) => (
              <li key={s}>
                <button
                  aria-current={s === step ? "step" : undefined}
                  data-done={i < at || undefined}
                  disabled={i > at && steps.slice(at, i).some((x) => stop[x])}
                  onClick={() => setStep(s)}
                >
                  <i>{i + 1}</i>
                  {s === "Club" ? "Team" : s}
                </button>
              </li>
            ))}
          </ol>
        }
      >
        <button onClick={() => (at ? setStep(steps[at - 1]) : onBack())}>Back</button>
        {last ? (
          <button className="primary" disabled={blocked || !!busy} onClick={create}>
            Start career
          </button>
        ) : (
          <button className="primary" disabled={blocked} onClick={() => setStep(steps[at + 1])}>
            Next
          </button>
        )}
      </Top>
      {alert && (
        <p className="fx-alert" role="alert">
          {alert}
        </p>
      )}
      {step === "Club" && (
        <Grid cols="minmax(12rem,0.7fr) minmax(0,3.4fr)" className="nc-club">
          <Panel title="How you start">
            <div className="nc-starts">
              <button aria-pressed={!scenario} onClick={() => setStart(ownRules)}>
                <b>Any team</b>
                <small>Choose your team and your own rules.</small>
              </button>
              {scenarios.map((s) => (
                <button
                  key={s.id}
                  aria-pressed={start === s.name}
                  onClick={() => {
                    if (start !== s.name) setMade(null);
                    setStart(s.name);
                  }}
                >
                  <b>{s.name}</b>
                  <small>{goalOf(s)}</small>
                </button>
              ))}
            </div>
          </Panel>
          {scenario ? (
            <ScenarioStart
              name={start}
              config={fixed}
              make={era ? createLeague : make}
              onLeague={setMade}
            />
          ) : (
            <Grid cols="minmax(0,2.3fr) minmax(0,1fr)">
              <Panel title="Choose your team">
                <div className="fx-pickclub">
                  {[0, 1, 2, 3].map((d) => (
                    <fieldset key={d}>
                      <legend>
                        {clubs[d * per]?.division || originalLooks(32)[d * 8].division}{" "}
                        <span className="fx-muted">{conferences[d]}</span>
                      </legend>
                      {clubs.slice(d * per, (d + 1) * per).map((x) => (
                        <button
                          key={x.id}
                          aria-pressed={x.id === chosen}
                          onClick={() => setId(x.id)}
                        >
                          <Crest club={x} size={34} />
                          <span>
                            {x.city} <b>{x.nickname}</b>
                          </span>
                        </button>
                      ))}
                    </fieldset>
                  ))}
                </div>
              </Panel>
              <Grid rows="max-content minmax(0,1fr)">
                <section
                  className="nc-chosen"
                  aria-label="Your team"
                  style={{ backgroundColor: club.field }}
                >
                  <Crest club={club} size={150} />
                  <div>
                    <span>{club.city}</span>
                    <strong>{club.nickname}</strong>
                    <small>{club.division}</small>
                  </div>
                </section>
                <Panel title="Teams and players">
                  <div className="fx-form nc-players">
                    {!data && (
                      <Pick
                        label="Teams"
                        value={String(c.clubs)}
                        list={["8", "16", "24", "32"]}
                        onChange={(v) =>
                          put({
                            clubs: +v as Config["clubs"],
                            playoffClubs: Math.min(c.playoffClubs, +v),
                          })
                        }
                      />
                    )}
                    {!data && looks && (
                      <label className="fx-check">
                        <input
                          type="checkbox"
                          checked={own}
                          onChange={(e) => {
                            setOwn(e.target.checked);
                            if (c.name === "NHL" || c.name === "Chayka League")
                              put({
                                name:
                                  e.target.checked && art && looks && localTeams(art, looks)
                                    ? "NHL"
                                    : "Chayka League",
                              });
                          }}
                        />{" "}
                        Use the teams and available players from my art folder
                      </label>
                    )}
                    <p className="fx-muted">
                      {data
                        ? `${data.file.name}: ${data.file.clubs.length} teams, ${data.file.players.length} players`
                        : teams
                          ? teams.length === 32 &&
                            teams.every((t) => t.current) &&
                            config.startYear === 2026
                            ? "NHL and AHL · Dec 27, 2026. PuckPedia cap hits and verified extensions where available. Opening cap gaps are team estimates. Missing deals, clauses and unrated players are simulated."
                            : `NHL, ${teams.length} teams, ${teams.reduce((sum, t) => sum + t.players.length, 0)} players. ${ratingSummary(teams)}. Contracts and extra depth players are simulated.`
                          : own && looks
                            ? "Teams from the artwork folder with generated players."
                            : "Original Project Chayka teams and players."}
                    </p>
                    {teams && (
                      <>
                        <Pick
                          label="Differences from real ratings"
                          value={c.variation ?? "Real"}
                          list={Object.keys(variations) as Variation[]}
                          onChange={(variation) => put({ variation })}
                        />
                        <p className="fx-muted">{variations[c.variation ?? "Real"].about}</p>
                      </>
                    )}
                    <label className="fx-file">
                      Use your own roster file (.json or .csv)
                      <input
                        type="file"
                        accept=".json,.csv"
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          setError("");
                          if (!f) return setData(null);
                          try {
                            setData(readRosterFile(await f.text(), f.name));
                          } catch (x) {
                            setData(null);
                            setError(x instanceof Error ? x.message : String(x));
                          }
                        }}
                      />
                    </label>
                    {data && (
                      <>
                        {" "}
                        {data.notes.map((n) => (
                          <p key={n} className="fx-muted">
                            {n}
                          </p>
                        ))}
                        <button onClick={() => setData(null)}>Use default players instead</button>
                      </>
                    )}
                  </div>
                </Panel>
              </Grid>
            </Grid>
          )}
        </Grid>
      )}
      {step === "Coach" && (
        <CoachEditor
          value={coach}
          date={date}
          club={club}
          suggested={suggested}
          onSuggested={setSuggested}
          onChange={setCoach}
        />
      )}
      {step === "League" && (
        <Grid cols="minmax(0,1.6fr) minmax(0,1fr)">
          <Panel title="League rules">
            <div className="fx-form fx-rules">
              <label>
                Name
                <input
                  value={c.name}
                  maxLength={50}
                  onChange={(e) => put({ name: e.target.value })}
                />
              </label>
              {number("games", "Games per team")}
              <Pick
                label="Playoff teams"
                value={String(c.playoffClubs)}
                list={["4", "8", "16"].filter((x) => +x <= config.clubs)}
                onChange={(v) => put({ playoffClubs: +v })}
              />
              <Pick
                label="Playoff series"
                value={String(c.bestOf)}
                list={["3", "5", "7"]}
                names={{ 3: "Best of 3", 5: "Best of 5", 7: "Best of 7" }}
                onChange={(v) => put({ bestOf: +v as Config["bestOf"] })}
              />
              <Pick
                label="Tied after 60 minutes, regular season"
                value={c.overtime ?? "3v3"}
                list={Object.keys(overtimes) as Overtime[]}
                names={Object.fromEntries(Object.entries(overtimes).map(([k, o]) => [k, o.name]))}
                onChange={(v) => put({ overtime: v === "3v3" ? undefined : v })}
              />
              {!!overtimeOf(c).skaters && (
                <p className="fx-muted">
                  A loss after 60 minutes gives{" "}
                  {overtimeOf(c).loserPoint ? "one point" : "no points"}.
                </p>
              )}
              {amount("cap", "Salary cap")}
              {amount("floor", "Cap floor")}
              {amount("minimum", "Minimum salary")}
              {number("capGrowth", "Average cap growth (%)")}
              <Pick
                label="Cap growth"
                value={c.capPath ?? "Steady"}
                list={["Varied", "Steady"] as const}
                names={{ Varied: "Different every year", Steady: "The same every year" }}
                onChange={(capPath) => put({ capPath })}
              />
              {number("roster", "Roster size")}
              {number("draftRounds", "Draft rounds")}
              {number("startYear", "First season")}
              <label className="fx-check">
                <input
                  type="checkbox"
                  checked={c.injuries}
                  onChange={(e) => put({ injuries: e.target.checked })}
                />{" "}
                Injuries
              </label>
              <label className="fx-check">
                <input
                  type="checkbox"
                  checked={c.tradeDeadline}
                  onChange={(e) => put({ tradeDeadline: e.target.checked })}
                />{" "}
                Trade deadline
              </label>
            </div>
          </Panel>
          <section
            className="nc-ready"
            aria-label="Your career"
            style={{ backgroundColor: club.field }}
          >
            <Crest club={club} size={420} />
            <DrawnFace
              of={{
                look: coach.look,
                age: ageAt(coach.birth, date),
                field: club.field,
                trim: club.trim,
              }}
              size={300}
              className="nc-face"
            />
            <div>
              <strong>{coach.name.trim()}</strong>
              <span>
                Head coach, {club.city} {club.nickname}
              </span>
              <dl className="fx-facts">
                <div>
                  <dt>League</dt>
                  <dd>
                    {c.name}, {config.clubs} teams
                  </dd>
                </div>
                <div>
                  <dt>Season</dt>
                  <dd>
                    {seasonLabel(c.startYear)}, {c.games} games
                  </dd>
                </div>
                <div>
                  <dt>Playoffs</dt>
                  <dd>
                    {c.playoffClubs} teams, best of {c.bestOf}
                  </dd>
                </div>
                <div>
                  <dt>Salary cap</dt>
                  <dd>{money(c.cap)}</dd>
                </div>
              </dl>
              <p>The rules are ready as they are. Change them only if you want to.</p>
            </div>
          </section>
        </Grid>
      )}
    </main>
  );
}
