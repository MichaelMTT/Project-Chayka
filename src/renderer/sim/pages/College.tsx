import { faceOf } from "../franchise/art.mts";
import { MissingFace, Picture } from "../ui/parts";
import { useState } from "react";
import { collegeRows, withBirthDates, type CollegeRow } from "../franchise/college.mts";
import { useArt } from "../ui/art";

import type { League } from "../franchise/types.mts";
import { Assign } from "../ui/WorldWatch";
import { collegeGrade, collegeOffer, signCollege } from "../franchise/collegeEntry.mts";
import { act, openPlayer } from "../ui/store";
function Offer({ l, p }: { l: League; p: CollegeRow }) {
  const t = useArt((s) => s.background),
    [active, setActive] = useState(false),
    [salary, setSalary] = useState(1025000);
  const route = collegeOffer(l, p, t);
  if (typeof route === "string" || !t)
    return <p>{typeof route === "string" ? route : "Local file required."}</p>;
  if (!active) return <button onClick={() => setActive(true)}>Negotiate entry contract</button>;
  return (
    <>
      <p>
        Opening snapshot · Three years · $87,500 AHL. Accepting ends college play in this career.
        The player reports to the AHL.
      </p>
      <select
        aria-label="Annual NHL salary"
        value={salary}
        onChange={(e) => setSalary(Number(e.target.value))}
      >
        {[975000, 1000000, 1025000].map((n) => (
          <option key={n} value={n}>
            ${n.toLocaleString("en-US")}
          </option>
        ))}
      </select>
      <button onClick={() => setActive(false)}>Keep in college</button>
      <button
        onClick={() => {
          let id = "";
          if (
            act((current) => {
              const result = signCollege(current, p, t, salary);
              id = result.id;
              return result.league;
            }, "Entry contract signed.")
          )
            openPlayer(id);
        }}
      >
        Offer entry contract
      </button>
    </>
  );
}
function Grade({ l, p }: { l: League; p: CollegeRow }) {
  const view = collegeGrade(l, p);
  if (!view) return <p>League OVR unavailable · check the season, birth date and sample.</p>;
  return (
    <div data-d1-grade>
      <p>
        League OVR {view.local} · modeled D1 grade · low confidence.{" "}
        {view.range
          ? "Projected NHL OVR " + view.range
          : "Three scout visits for an NHL projection."}
      </p>
      <Assign l={l} t={view.target} />
    </div>
  );
}
export function College({ l }: { l: League }) {
  const art = useArt((s) => s.art);
  const local = useArt((s) => s.players);
  const [busy, setBusy] = useState(false),
    [base, setBase] = useState<CollegeRow[]>([]),
    [rows, setRows] = useState<CollegeRow[]>([]),
    [error, setError] = useState(""),
    [query, search] = useState(""),
    [team, choose] = useState(""),
    [id, scout] = useState(""),
    [follow, setFollow] = useState<string[]>([]),
    [only, setOnly] = useState(false);
  async function dates(file: File) {
    setBusy(true);
    try {
      if (file.size > 4000000) throw Error();
      const input = JSON.parse(await file.text());
      const updated = withBirthDates(base, input);
      setRows(updated);
      setError("");
    } catch {
      setError("Birth dates not applied. Check the player IDs, schools and season.");
    } finally {
      setBusy(false);
    }
  }
  async function open(file: File) {
    setBusy(true);
    try {
      if (file.size > 8000000) throw Error();
      const result = collegeRows(JSON.parse(await file.text()), local);
      setBase(result);
      setRows(result);
      search("");
      choose("");
      scout("");
      setFollow([]);
      setOnly(false);
      setError("");
    } catch {
      setError("Could not read the 2026–27 D1 listing. Check the season, division and player IDs.");
    } finally {
      setBusy(false);
    }
  }
  const teams = new Map(rows.map((p) => [String(p.school), p.team]));
  const signed = new Set(
    Object.values(l.players)
      .map((p) => p.worldOrigin?.id)
      .filter(Boolean),
  );
  const list = rows.filter(
    (p) =>
      (!p.unsignedId || !signed.has("person/" + p.unsignedId)) &&
      (!team || String(p.school) === team) &&
      (!only || follow.includes(p.key)) &&
      [p.name, p.team, p.rights?.club].join(" ").toLowerCase().includes(query.trim().toLowerCase()),
  );
  const p = list.find((x) => x.key === id) ?? list[0];
  return (
    <section
      className="fx-sheet"
      aria-label="College scouting"
      style={{ overflow: "auto", padding: "1rem" }}
    >
      <h2>NCAA Division I · 2026–27</h2>
      <p>
        Open your local D1-listed.json. This snapshot and shortlist stay on this page only. They do
        not change your career.
      </p>
      <input
        type="file"
        disabled={busy}
        aria-label="Open D1 listing"
        accept=".json"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void open(file);
          event.target.value = "";
        }}
      />
      {rows.length > 0 && (
        <label>
          Optional birth dates{" "}
          <input
            type="file"
            disabled={busy}
            aria-label="Open local birth dates"
            accept=".json"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void dates(file);
              event.target.value = "";
            }}
          />
        </label>
      )}
      {error && <p role="alert">{error}</p>}
      {rows.length > 0 && (
        <>
          <p>
            {teams.size} schools · {rows.length} players · {rows.filter((x) => x.rights).length}{" "}
            dated NHL links · {rows.filter((x) => x.birth).length} confirmed birthdays
          </p>
          <div className="fx-actions">
            <select aria-label="School" value={team} onChange={(e) => choose(e.target.value)}>
              <option value="">All schools</option>
              {[...teams].map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
            <input
              aria-label="Find college players"
              placeholder="Player, school or NHL club"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
            <button aria-pressed={only} onClick={() => setOnly(!only)}>
              {only ? "Show all" : "Shortlist"} ({follow.length})
            </button>
          </div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)",
              gap: "1rem",
              marginTop: "1rem",
            }}
          >
            <div style={{ maxHeight: "40vh", overflow: "auto" }}>
              {list.map((x) => (
                <button
                  key={x.key}
                  style={{
                    display: "block",
                    width: "100%",
                    textAlign: "left",
                    whiteSpace: "normal",
                  }}
                  aria-pressed={p === x}
                  onClick={() => scout(x.key)}
                >
                  {x.name} · {x.position} · {x.team}
                </button>
              ))}
            </div>
            {p ? (
              <article data-college={p.key}>
                <Picture
                  key={p.key}
                  className="fx-face"
                  size={76}
                  file={art && p.birth ? faceOf(art, { name: p.name, birth: p.birth }) : undefined}
                >
                  <MissingFace size={76} />
                </Picture>
                <h3>{p.name}</h3>
                <p>
                  {p.team} · {p.position} · {p.year}
                </p>
                <p>{p.birth ? "Born " + p.birth : "Birth date unknown"}</p>
                <p>
                  NHL rights{" "}
                  {p.rights
                    ? p.rights.club + " as reported " + p.rights.date + " · dated snapshot"
                    : "unknown"}
                </p>
                <h4>Scouting summary</h4>
                <p>Skill chart unavailable for local listings.</p>
                <p>
                  {!p.gp
                    ? "No recorded appearances"
                    : p.gp +
                      " GP · " +
                      (p.position === "G"
                        ? (p.saves ?? "—") + " saves · " + (p.against ?? "—") + " GA"
                        : (p.goals ?? "—") + " G · " + (p.assists ?? "—") + " A")}
                </p>
                <Grade key={"grade" + p.key} l={l} p={p} />
                <Offer key={p.key} l={l} p={p} />
                <button
                  onClick={() =>
                    setFollow(
                      follow.includes(p.key)
                        ? follow.filter((x) => x !== p.key)
                        : [...follow, p.key],
                    )
                  }
                >
                  {follow.includes(p.key) ? "Remove from shortlist" : "Add to shortlist"}
                </button>
              </article>
            ) : (
              <p>No matching players.</p>
            )}
          </div>
        </>
      )}
    </section>
  );
}
