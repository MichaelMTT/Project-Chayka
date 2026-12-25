import { useEffect, useRef, useState } from "react";
import { clubName, recordText2 } from "./text";
import { clubSeeds, conferences, divisions } from "../franchise/names.mts";
import { checkConfig, createLeague, defaultConfig } from "../franchise/create.mts";
import { leagueFromFile, readRosterFile, type Checked } from "../franchise/importer.mts";
import { setupFor } from "../franchise/lines.mts";
import { backUp, checkLeague, listLeagues, loadLeague, type Saved } from "../franchise/storage.mts";
import { handoverKey, type Handover } from "../franchise/fromSave.mts";
import type { Config } from "../franchise/types.mts";
import { longDate, clubOf, seasonLabel } from "../franchise/core.mts";
import { MoneyInput } from "../ui/MoneyInput";
import { Crest, Pick } from "../ui/parts";
import { Backups } from "../ui/Backups";
import { ImportSummary } from "../ui/ImportSummary";
import { demo, enter, fail, remove, useFranchise } from "../ui/store";

/** Set when the page runs in the desktop app, which can switch to the NHL 27 save tools. */
const desktop = (window as { ice?: { page?: (name: "saves") => Promise<void> } }).ice;
/** Players sent over from a save. They are read once, then removed. */
function sent(): Handover | null {
  try {
    const raw = localStorage.getItem(handoverKey);
    return raw ? (JSON.parse(raw) as Handover) : null;
  } catch {
    return null;
  }
}
export function Start() {
  const [from] = useState(sent);
  const [making, setMaking] = useState(!!from);
  useEffect(() => localStorage.removeItem(handoverKey), []);
  const [saved, setSaved] = useState<Saved[] | null>(null);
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
  if (making) return <Create from={from} onBack={() => setMaking(false)} />;
  return (
    <main className="work fx-page fx-start">
      <h1>Franchise</h1>
      <div className="fx-actions">
        <button className="primary" onClick={() => setMaking(true)}>
          New career
        </button>
        <button onClick={() => file.current?.click()}>Import a career</button>
        <button
          onClick={() => {
            const l = createLeague({ ...defaultConfig(), clubs: 8, playoffClubs: 4, seed: 47 });
            void demo(setupFor(l, l.schedule[0]));
          }}
        >
          Play an exhibition
        </button>
        {desktop?.page && (
          <button onClick={() => void desktop.page!("saves").catch(fail)}>NHL 27 saves</button>
        )}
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
              const same = saved?.find((s) => s.id === l.id);
              if (same) {
                if (!confirm("You already have this career. Replace it with the file?")) return;
                if (same.league) await backUp(same.league, "replaced");
              }
              enter(l);
            } catch (x) {
              fail(x);
            }
          }}
        />
      </div>
      {location.search.includes("saves=failed") && (
        <p className="fx-muted">
          The NHL 27 save tools could not start. Project Chayka careers work without them.
        </p>
      )}
      <h2>Your careers</h2>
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
            <li key={l.id}>
              <Crest club={clubOf(l, l.user)} size={54} />
              <div>
                <strong>{clubName(l, l.user)}</strong>
                <span>
                  {l.config.name}, {seasonLabel(l.season)}
                </span>
                <span className="fx-muted">
                  {longDate(l.date)}, {recordText2(l)}
                </span>
                <Backups id={l.id} />
              </div>
              <button className="primary" onClick={() => loadLeague(l.id).then(enter, fail)}>
                Continue
              </button>
              <button
                onClick={() => {
                  if (confirm(`Delete the ${clubName(l, l.user)} career? This cannot be undone.`))
                    void remove(l.id).then(read, fail);
                }}
              >
                Delete
              </button>
            </li>
          ),
        )}
      </ul>
    </main>
  );
}
function Create({ onBack, from }: { onBack: () => void; from: Handover | null }) {
  const [c, setConfig] = useState<Config>(() => ({ ...defaultConfig(), ...from?.config }));
  const [short, setShort] = useState(from?.user ?? "NOR");
  const [data, setData] = useState<Checked | null>(() =>
    from ? readRosterFile(JSON.stringify(from.file), "save.json") : null,
  );
  const [agreed, agree] = useState(false);
  const saved = !!from && data?.file.name === from.file.name;
  const [error, setError] = useState("");
  const busy = useFranchise((s) => s.busy);
  const put = (v: Partial<Config>) => setConfig((o) => ({ ...o, ...v }));
  const clubs = data
    ? data.file.clubs.map((x) => ({
        city: x.city,
        nickname: x.nickname,
        short: x.short,
        field: x.field ?? "#38383c",
        trim: x.trim ?? "#d6d6da",
      }))
    : clubSeeds
        .slice(0, c.clubs)
        .map(([city, nickname, s, field, trim]) => ({ city, nickname, short: s, field, trim }));
  const per = Math.max(1, clubs.length / 4);
  const chosen = clubs.some((x) => x.short === short) ? short : clubs[0]?.short;
  const config = data ? { ...c, clubs: data.file.clubs.length as Config["clubs"] } : c;
  const wrong = [
    ...checkConfig(config),
    ...(data?.errors ?? []),
    ...(data && !agreed && !saved ? ["Confirm that you may use this data."] : []),
  ];
  const amount = (k: "cap" | "floor" | "minimum", label: string) => (
    <div className="fx-field">
      <span>{label}</span>
      <MoneyInput
        label={label}
        min={k === "minimum" ? 100_000 : 1_000_000}
        max={k === "minimum" ? 5_000_000 : 500_000_000}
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
  function create() {
    setError("");
    try {
      enter(
        data
          ? leagueFromFile(
              config,
              data,
              chosen,
              saved
                ? "From the user's own NHL 27 save."
                : "The user confirmed they may use this data.",
            )
          : createLeague(c, chosen.toLowerCase()),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }
  return (
    <main className="work fx-page">
      <h1>New career</h1>
      {saved && from.report && <ImportSummary report={from.report} />}
      <div className="fx-create">
        <section>
          <h2>Choose your club</h2>
          <div className="fx-pickclub">
            {[0, 1, 2, 3].map((d) => (
              <fieldset key={d}>
                <legend>
                  {data?.file.clubs[d * per]?.division ?? divisions[d]}{" "}
                  <span className="fx-muted">{conferences[d]}</span>
                </legend>
                {clubs.slice(d * per, (d + 1) * per).map((x) => (
                  <button
                    key={x.short}
                    aria-pressed={x.short === chosen}
                    onClick={() => setShort(x.short)}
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
        </section>
        <section className="fx-form">
          <h2>League rules</h2>
          <label>
            Name
            <input value={c.name} maxLength={50} onChange={(e) => put({ name: e.target.value })} />
          </label>
          {!data && (
            <Pick
              label="Clubs"
              value={String(c.clubs)}
              list={["8", "16", "24", "32"]}
              onChange={(v) =>
                put({ clubs: +v as Config["clubs"], playoffClubs: Math.min(c.playoffClubs, +v) })
              }
            />
          )}
          {number("games", "Games per club")}
          <Pick
            label="Playoff clubs"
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
          {amount("cap", "Salary cap")}
          {amount("floor", "Cap floor")}
          {amount("minimum", "Minimum salary")}
          {number("capGrowth", "Yearly cap growth (%)")}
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
          <h2>Players</h2>
          <p className="fx-muted">
            {data
              ? `${data.file.name}: ${data.file.clubs.length} clubs, ${data.file.players.length} players`
              : "Original Project Chayka clubs and players."}
          </p>
          <label className="fx-file">
            Use your own roster file (.json or .csv)
            <input
              type="file"
              accept=".json,.csv"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                setError("");
                agree(false);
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
              {data.notes.map((n) => (
                <p key={n} className="fx-muted">
                  {n}
                </p>
              ))}
              {saved ? (
                <p className="fx-muted">
                  The career starts on opening night of {c.startYear}. Results so far, injuries,
                  staff and traded picks stay in your save, which is not changed. Ratings are
                  converted to Project Chayka&apos;s scale, so most players show a lower overall
                  than in NHL 27.
                </p>
              ) : (
                <label className="fx-check">
                  <input
                    type="checkbox"
                    checked={agreed}
                    onChange={(e) => agree(e.target.checked)}
                  />{" "}
                  I own this data or have permission to use it.
                </label>
              )}
              <button onClick={() => setData(null)}>Use the original players instead</button>
            </>
          )}
          {(error || wrong[0]) && (
            <p className="fx-alert" role="alert">
              {error || wrong[0]}
            </p>
          )}
          <div className="fx-actions">
            <button className="primary" disabled={wrong.length > 0 || !!busy} onClick={create}>
              Start career
            </button>
            <button onClick={onBack}>Back</button>
          </div>
        </section>
      </div>
    </main>
  );
}
