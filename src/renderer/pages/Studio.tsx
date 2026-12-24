import { shortDay } from "../models/matchStyle";
import { useSort } from "../components/SortHeading";
import { nhlClubs } from "../models/frontOffice.mjs";
import { parseRatings, template } from "../models/ratingsSheet.mjs";
import { SaveActions, submitEdit, type Choice } from "../components/SaveActions";
import { DraftMap } from "../components/Native";
import { useState } from "react";
import type { League, Player } from "../types";
import { Avatar, Crest } from "../components/Artwork";
import PlayerEditor from "../components/PlayerEditor";
import { ContractDesk } from "../components/ContractDesk";
import { LineupReview } from "../components/LineupReview";
import { ChangeLog } from "../components/ChangeLog";
import { WorkspaceDialog } from "../components/WorkspacePanels";
import { QuickRatings } from "../components/QuickRatings";
import { Scope } from "../components/Scope";
import { TradeDesk } from "../components/TradeDesk";
import { Scouting } from "../components/Scouting";
import { TeamHubLink } from "./TeamHub";
import { ArrowUpRight, ListChecks, Shield, Users } from "lucide-react";
import { Development } from "../components/Development";

type Review = {
  ticket: string;
  changes: { player: string; label: string; before: number; after: number }[];
};
function Bulk({ d }: { d: League }) {
  const [team, pick] = useState(d.controlledTeam ?? 0),
    [query, search] = useState(""),
    [selected, select] = useState<Player[]>([]);
  const [attr, choose] = useState("Speed"),
    [value, set] = useState(1),
    [mode, change] = useState("Adjust");
  const [review, show] = useState<Review>(),
    [status, tell] = useState(""),
    [busy, wait] = useState(false);
  const rows = d.players.filter(
    (p) =>
      p.team === team &&
      p.name.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const options = Object.keys(
    (selected[0] ?? rows[0])?.bio.attributes ?? {},
  ).filter(
    (k) =>
      k !== "Overall" &&
      (!selected.length || selected.every((p) => k in p.bio.attributes)),
  );
  function reset() {
    show(undefined);
    tell("");
  }
  const [sheet, editSheet] = useState("");
  let imported: Map<number, number> | undefined;
  let problem = "";
  if (mode === "Spreadsheet" && sheet) {
    try {
      imported = parseRatings(sheet, d.version, selected, attr);
    } catch (error) {
      problem = String(error);
    }
  }
  const after = (p: Player) =>
    mode === "Spreadsheet"
      ? (imported?.get(p.offset) ?? p.bio.attributes[attr])
      : mode === "Set"
        ? value
        : p.bio.attributes[attr] + value;
  const changed = selected.filter((p) => after(p) !== p.bio.attributes[attr]);
  async function send(action: "preview" | Choice) {
    wait(true);
    tell("");
    try {
      const batch = changed.map((p) => ({
        offset: p.offset,
        playerId: p.playerId,
        values: {
          ["active_" + attr.toLowerCase().replaceAll(" ", "_")]: after(p),
        },
      }));
      const result = await submitEdit(action, {
        ...batch[0],
        values: {},
        version: d.version,
        batch,
        ticket: review?.ticket,
      });
      if (action === "preview") show(result as Review);
      else {
        show(undefined);
        if (action === "export")
          tell(
            "Verified copy saved in " + (result as { folder: string }).folder,
          );
      }
    } catch (e) {
      show(undefined);
      tell(String(e));
    } finally {
      wait(false);
    }
  }
  const eligible = rows.filter((p) => p.position !== "G");
  const { rows: sorted, headings } = useSort(eligible, [
    { key: "name", label: `Player, ${selected.length} selected`, value: (p) => p.name },
    { key: "position", label: "Pos", value: (p) => p.position },
    { key: "overall", label: "OVR", value: (p) => p.bio.overall },
    { key: "rating", label: attr, value: (p) => p.bio.attributes[attr] },
  ]);
  return (
    <section className="guide">
      <h2>Mass roster editor</h2>
      <p>
        Review up to 50 skaters at once. Edit goalies in their player profiles.
        Stored overall may stay unchanged after a ratings edit.
      </p>
      <fieldset disabled={busy}>
        <div className="tools">
          <Crest d={d} team={team} />
          <select
            aria-label="Editing team"
            value={team}
            onChange={(e) => {
              pick(Number(e.target.value));
              select([]);
              reset();
            }}
          >
            {Object.entries(d.teams)
              .filter(([id]) => d.players.some((p) => p.team === Number(id)))
              .map(([id, name]) => (
                <option value={id} key={id}>
                  {name}
                </option>
              ))}
          </select>
          <input
            type="search"
            placeholder="Filter skaters"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          <button
            disabled={eligible.length > 50}
            onClick={() => {
              select(eligible);
              reset();
            }}
          >
            Select filtered
          </button>
          <button
            onClick={() => {
              select([]);
              reset();
            }}
          >
            Clear
          </button>
        </div>
        <div className="tools">
          <select
            aria-label="Attribute"
            value={attr}
            onChange={(e) => {
              choose(e.target.value);
              reset();
            }}
          >
            {options.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
          <select
            aria-label="Change type"
            value={mode}
            onChange={(e) => {
              change(e.target.value);
              set(e.target.value === "Set" ? 80 : 1);
              reset();
            }}
          >
            <option>Adjust</option>
            <option>Set</option>
            <option>Spreadsheet</option>
          </select>
          {mode === "Spreadsheet" ? (
            <button
              disabled={!selected.length || !options.includes(attr)}
              onClick={() => {
                editSheet(template(d.version, selected, attr));
                reset();
              }}
            >
              Generate CSV
            </button>
          ) : (
            <input
              aria-label="Value"
              type="number"
              value={value}
              onChange={(e) => {
                set(Number(e.target.value));
                reset();
              }}
            />
          )}
          <button
            className="primary"
            disabled={
              !changed.length ||
              !options.includes(attr) ||
              !Number.isInteger(value) ||
              changed.some((p) => after(p) < 1 || after(p) > 99)
            }
            onClick={() => send("preview")}
          >
            Review {changed.length} changes
          </button>
        </div>
        {mode === "Spreadsheet" && (
          <div>
            <p>
              Select skaters and one attribute, then generate CSV. Copy the
              table into a spreadsheet or edit here. Change only Proposed, then
              paste the entire table including the header. Generating again
              replaces the text.
            </p>
            <textarea
              aria-label="Ratings CSV or spreadsheet cells"
              className="w-full font-mono"
              rows={6}
              wrap="off"
              maxLength={65536}
              value={sheet}
              onChange={(event) => {
                editSheet(event.target.value);
                reset();
              }}
            />
            {problem && <p role="alert">{problem}</p>}
          </div>
        )}
        {review && (
          <section className="guide">
            <h2>Confirm changes</h2>
            <p>
              These ratings change the selected attributes. Stored overall may
              stay unchanged. If the compressed save needs more space, try a
              single skater or make a new manual checkpoint and regenerate the
              sheet.
            </p>
            {review.changes.map((r, i) => (
              <p key={i}>
                {r.player} · {r.label}　{r.before} → {r.after}
              </p>
            ))}
            <SaveActions
              d={d}
              busy={busy}
              save={send}
              cancel={() => show(undefined)}
            />
          </section>
        )}
        <p role="status">{busy ? "Checking the save…" : status}</p>
        <div className="sheet">
          <table>
            <thead>
              <tr>{headings}<th>Proposed</th></tr>
            </thead>
            <tbody>
              {sorted.map((p) => (
                <tr key={p.offset}>
                  <td>
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={selected.includes(p)}
                        disabled={
                          selected.length >= 50 && !selected.includes(p)
                        }
                        onChange={(e) => {
                          select(
                            e.target.checked
                              ? [...selected, p]
                              : selected.filter((x) => x !== p),
                          );
                          reset();
                        }}
                      />
                      <Avatar p={p} />
                      {p.name}
                    </label>
                  </td>
                  <td>{p.position}</td>
                  <td>{p.bio.overall}</td>
                  <td>{p.bio.attributes[attr] ?? "—"}</td>
                  <td>{selected.includes(p) ? after(p) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </fieldset>
    </section>
  );
}
const positions = ["C", "LW", "RW", "LD", "RD", "G"];
const defaults = {
  first: "",
  last: "",
  birth: "2009-01-01",
  position: "C",
  shot: "Left",
  grade: 75,
  potential: "Top six",
  notes: "",
};
type Prospect = typeof defaults & { id: string; year: number };
function Classes({ d }: { d: League }) {
  const [pool, store] = useState<Prospect[]>(() =>
    JSON.parse(localStorage.getItem("studio.pool") || "[]"),
  );
  const [year, season] = useState(
    Number(d.overview.simulationDate?.slice(0, 4) ?? 2026) + 1,
  );
  const [form, fill] = useState({ ...defaults, id: "" }),
    [target, link] = useState<Player>(),
    [filter, search] = useState("");
  const players = pool
    .filter((p) => p.year === year)
    .sort((a, b) => b.grade - a.grade);
  const board = useSort(players.map((p, i) => ({ p, rank: i + 1 })), [
    { key: "rank", label: "Rank", value: (r) => -r.rank },
    { key: "name", label: "Player", value: (r) => r.p.last + " " + r.p.first },
    { key: "position", label: "Position", value: (r) => r.p.position },
    { key: "grade", label: "Grade", value: (r) => r.p.grade },
    { key: "potential", label: "Ceiling", value: (r) => r.p.potential },
  ]);
  function update(next: Prospect[]) {
    localStorage.setItem("studio.pool", JSON.stringify(next));
    store(next);
  }
  function add() {
    const id = form.id || crypto.randomUUID();
    update([...pool.filter((p) => p.id !== id), { ...form, id, year }]);
    fill({ ...defaults, id: "" });
    link(undefined);
  }
  const [notice, notify] = useState("");
  async function importClass(file: File) {
    try {
      if (file.size > 2_000_000)
        throw Error("Choose a class smaller than 2 MB.");
      const incoming = JSON.parse(await file.text());
      const { year: y, players: rows } = incoming;
      if (
        !Number.isInteger(y) ||
        y < 2026 ||
        y > 2199 ||
        !Array.isArray(rows) ||
        !rows.length ||
        rows.length > 1000
      )
        throw Error("Invalid class year or size.");
      const ids = new Set(pool.map((p) => p.id));
      const fresh: Prospect[] = [];
      for (const row of rows) {
        if (
          !row ||
          row.year !== y ||
          !positions.includes(row.position) ||
          !["Left", "Right"].includes(row.shot) ||
          !Number.isInteger(row.grade) ||
          row.grade < 1 ||
          row.grade > 99 ||
          typeof row.id !== "string" ||
          !row.id ||
          row.id.length > 80
        )
          throw Error("Invalid player details.");
        for (const k of ["first", "last", "birth", "potential", "notes"])
          if (
            typeof row[k] !== "string" ||
            (k !== "notes" && !row[k].trim()) ||
            row[k].length > (k === "notes" ? 500 : 24)
          )
            throw Error("Invalid prospect text.");
        if (
          !/^\d{4}-\d{2}-\d{2}$/.test(row.birth) ||
          new Date(row.birth).toISOString().slice(0, 10) !== row.birth
        )
          throw Error("Invalid birthday.");
        if (!ids.has(row.id)) {
          ids.add(row.id);
          fresh.push({
            id: row.id,
            year: y,
            first: row.first,
            last: row.last,
            birth: row.birth,
            position: row.position,
            shot: row.shot,
            grade: row.grade,
            potential: row.potential,
            notes: row.notes,
          });
        }
      }
      update([...pool, ...fresh]);
      season(y);
      fill({ ...defaults, id: "" });
      link(undefined);
      notify(fresh.length + " players added. Existing IDs skipped.");
    } catch (e) {
      notify(String(e));
    }
  }
  function exportClass() {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify({ year, players }, null, 2)], {
        type: "application/json",
      }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "Blue-Line-" + year + ".json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const [y, m, day] = form.birth.split("-").map(Number);
  return (
    <>
      <section className="guide">
        <h2>Create players and draft classes</h2>
        <p>
          Classes are stored locally across franchises. Grades, potential and
          notes are scouting projections. Export the board as JSON or adapt an
          existing player in a copy. No draft eligibility or new database rows
          are written.
        </p>
        <div className="tools">
          <label>
            Draft year{" "}
            <input
              type="number"
              min="2026"
              max="2199"
              value={year}
              onChange={(e) => {
                season(Number(e.target.value));
                fill({ ...defaults, id: "" });
                link(undefined);
              }}
            />
          </label>
          <button disabled={!players.length} onClick={exportClass}>
            Export class · {players.length}
          </button>
        </div>
        <label>
          Import class JSON{" "}
          <input
            type="file"
            accept=".json"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void importClass(f);
              e.target.value = "";
            }}
          />
        </label>
        <p role="status">{notice}</p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            add();
          }}
        >
          <div className="studioForm">
            {(
              ["first", "last", "birth", "grade", "potential", "notes"] as const
            ).map((k) => (
              <label key={k}>
                {
                  {
                    first: "First name",
                    last: "Last name",
                    birth: "Birth date",
                    grade: "Scouting grade",
                    potential: "Ceiling",
                    notes: "Scout notes",
                  }[k]
                }
                <input
                  required={k !== "notes"}
                  type={
                    k === "birth" ? "date" : k === "grade" ? "number" : "text"
                  }
                  min={k === "grade" ? 1 : undefined}
                  max={k === "grade" ? 99 : undefined}
                  maxLength={k === "notes" ? 500 : 24}
                  value={form[k]}
                  onChange={(e) =>
                    fill({
                      ...form,
                      [k]:
                        k === "grade" ? Number(e.target.value) : e.target.value,
                    })
                  }
                />
              </label>
            ))}
            <label>
              Position
              <select
                value={form.position}
                onChange={(e) => {
                  link(undefined);
                  fill({ ...form, position: e.target.value });
                }}
              >
                {positions.map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </select>
            </label>
            <label>
              Shoots or catches
              <select
                value={form.shot}
                onChange={(e) => fill({ ...form, shot: e.target.value })}
              >
                <option>Left</option>
                <option>Right</option>
              </select>
            </label>
          </div>
          <div className="tools">
            <button
              className="primary"
              disabled={
                !Number.isInteger(year) ||
                year < 2026 ||
                year > 2199 ||
                !form.first.trim() ||
                !form.last.trim()
              }
            >
              {form.id ? "Update player" : "Create player"}
            </button>
            <button
              type="button"
              onClick={() => {
                fill({ ...defaults, id: "" });
                link(undefined);
              }}
            >
              Clear
            </button>
          </div>
        </form>
        <table>
          <thead>
            <tr>{board.headings}<th>Profile</th></tr>
          </thead>
          <tbody>
            {board.rows.map(({ p, rank }) => (
              <tr key={p.id}>
                <td>{rank}</td>
                <td>
                  {p.first} {p.last}
                </td>
                <td>{p.position}</td>
                <td>{p.grade}</td>
                <td>{p.potential}</td>
                <td>
                  <button
                    onClick={() => {
                      fill(p);
                      link(undefined);
                    }}
                  >
                    Edit
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      {sessionStorage.getItem("blue-edit-mode") === "on" && <DraftMap key={year} d={d} year={year} players={players} />}
      {form.id && (
        <section className="guide">
          <h2>Adapt a player in a copy</h2>
          <p>
            Select an existing {form.position}. This replaces their name, birth
            date and handedness and disables the old portrait. Team, player ID,
            draft history, contract and statistics stay with that record. Review
            the fields before export.
          </p>
          <input
            placeholder="Find existing player"
            value={filter}
            onChange={(e) => {
              search(e.target.value);
              link(undefined);
            }}
          />
          <div className="tools">
            {filter.trim().length >= 2 &&
              d.players
                .filter(
                  (p) =>
                    p.position === form.position &&
                    p.name.toLowerCase().includes(filter.toLowerCase()),
                )
                .slice(0, 8)
                .map((p) => (
                  <button key={p.offset} onClick={() => link(p)}>
                    {p.name} · {d.teams[p.team]}
                  </button>
                ))}
          </div>
          {target && sessionStorage.getItem("blue-edit-mode") === "on" && (
            <>
              <h3>
                {target.name} → {form.first} {form.last}
              </h3>
              <PlayerEditor
                key={target.offset + JSON.stringify(form)}
                d={d}
                p={target}
                initial={{
                  first_name: form.first.trim(),
                  last_name: form.last.trim(),
                  birth_year: y,
                  birth_month: m,
                  birth_day: day,
                  shoots: form.shot === "Right" ? 1 : 0,
                  portrait_flag: 0,
                }}
              />
            </>
          )}
        </section>
      )}
    </>
  );
}
export function Studio({ d, open, playerBrowser }: { d: League; open: (p: Player) => void; playerBrowser: React.ReactNode }) {
  const [tab, setTab] = useState<string>();
  const [tool, setTool] = useState("Browse");
  const [tradeClub, setTradeClub] = useState(d.controlledTeam);
  const tradeClubs = nhlClubs(d);
  const clubPlayers = d.players.filter(p => d.controlledTeam != null && p.team === d.controlledTeam)
    .sort((a, b) => (b.bio.overall ?? 0) - (a.bio.overall ?? 0)).slice(0, 4);
  const recentGames = d.overview.season.games.filter(g => g.result && d.controlledTeam != null && g.teams.includes(d.controlledTeam)).slice(-4).reverse();
  const editing = sessionStorage.getItem("blue-edit-mode") === "on";
  const editPrompt = <p>Enable Edit mode in Settings to review and export franchise edits.</p>;
  const tools = [
    { label: "Browse", content: playerBrowser },
    { label: "Attributes", content: editing ? <QuickRatings d={d} /> : editPrompt },
    { label: "Contracts", content: editing ? <ContractDesk d={d} /> : editPrompt },
    { label: "Development", content: <Development d={d} /> },
    { label: "Draft classes", content: <Classes d={d} /> },
    { label: "Scouting", content: <Scouting d={d} open={open} /> },
  ];
  return (
    <section className="work viewport-workspace studio-page">
      <div className="studio-banner">
        <div><h1>Roster studio</h1><p>{d.controlledTeam === null ? d.slot : d.teams[d.controlledTeam]}</p></div>
        {d.controlledTeam !== null && <Crest d={d} team={d.controlledTeam} />}
      </div>
      {tab ? <div className="expanded-heading"><button onClick={() => setTab(undefined)}>← Studio</button><h2>{tab}</h2></div> :
        <div className="studio-destinations" role="group" aria-label="Studio sections">
          {[
            { name: "Players", detail: "Profiles, attributes, contracts and scouting", Icon: Users },
            { name: "Teams", detail: "Team hubs, trade comparison and lineup checks", Icon: Shield },
            { name: "Change Log", detail: "Compare changes between save snapshots", Icon: ListChecks },
          ].map(({ name, detail, Icon }) => <button key={name} aria-label={name} onClick={() => setTab(name)}>
            <Icon className="studio-destination-icon" aria-hidden /><strong>{name}</strong>
            <span className="studio-destination-description">{detail}</span>
            {name === "Players" && <div className="studio-index">{clubPlayers.map(p => <div key={p.offset}><Avatar p={p}/><span>{p.name}</span><b>{p.bio.overall ?? "—"} OVR</b></div>)}</div>}
            {name === "Teams" && <div className="studio-index">{recentGames.map(g => {
              const opponent = g.teams.find(id => id !== d.controlledTeam) ?? g.teams[0];
              return <div key={g.day}><Crest d={d} team={opponent}/><span>{d.teams[opponent]}</span><b>{shortDay(g.day)}</b></div>;
            })}</div>}
            {name === "Change Log" && <div className="studio-index"><div><span>Loaded save</span><b>{d.slot}</b></div><div><span>Simulation date</span><b>{d.overview.simulationDate ? shortDay(d.overview.simulationDate) : "—"}</b></div></div>}<ArrowUpRight className="studio-destination-arrow" aria-hidden />
          </button>)}
        </div>}
      {tab === "Players" && <>
        <div className="tools" aria-label="Player tools">
          {tools.map(({label}) => <button key={label} aria-pressed={tool === label} onClick={() => setTool(label)}>{label}</button>)}
        </div>
        {tools.find(({label}) => label === tool)?.content}
      </>}
      {tab === "Teams" && <>
        <h2>Trade comparison <Scope /></h2>
        <p>Compare payroll between any two clubs, or draft a commissioner proposal. Nothing here changes your save. To make a trade, use Front office → Trades.</p>
        <label>First club <select value={tradeClub ?? ""} onChange={(event) => setTradeClub(event.target.value ? Number(event.target.value) : null)}>
          <option value="">Select a club</option>
          {tradeClubs.map((id) => <option key={id} value={id}>{d.teams[id]}</option>)}
        </select></label>
        {tradeClub !== null && <TradeDesk key={tradeClub} d={d} open={open} club={tradeClub} expanded />}
        <TeamHubLink d={d} team={tradeClub} open={open} />
        <WorkspaceDialog label="Lineup check"><LineupReview d={d} /></WorkspaceDialog>
      </>}
      {tab === "Change Log" && <ChangeLog d={d} />}
    </section>
  );
}
