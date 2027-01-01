import { campusSummary, collegeFull } from "../franchise/collegeSeason.mts";
import { collegeProspects } from "../franchise/collegePath.mts";
import { proTarget } from "../franchise/worldWatch.mts";
import { D1, D3 } from "../franchise/collegeData.mts";
import { openDirectory } from "../ui/store";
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
function Grade({ l, p, d3 }: { l: League; p: CollegeRow; d3: boolean }) {
  const view = collegeGrade(l, p);
  if (!view)
    return (
      <>
        <p>League OVR unavailable · insufficient dated evidence.</p>
        {l.season === 2026 && (
          <Assign
            l={l}
            t={{
              club: l.user,
              league: d3 ? "local-d3" : "local-d1",
              season: l.season,
              career: false,
              name: p.name,
              team: String(p.school),
              position: p.position,
              birth: p.birth ?? "",
              id: p.key + "/" + p.school + "/" + p.position,
            }}
          />
        )}
      </>
    );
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
export function College({
  l,
  d3 = false,
  school = "",
  initial = "",
}: {
  l: League;
  d3?: boolean;
  school?: string;
  initial?: string;
}) {
  const art = useArt((s) => s.art),
    local = useArt((s) => s.players);
  const [pool] = useState(() => {
    if (d3) return D3;
    const saved = new Map(restoreD1(local).rows.map((x) => [x.key, x]));
    return D1.map((x) => {
      const prev = saved.get(x.key);
      return !x.unsignedId &&
        prev?.school === x.school &&
        prev.name === x.name &&
        prev.position === x.position
        ? { ...x, birth: prev.birth, rights: prev.rights }
        : x;
    });
  });
  const active = l.realCompetitions && l.config.nhlRules && l.season >= 2027;
  const [archive, showArchive] = useState(!!initial);
  const [schools, toggle] = useState(false),
    [query, search] = useState(""),
    [team, choose] = useState(school),
    [id, scout] = useState(initial),
    [follow, setFollow] = useState<string[]>([]),
    [only, setOnly] = useState(false);
  const teams = new Map(pool.map((p) => [String(p.school), p.team]));
  const prospects = active ? collegeProspects(l, d3 ? "NCAA D3" : "NCAA") : [];
  if (active && !archive) {
    const current = prospects.filter(
      ({ player, team: name, school: id }) =>
        (!team || String(id) === team) &&
        [player.name, name].join(" ").toLowerCase().includes(query.trim().toLowerCase()),
    );
    const selected = current.find((x) => x.player.id === id) ?? current[0];
    return (
      <section
        className="fx-sheet"
        aria-label="College scouting"
        style={{ overflow: "auto", padding: "1rem" }}
      >
        <div className="fx-actions">
          <button onClick={() => openDirectory()}>Hockey World</button>
          <h2>
            NCAA Division {d3 ? "III" : "I"} · {l.season}–{String(l.season + 1).slice(-2)}
          </h2>
          <button
            onClick={() => {
              showArchive(true);
              search("");
              scout("");
            }}
          >
            2026–27 snapshot
          </button>
        </div>
        <p>
          Career prospects · {prospects.length} fictional recruits from the USHL. Only tracked
          players are shown. School enrollment grants no NHL rights.
        </p>
        <div className="fx-actions">
          <select aria-label="School" value={team} onChange={(e) => choose(e.target.value)}>
            <option value="">All schools</option>
            {[...teams]
              .sort((a, b) => a[1].localeCompare(b[1]))
              .map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
          </select>
          <input
            aria-label="Find college players"
            placeholder="Find college players"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </div>
        {selected ? (
          <div
            style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginTop: "1rem" }}
          >
            <div style={{ maxHeight: "48vh", overflow: "auto" }}>
              {current.map((x) => (
                <button
                  key={x.player.id}
                  style={{
                    display: "block",
                    width: "100%",
                    textAlign: "left",
                    whiteSpace: "normal",
                  }}
                  aria-pressed={selected === x}
                  onClick={() => scout(x.player.id)}
                >
                  {x.player.name} · {x.player.position} · {x.team}
                </button>
              ))}
            </div>
            <div>
              <h3>{selected.player.name}</h3>
              <p>
                {selected.team} · Entered {selected.entered}
              </p>
              <p>
                {selected.player.status === "rights"
                  ? "NHL rights held by " +
                    (l.clubs.find((c) => c.id === selected.player.clubId)?.nickname ??
                      "an unconfirmed club")
                  : selected.player.status === "free"
                    ? "No active NHL rights"
                    : "Undrafted prospect"}
              </p>
              <p>
                {d3
                  ? "Division III games are not simulated."
                  : collegeFull(l)
                    ? (campusSummary(l, selected.player) ??
                      "No recorded college games this season.")
                    : "College game tracking is off in this database."}
              </p>
              <button onClick={() => openPlayer(selected.player.id)}>Open career profile</button>
              <Assign key={selected.player.id} l={l} t={proTarget(l, selected.player)} />
            </div>
          </div>
        ) : (
          <p>No tracked prospects found. New recruits are assessed at camp.</p>
        )}
      </section>
    );
  }
  const signed = new Set(
    Object.values(l.players)
      .filter((p) => p.status !== "rights" && p.status !== "pool")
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
      <div className="fx-actions">
        <button onClick={() => openDirectory()}>Hockey World</button>
        <h2>{d3 ? "NCAA Division III" : "NCAA Division I"} · 2026-27</h2>
        <button
          aria-pressed={!schools}
          onClick={() => {
            toggle(false);
            choose("");
            search("");
            setOnly(false);
          }}
        >
          Players
        </button>
        {active && (
          <button
            onClick={() => {
              showArchive(false);
              search("");
              scout("");
            }}
          >
            Career prospects
          </button>
        )}
        <button aria-pressed={schools} onClick={() => toggle(true)}>
          Teams
        </button>
      </div>
      <p>
        Roster snapshot · Magisterial API · Only confirmed active rights can be traded in supplied
        NHL careers.
      </p>
      {schools ? (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit,minmax(240px,1fr))",
            gap: 6,
          }}
        >
          {[...teams]
            .sort((a, b) => a[1].localeCompare(b[1]))
            .map(([k, v]) => (
              <button
                key={k}
                style={{ whiteSpace: "normal" }}
                onClick={() => {
                  choose(k);
                  toggle(false);
                  search("");
                  setOnly(false);
                  scout("");
                }}
              >
                {v}
              </button>
            ))}
        </div>
      ) : (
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
              {only ? "Show all" : "College watchlist"} ({follow.length})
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
            <div key={team + query} style={{ maxHeight: "48vh", overflow: "auto" }}>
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
                <p>Skill chart unavailable for snapshot listings.</p>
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
                <Grade d3={d3} key={"grade" + p.key} l={l} p={p} />
                {linked?.status === "pool" ? (
                  <p>Draft prospect · not available for free agency.</p>
                ) : p.unsignedId ? (
                  <Offer key={p.key} l={l} p={p} />
                ) : (
                  <p>Signing unavailable · eligibility or active rights unconfirmed.</p>
                )}
                <button
                  onClick={() =>
                    setFollow(
                      follow.includes(p.key)
                        ? follow.filter((x) => x !== p.key)
                        : [...follow, p.key],
                    )
                  }
                >
                  {follow.includes(p.key)
                    ? "Remove from college watchlist"
                    : "Add to college watchlist"}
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
