import { useEffect, useRef, useState } from "react";
import { Avatar } from "../components/Artwork";
import { LineBoards } from "../components/LineBoards";
import { NativeBatch, ScratchMove } from "../components/Native";
import { Filters, search } from "../components/PlayerFilters";
import { RotatingPanel } from "../components/RotatingPanel";
import { contractGroup } from "../models/feedback.mjs";
import { age, cash, matches, pos, signed } from "../models/format";
import { years as draftYears, pool as prospectPool } from "../models/scoutModel.mjs";
import { useClubView } from "../state/clubView";
import { assigned, type Assignment, usePlan } from "../state/rosterPlan";
import type { Player, Props } from "../types";
import { TeamHubLink } from "./TeamHub";

export function Roster({ d, open, contracts }: Props & { contracts: () => void }) {
  const { plan, update } = usePlan(d);
  const level = useClubView((state) => state.level);
  const [page, setPage] = useState(0);
  const rosterSheet = useRef<HTMLElement>(null);
  const [pageSize, setPageSize] = useState(10);
  const [showcaseSize, setShowcaseSize] = useState(3);
  const [tab, choose] = useState<string>(level),
    [q, setQ] = useState(""),
    [position, filter] = useState("All positions"),
    [sort, order] = useState("Overall");
  useEffect(() => {
    choose(level);
    setQ("");
    filter("All positions");
  }, [level]);
  useEffect(() => setPage(0), [tab, q, position, sort]);
  useEffect(() => {
    const sheet = rosterSheet.current;
    if (!sheet) return;
    const resize = () => {
      const header = sheet.querySelector("thead")?.getBoundingClientRect().height ?? 40;
      const row = Math.max(48, ...Array.from(sheet.querySelectorAll("tbody tr"), (item) => item.getBoundingClientRect().height));
      const top = sheet.getBoundingClientRect().top + window.scrollY;
      const available = window.innerHeight - top - header - 80;
      const nextSize = Math.max(1, Math.floor(available / Math.ceil(row)));
      setPageSize((oldSize) => {
        if (oldSize === nextSize) return oldSize;
        return nextSize;
      });
      setShowcaseSize(window.innerHeight >= 1280 ? 4 : window.innerHeight >= 990 ? 3 : 2);
    };
    resize();
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, [tab, q, position, sort, level]);
  const id = d.controlledTeam,
    farm = d.overview.affiliate;
  if (id === null) return <main>Controlled team unavailable.</main>;
  const org = d.players.filter(
    (p) => p.owner === id || p.team === id || p.team === farm,
  );
  const nhl = org.filter((p) => assigned(p, d, plan) === id),
    ahl = org.filter((p) => assigned(p, d, plan) === farm);
  const targets: Record<string, Player[]> = {
    NHL: nhl,
    AHL: ahl,
    Unsigned: org.filter((p) => p.owner === id && p.statusCode === 1),
    "Other rights": org.filter(
      (p) =>
        p.owner === id &&
        p.statusCode !== 1 &&
        p.team !== id &&
        p.team !== farm,
    ),
    Injured: org.filter((p) => p.injury),
    Plan: org.filter((p) => plan[p.playerId]),
  };
  const visible = targets[tab]
    .filter(
      (p) =>
        matches(p.name, q) &&
        (position === "All positions" || position === p.position),
    )
    .sort((a, b) => {
      if (sort === "Salary") return b.salary - a.salary;
      if (sort === "Name") return a.name.localeCompare(b.name);
      if (sort === "Age") return (age(a, d) ?? 999) - (age(b, d) ?? 999);
      return (
        (sort === "Depth" ? a.position.localeCompare(b.position) : 0) ||
        (b.bio.overall ?? 0) - (a.bio.overall ?? 0)
      );
    });
  const lastPage = Math.max(0, Math.ceil(visible.length / pageSize) - 1);
  const currentPage = Math.min(page, lastPage);
  const draftYear = draftYears(d.players).find((year) => year >= (d.overview.year ?? 0));
  const prospects = draftYear ? prospectPool(d.players, draftYear).filter((p) => p.bio.overall != null).slice(0, showcaseSize) : [];
  const moves = org
    .filter(
      (p) =>
        farm !== null &&
        (plan[p.playerId] === "NHL" || plan[p.playerId] === "AHL") &&
        assigned(p, d, plan) !== p.team,
    )
    .map((p) => ({
      offset: p.offset,
      playerId: p.playerId,
      values: { roster_team: assigned(p, d, plan)! },
    }));
  return (
    <main className="work roster-screen">
      <small>
        {d.slot} / {d.teams[id]}
      </small>
      <div className="roster-title">
        <h1>Roster planner</h1>
        <span>{level}</span>
      </div>
      <div className="roster-layout">
      <aside className="roster-tools">
        <LineBoards key={d.version} d={d} />
        <RotatingPanel key={level} label="Contracts" tabs={["Highest salaries", "Expiring deals"]}>
          {(index) => {
            const records = (level === "NHL" ? nhl : ahl).filter((p) => p.owner === id && signed(p) && (index === 0 || p.term === 1))
              .sort((a, b) => b.salary - a.salary || a.name.localeCompare(b.name)).slice(0, showcaseSize);
            return records.length ? records.map((p) => <button className="contract-preview-row" key={p.offset} onClick={() => open(p)}>
              <Avatar p={p} /><strong>{p.name}</strong><span>{p.salary > 0 ? cash(p.salary) : "Unknown"} · {p.term} yr</span>
            </button>) : <p>No matching signed players.</p>;
          }}
        </RotatingPanel>
        <section className="scouting-preview">
          <div className="rotation-heading"><h2>Scouting</h2>{draftYear && <small>{draftYear} class</small>}</div>
          {prospects.length ? prospects.map((p) => (
            <button className="contract-preview-row" key={p.offset} onClick={() => {
              if (window.confirm("Open this prospect’s profile and reveal stored ratings and potential?")) open(p);
            }}><Avatar p={p} /><strong>{p.name}</strong><span>{p.position}</span></button>
          )) : <p>No rated prospects available.</p>}
        </section>
      </aside>
      <div className="roster-main">
      {tab === "Plan" && <p className="notice">
        Local plan for this snapshot. Scratches stay on payroll. Waivers and
        game eligibility are unchecked. Review call-ups and send-downs in Plan.
        Choose a replacement for each planned scratch in Plan. The game may
        rebuild lines.
      </p>}
      {tab === "Plan" && sessionStorage.getItem("blue-edit-mode") === "on" &&
        org
          .filter(
            (p) =>
              p.team === id &&
              p.position !== "G" &&
              plan[p.playerId] === "Scratch",
          )
          .map((p) => <ScratchMove key={p.playerId} d={d} p={p} />)}
      {tab === "Plan" && moves.length > 0 && sessionStorage.getItem("blue-edit-mode") === "on" && (
        <NativeBatch
          key={JSON.stringify(moves)}
          d={d}
          batch={moves}
          mode="roster"
        />
      )}
      <div className="tools">
        <button aria-pressed={tab === level} onClick={() => choose(level)}>Active roster</button>
        {Object.entries(targets).filter(([key]) => key !== "NHL" && key !== "AHL").map(([key, players]) => (
          <button
            className={tab === key ? "primary" : ""}
            key={key}
            onClick={() => {
              choose(key);
              setQ("");
              filter("All positions");
            }}
          >
            {key} {players.length}
          </button>
        ))}
        <button disabled={!Object.keys(plan).length} onClick={() => update({})}>
          Reset plan
        </button>
      </div>
      <div className="tools">
        <button onClick={contracts}>Contracts</button>
        <TeamHubLink d={d} team={level === "NHL" ? id : farm} open={open} />
        {search(q, setQ)}
        <Filters
          label="Position"
          values={["All positions", "C", "LW", "RW", "LD", "RD", "G"]}
          value={position}
          set={filter}
        />
        <Filters
          label="Sort roster"
          value={sort}
          values={["Overall", "Depth", "Age", "Name", "Salary"]}
          set={order}
        />
      </div>
      <section className="sheet" ref={rosterSheet}>
        <table>
          <thead>
            <tr>
              {[
                "Player",
                "Pos",
                "OVR",
                "Age",
                "Potential",
                "Save team",
                "Salary",
                "Years",
                "Assignment",
              ].map((k) => (
                <th key={k}>{k}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visible.slice(currentPage * pageSize, (currentPage + 1) * pageSize).map((p) => (
              <tr key={p.offset} className={"player-hit-row " + (plan[p.playerId] ? "selected" : "")}
                onClick={(event) => {
                  if (!(event.target as HTMLElement).closest("button, select, input, label, a")) open(p);
                }}>
                <td>
                  <button onClick={() => open(p)}>
                    <Avatar p={p} />
                    {p.name}
                    {p.injury ? " ✚" : ""}
                  </button>
                </td>
                <td>{pos(p)}</td>
                <td>
                  <b>{p.bio.overall ?? "—"}</b>
                </td>
                <td>{age(p, d) ?? "—"}</td>
                <td>{p.bio.potential ?? "—"}</td>
                <td>{d.teams[p.team]}</td>
                <td>{p.owner === id && signed(p) ? (p.salary > 0 ? cash(p.salary) : "Unknown") : contractGroup(p, id, farm) ?? "Unverified"}</td>
                <td>{p.owner === id && signed(p) ? p.term : "—"}</td>
                <td>
                  {signed(p) &&
                  p.owner === id &&
                  farm !== null &&
                  (p.team === id || p.team === farm) ? (
                    <select
                      aria-label={"Assignment for " + p.name}
                      value={plan[p.playerId] || ""}
                      onChange={(e) => {
                        const next = { ...plan };
                        if (!e.target.value) delete next[p.playerId];
                        else next[p.playerId] = e.target.value as Assignment;
                        update(next);
                      }}
                    >
                      <option value="">{p.team === id ? "NHL" : "AHL"}</option>
                      {p.team === id ? (
                        <>
                          <option value="AHL">AHL</option>
                          <option value="Scratch">Scratched</option>
                        </>
                      ) : (
                        <option value="NHL">NHL</option>
                      )}
                    </select>
                  ) : (
                    "—"
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!visible.length && <p>No matching players.</p>}
      </section>
      <div className="roster-pages" aria-label="Roster pages">
        <button disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>Previous</button>
        <span role="status">Page {currentPage + 1} of {lastPage + 1} · {visible.length} players</span>
        <button disabled={currentPage === lastPage} onClick={() => setPage(currentPage + 1)}>Next</button>
      </div>
      </div>
      </div>
    </main>
  );
}
