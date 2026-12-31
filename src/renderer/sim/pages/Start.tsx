import { startPreseason } from "../franchise/preseason.mts";
import { openingRefreshDate } from "../franchise/openingRefresh2026.mts";
import { RosterSetup } from "../ui/ArtFolder";
import { Trophy, Plus, Settings, Upload, Play } from "lucide-react";
import { CareerHub } from "./CareerHub";
import "./careerMenu.css";
import "./careerIdentity.css";
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { clubName, recordText2 } from "./text";
import { dress, localTeams, looksFor, originalLooks, type LocalTeam } from "../franchise/art.mts";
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
import {
  backUp,
  checkLeague,
  listLeagues,
  loadLeague,
  newCareer,
  importedCareer,
  type Saved,
} from "../franchise/storage.mts";
import type { Config, League } from "../franchise/types.mts";

import {
  longDate,
  clubOf,
  money,
  overall,
  overallAs,
  roster,
  seasonLabel,
} from "../franchise/core.mts";
import { canUseArt, useArt } from "../ui/art";
import { Grid, Panel, Top } from "../ui/Layout";
import { MoneyInput } from "../ui/MoneyInput";
import { GMEditor, newGM } from "../ui/CoachEditor";
import {
  readManagers,
  saveManagers,
  managedBy,
  validGM,
  type GM,
  type Profiles,
} from "../franchise/managers.mts";
import { DatabasePicker } from "../ui/DatabasePicker";
import { preset, sizeOf, withDepth, type Database } from "../franchise/database.mts";
import type { Chooser } from "../franchise/hockeyWorld.mts";
import { useAvailable } from "../ui/world";
import { DrawnFace } from "../ui/DrawnFace";
import { Crest, Pick, Rating } from "../ui/parts";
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
  const [managers, setManagers] = useState(readManagers);
  const gm = managers.profiles.find((p) => p.id === managers.active) ?? null;
  const [editing, setEditing] = useState<GM | null>(null);
  const createButton = useRef<HTMLButtonElement>(null);
  const wasEditing = useRef(false);
  useLayoutEffect(() => {
    if (editing) wasEditing.current = true;
    else if (wasEditing.current) {
      createButton.current?.focus();
      wasEditing.current = false;
    }
  }, [!!editing]);
  function update(data: Profiles) {
    try {
      saveManagers(data);
      setManagers(data);
      setEditing(null);
      return true;
    } catch {
      fail(Error("The GM profile could not be saved on this computer."));
      return false;
    }
  }
  const [career, setCareer] = useState(false);
  const careerButton = useRef<HTMLButtonElement>(null);
  const returningFromBoard = useRef(false);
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
  useLayoutEffect(() => {
    if (!career && returningFromBoard.current) {
      careerButton.current?.focus({ preventScroll: true });
      returningFromBoard.current = false;
    }
  }, [career]);
  if (editing)
    return (
      <CreateGM
        value={editing}
        onChange={setEditing}
        onCancel={() => setEditing(null)}
        onSave={(profile) =>
          update({ active: profile.id, profiles: [...managers.profiles, profile] })
        }
      />
    );
  if (career && saved)
    return (
      <CareerHub
        saved={saved}
        onBack={() => {
          returningFromBoard.current = true;
          setCareer(false);
        }}
      />
    );
  if (making)
    return (
      <Create
        managers={managers}
        onProfiles={update}
        first={making}
        onBack={() => setMaking(null)}
      />
    );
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
      <Top title="Project Chayka">
        <button className="primary" onClick={() => setMaking(ownRules)}>
          <Plus aria-hidden="true" size={16} /> New career
        </button>
        <button
          ref={careerButton}
          className="fx-career-entry"
          disabled={!saved}
          onClick={() => setCareer(true)}
        >
          <Trophy size={17} aria-hidden="true" /> My Career
        </button>
        <button ref={importButton} onClick={() => file.current?.click()}>
          <Upload size={15} aria-hidden="true" /> Import a career
        </button>
        <button
          onClick={() => {
            const looks = art && looksFor(art, 32);
            const teams = art && looks ? localTeams(art, looks) : undefined;
            const l = teams
              ? createLeague(
                  { ...defaultConfig(), name: "NHL", seed: 47 },
                  undefined,
                  teams,
                  art?.freeAgents,
                )
              : createLeague({ ...defaultConfig(), clubs: 8, playoffClubs: 4, seed: 47 });
            void demo(setupFor(l, l.schedule[0]));
          }}
        >
          <Play size={15} aria-hidden="true" /> Play an exhibition
        </button>
        <button ref={settingsButton} onClick={() => setSettings(true)}>
          <Settings size={15} aria-hidden="true" /> Settings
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
                      enter(importedCareer(l));
                    },
                  },
                  importButton.current,
                );
              else enter(importedCareer(l));
            } catch (x) {
              fail(x);
            }
          }}
        />
      </Top>
      <Grid cols="minmax(0,1.9fr) minmax(18rem,1fr)">
        <Panel title="Saved careers">
          <RosterSetup />
          {saved && !saved.length && (
            <div className="gm-welcome">
              <svg
                viewBox="0 0 320 140"
                aria-hidden="true"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <rect x="2" y="2" width="316" height="136" rx="49" fill="#87c9f009" />
                <path d="M101 3v134M219 3v134" strokeWidth="4" stroke="#41729b" />
                <path d="M160 3v134M25 11v118M295 11v118" stroke="#ce727c" />
                <circle cx="160" cy="70" r="22" />
                <circle cx="160" cy="70" r="3" fill="currentColor" />
                {[62, 258].map((x) =>
                  [39, 101].map((y) => (
                    <g key={x + "-" + y}>
                      <circle cx={x} cy={y} r="19" />
                      <circle cx={x} cy={y} r="2" fill="currentColor" />
                    </g>
                  )),
                )}
              </svg>
              <strong>No careers yet</strong>
              <p className="fx-muted">
                Start a franchise or try a scenario. My Career keeps your record on this computer.
              </p>
              <button className="primary" onClick={() => setMaking(ownRules)}>
                Choose a club
              </button>
            </div>
          )}
          <ul className="fx-saves">
            {saved?.map(({ id, league: l, error }, index) =>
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
                  data-featured-gm={(index === 0 && !!l.gm) || undefined}
                  style={{ "--spot": clubOf(l, l.user).field } as CSSProperties}
                >
                  <Crest club={clubOf(l, l.user)} size={110} />
                  {index === 0 && l.gm && (
                    <DrawnFace
                      of={{
                        look: l.gm.look,
                        age: l.gm.age,
                        field: clubOf(l, l.user).field,
                        trim: clubOf(l, l.user).trim,
                      }}
                      size={180}
                      className="gm-save-face"
                    />
                  )}
                  <div>
                    <strong>{clubName(l, l.user)}</strong>
                    {l.gm && <span>GM {l.gm.name}</span>}
                    {l.coach && (
                      <span title="Original head coaching role retained">
                        Legacy GM {l.coach.name}
                      </span>
                    )}
                    <span>
                      {l.config.name}, {seasonLabel(l.season)}
                    </span>
                    <span className="fx-muted">
                      {longDate(l.date)}, {recordText2(l)}
                    </span>
                    {index === 0 && (
                      <div className="fx-faces">
                        {roster(l, l.user)
                          .sort((a, b) => overall(b) - overall(a))
                          .slice(0, 5)
                          .map((p) => (
                            <span key={p.id} title={p.name}>
                              <Badge l={l} p={p} size="big" />
                            </span>
                          ))}
                      </div>
                    )}
                    <Backups id={l.id} />
                  </div>
                  <button className="primary" onClick={() => loadLeague(l.id).then(enter, fail)}>
                    Continue
                  </button>
                  <Sure
                    ask={`Delete the ${clubName(l, l.user)} career and its backups? My Career keeps the record unless you forget it there. This cannot be undone.`}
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
          <Panel
            title="General manager"
            more={
              <button ref={createButton} onClick={() => setEditing(newGM())}>
                <Plus aria-hidden="true" size={15} /> Create GM
              </button>
            }
          >
            <div className="gm-profile">
              {gm && (
                <DrawnFace
                  of={{ look: gm.look, age: gm.age, field: "#163d62", trim: "#e9bb68" }}
                  size={94}
                  className="gm-face"
                />
              )}
              <div>
                {managers.profiles.length > 0 ? (
                  <label>
                    For new careers
                    <select
                      aria-label="GM for new careers"
                      value={gm?.id ?? ""}
                      onChange={(e) => update({ ...managers, active: e.target.value || null })}
                    >
                      <option value="">Guest GM</option>
                      {managers.profiles.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : (
                  <strong>Play as a guest or create a GM</strong>
                )}
                <p className="fx-muted">
                  {gm
                    ? "Saved careers keep their own GM and staff."
                    : "Your profile travels with you across new careers. Each club has its own coaching staff."}
                </p>
                {gm && (
                  <button
                    onClick={() =>
                      askFirst({
                        text:
                          "Remove " +
                          gm.name +
                          " from this computer's GM list? Existing careers and their history will stay intact.",
                        yes: "Remove GM",
                        run: () => {
                          update({
                            active: null,
                            profiles: managers.profiles.filter((p) => p.id !== gm.id),
                          });
                        },
                      })
                    }
                  >
                    Remove GM
                  </button>
                )}
              </div>
            </div>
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
/** The best rated players of a real team, and where its best twenty rank in the league */
function teamsheet(teams: LocalTeam[], city: string, nickname: string) {
  const sheets = teams.map((t) => {
    const best = (t.current ?? t.players)
      .flatMap((p) => (p.ratings ? [{ p, v: overallAs(p.ratings, p.position) }] : []))
      .sort((a, b) => b.v - a.v);
    const core = best.slice(0, 20);
    return { t, best, level: core.reduce((n, x) => n + x.v, 0) / Math.max(1, core.length) };
  });
  const own = sheets.find((x) => x.t.look.city === city && x.t.look.nickname === nickname);
  if (!own || own.best.length < 3) return null;
  return {
    stars: own.best.slice(0, 3),
    place: 1 + sheets.filter((x) => x.level > own.level).length,
  };
}
function CreateGM({
  value,
  onChange,
  onCancel,
  onSave,
}: {
  value: GM;
  onChange: (profile: GM) => void;
  onCancel: () => void;
  onSave: (profile: GM) => void;
}) {
  return (
    <main
      className="work fx-page nc"
      onKeyDown={(e) => {
        if (e.key === "Escape" && !e.defaultPrevented) onCancel();
      }}
    >
      <Top title="Create GM" note="Local profile for new careers">
        <button autoFocus onClick={onCancel}>
          Cancel
        </button>
        <button
          className="primary"
          disabled={!validGM(value)}
          onClick={() => onSave({ ...value, name: value.name.trim() })}
        >
          Save GM
        </button>
      </Top>
      <GMEditor value={value} onChange={onChange} />
    </main>
  );
}

/** The outside leagues. A source that is switched on joins the choice already made. */
function WorldStep({
  kind,
  value,
  onChange,
  sources,
}: {
  kind: Chooser;
  value: Database | undefined;
  onChange: (v: Database | undefined) => void;
  sources: ReactNode;
}) {
  const list = useAvailable(kind);
  const before = useRef(list);
  useEffect(() => {
    const old = before.current;
    before.current = list;
    if (old === list || !value) return;
    const size = sizeOf(old, value);
    const added = list.filter((e) => !old.some((o) => o.id === e.id)).map((e) => e.id);
    onChange(
      size === "Custom" || size === "Large"
        ? withDepth(list, value, added, "full")
        : preset(list, size),
    );
  }, [list]);
  return (
    <DatabasePicker l={kind} list={list} value={value} onChange={onChange} sources={sources} />
  );
}
type Step = "Club" | "World" | "League";
const stepNames: Record<Step, string> = { Club: "Team", World: "Database", League: "Rules" };
/** Club, outside leagues and league rules, one after the other. Every step is ready as it opens. */
function Create({
  managers,
  onProfiles,
  first,
  onBack,
}: {
  managers: Profiles;
  onProfiles: (profiles: Profiles) => boolean;
  first: string;
  onBack: () => void;
}) {
  const [managerId, setManagerId] = useState(managers.active);
  const gm = managers.profiles.find((profile) => profile.id === managerId) ?? null;
  const [editing, setEditing] = useState<GM | null>(null);
  const createGMButton = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);
  useLayoutEffect(() => {
    if (!editing && restoreFocus.current) {
      createGMButton.current?.focus({ preventScroll: true });
      restoreFocus.current = false;
    }
  }, [editing]);
  const art = useArt((s) => s.art);
  const [c, setConfig] = useState<Config>(() => {
    const base: Config = { ...defaultConfig(), variation: "Slight" };
    const looks = art && looksFor(art, base.clubs);
    return art && looks && localTeams(art, looks) ? { ...base, name: "NHL" } : base;
  });
  const [id, setId] = useState("NOR");
  const [own, setOwn] = useState(true);
  const sports = useArt((s) => s.sports);
  const [expand, setExpand] = useState(false);
  const [unofficial, setUnofficial] = useState(false);
  const [database, setDatabase] = useState<Database>();
  const [data, setData] = useState<Checked | null>(null);
  const [error, setError] = useState("");
  const [start, setStart] = useState(first);
  const [step, setStep] = useState<Step>("Club");
  const [made, setMade] = useState<League | null>(null);
  const busy = useFranchise((s) => s.busy);
  const put = (v: Partial<Config>) => setConfig((o) => ({ ...o, ...v }));
  const looks = art && looksFor(art, c.clubs);
  const teams = !data && own && art && looks ? localTeams(art, looks) : undefined;
  const folder = useArt((s) => !!s.background);
  /** The start that becomes the real NHL and AHL, which the extra sources need */
  const official =
    teams?.length === 32 && start === ownRules && c.startYear === 2026 && !!c.nhlRules;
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
    if (known) return createLeague(rules, user, known, art?.freeAgents);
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
      if (l?.realCompetitions && unofficial && !scenario && !data) {
        l.unofficialLeagues = true;
        if (expand && sports) l.sportsEdition = sports.edition;
      }
      if (l && !scenario && database) l.database = database;
      if (l) enter(newCareer(managedBy(scenario ? l : startPreseason(l), gm)));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }
  const scenario = start !== ownRules,
    steps: readonly Step[] = scenario
      ? ["Club"]
      : folder
        ? ["Club", "World", "League"]
        : ["Club", "League"],
    at = steps.indexOf(step),
    last = at === steps.length - 1;
  const club =
    scenario && made ? clubOf(made, made.user) : (clubs.find((x) => x.id === chosen) ?? clubs[0]);
  const sheet = useMemo(
    () => (teams ? teamsheet(teams, club.city, club.nickname) : null),
    [art, own, c.clubs, !!data, club.city, club.nickname],
  );
  /** What keeps this step from being finished */
  const stop = {
    Club: scenario ? (made ? "" : "This start is not ready.") : (data?.errors?.[0] ?? ""),

    World: "",
    League: wrong[0] ?? "",
  };
  const blocked = steps.slice(0, at + 1).some((s) => stop[s]);
  const alert = error || stop[step];
  if (editing)
    return (
      <CreateGM
        value={editing}
        onChange={setEditing}
        onCancel={() => setEditing(null)}
        onSave={(profile) => {
          if (!onProfiles({ ...managers, profiles: [...managers.profiles, profile] })) return;
          setManagerId(profile.id);
          setEditing(null);
        }}
      />
    );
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
                  {stepNames[s]}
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
          <>
            {step === "World" && (
              // The rules are ready as they are, so nobody has to look at them.
              <button disabled={blocked || !!wrong.length || !!busy} onClick={create}>
                Start career
              </button>
            )}
            <button className="primary" disabled={blocked} onClick={() => setStep(steps[at + 1])}>
              Next
            </button>
          </>
        )}
      </Top>
      <section className="nc-identity" aria-label="Career general manager">
        {gm && (
          <DrawnFace
            of={{ look: gm.look, age: gm.age, field: club.field, trim: club.trim }}
            size={110}
            className="nc-identity-face"
          />
        )}
        <label>
          General manager
          <select
            value={gm?.id ?? ""}
            onChange={(event) => setManagerId(event.target.value || null)}
          >
            <option value="">Play as guest</option>
            {managers.profiles.map((profile) => (
              <option key={profile.id} value={profile.id}>
                {profile.name}
              </option>
            ))}
          </select>
        </label>
        <p className="fx-muted">
          {gm
            ? "My Career keeps this record with your GM profile."
            : "My Career keeps the franchise record. Choose or create a GM to attach a profile."}
        </p>
        <button
          ref={createGMButton}
          onClick={() => {
            restoreFocus.current = true;
            setEditing(newGM());
          }}
        >
          Create GM
        </button>
      </section>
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
              <Grid rows={`max-content ${sheet ? "max-content " : ""}minmax(0,1fr)`}>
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
                {sheet && (
                  <Panel className="nc-stars" title="Your best players">
                    <ul className="fx-list">
                      {sheet.stars.map(({ p, v }) => (
                        <li key={p.name}>
                          <b>{p.name}</b>
                          <span className="fx-muted">{p.position}</span>
                          <Rating v={v} />
                        </li>
                      ))}
                    </ul>
                    <p className="fx-muted">
                      Roster strength: {sheet.place} of {teams!.length}
                    </p>
                  </Panel>
                )}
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
                    {!data && !looks && canUseArt && <RosterSetup />}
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
                            teams.every((t) => t.current?.length) &&
                            config.nhlRules &&
                            config.clubIdentity &&
                            config.startYear === 2026
                            ? `NHL and AHL · Dec 27 base with selected moves through ${openingRefreshDate}. Verified contracts and extensions where available. Missing deals, clauses and ratings are simulated.`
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

      {step === "World" && (
        <WorldStep
          kind={{
            realCompetitions: official || undefined,
            unofficialLeagues: (official && unofficial) || undefined,
            sportsEdition: official && unofficial && expand ? sports?.edition : undefined,
          }}
          value={database}
          onChange={setDatabase}
          sources={
            official && (
              <div className="db-sources">
                <h3>Extra sources</h3>
                <label className="fx-check">
                  <input
                    data-unofficial
                    type="checkbox"
                    checked={unofficial}
                    onChange={(e) => setUnofficial(e.target.checked)}
                  />
                  Unofficial local leagues, with partial tournaments and unnamed players
                </label>
                {unofficial && sports && (
                  <label className="fx-check">
                    <input
                      data-sports
                      type="checkbox"
                      checked={expand}
                      onChange={(e) => setExpand(e.target.checked)}
                    />
                    API-Sports 2026, {sports.fields.length} more leagues without named players
                  </label>
                )}
                <p className="fx-muted">
                  Sources belong to the career from its start. Leagues can be changed later.
                </p>
              </div>
            )
          }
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
            data-profile={!!gm || undefined}
            style={{ backgroundColor: club.field }}
          >
            <Crest club={club} size={420} />
            {gm && (
              <DrawnFace
                of={{
                  look: gm.look,
                  age: gm.age,
                  field: club.field,
                  trim: club.trim,
                }}
                size={300}
                className="nc-face"
              />
            )}
            <div>
              <strong>{gm?.name ?? "Guest GM"}</strong>
              <span>
                General manager, {club.city} {club.nickname}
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
