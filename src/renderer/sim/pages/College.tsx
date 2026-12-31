import { faceOf } from "../franchise/art.mts";
import { MissingFace, Picture } from "../ui/parts";
import { useState } from "react";
import {
  openingCollege,
  collegeRows,
  withBirthDates,
  type CollegeRow,
} from "../franchise/college.mts";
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
  if (!l.realCompetitions)
    return <p>Directory only. Use a supplied NHL career to trade or sign confirmed rights.</p>;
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
const cache = "chayka-d1-2026";
function restoreD1(local?: string) {
  try {
    const saved = localStorage.getItem(cache);
    if (saved) {
      const data = JSON.parse(saved),
        base = collegeRows(data.list, local);
      return { base, rows: data.dates ? withBirthDates(base, data.dates) : base };
    }
  } catch {
    return { base: [], rows: [], error: "Saved D1 file unreadable. Reopen the listing." };
  }
  return { base: [], rows: [] };
}
export function College({ l }: { l: League }) {
  const art = useArt((s) => s.art);
  const local = useArt((s) => s.players);
  const [saved] = useState(() => restoreD1(local));
  const [keep, remember] = useState(!!saved.rows.length);
  const [busy, setBusy] = useState(false),
    [base, setBase] = useState<CollegeRow[]>(saved.base),
    [rows, setRows] = useState<CollegeRow[]>(saved.rows),
    [error, setError] = useState(saved.error ?? ""),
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
      if (keep) {
        try {
          const data = JSON.parse(localStorage.getItem(cache) ?? "null");
          if (data?.list) localStorage.setItem(cache, JSON.stringify({ ...data, dates: input }));
        } catch {
          setError("Birth dates loaded only for this visit.");
        }
      }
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
      const list = JSON.parse(await file.text());
      const result = collegeRows(list, local);
      setBase(result);
      setRows(result);
      search("");
      choose("");
      scout("");
      setFollow([]);
      setOnly(false);
      setError("");
      if (keep) {
        try {
          localStorage.setItem(cache, JSON.stringify({ list }));
        } catch {
          setError("File loaded only for this visit. Local storage full.");
        }
      }
    } catch {
      setError("Could not read the 2026–27 D1 listing. Check the season, division and player IDs.");
    } finally {
      setBusy(false);
    }
  }
  const pool = rows.length ? rows : openingCollege();
  const teams = new Map(pool.map((p) => [String(p.school), p.team]));
  const signed = new Set(
    Object.values(l.players)
      .filter((p) => p.status !== "rights")
      .map((p) => p.worldOrigin?.id)
      .filter(Boolean),
  );
  const list = pool.filter(
    (p) =>
      (!p.unsignedId || !signed.has("person/" + p.unsignedId)) &&
      (!team || String(p.school) === team) &&
      (!only || follow.includes(p.key)) &&
      [p.name, p.team, p.team === "Boston University" ? "BU" : "", p.rights?.club]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const p = list.find((x) => x.key === id) ?? list[0];
  const linked = p?.unsignedId
    ? Object.values(l.players).find(
        (q) =>
          q.worldOrigin?.id === "person/" + p.unsignedId &&
          q.name === p.name &&
          q.birth === p.birth,
      )
    : undefined;
  const owner = linked && l.clubs.find((c) => c.id === linked.clubId);
  return (
    <section
      className="fx-sheet"
      aria-label="College scouting"
      style={{ overflow: "auto", padding: "1rem" }}
    >
      <h2>NCAA Division I · 2026–27</h2>
      <p>
        {rows.length
          ? "Local D1 listing loaded."
          : "Four opening prospects only. For full coverage open an authorized D1-listed.json."}{" "}
        Active rights are tradable in supplied NHL careers. Other listings are scouting records.
      </p>
      <label>
        <input
          type="checkbox"
          checked={keep}
          onChange={(e) => {
            remember(e.target.checked);
            if (!e.target.checked) localStorage.removeItem(cache);
          }}
        />
        Remember future imports on this device (uncheck to forget)
      </label>
      <p></p>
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
      {pool.length > 0 && (
        <>
          <p>
            {teams.size} schools · {pool.length} players · {pool.filter((x) => x.rights).length}{" "}
            dated NHL links · {pool.filter((x) => x.birth).length} confirmed birthdays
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
                  {owner
                    ? owner.city + " " + owner.nickname + " (career)"
                    : p.rights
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
                <>
                  {linked && (
                    <button onClick={() => openPlayer(linked.id)}>Open career profile</button>
                  )}
                </>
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
