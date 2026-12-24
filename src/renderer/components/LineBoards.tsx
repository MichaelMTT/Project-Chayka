import { BoardPreflight } from "./BoardPreflight";
import { currentDraft } from "../models/boardCheck.mjs";
import { LineReview } from "./LineReview";
import { DraftShelf } from "./DraftShelf";
import { useMemo, useState, type DragEvent } from "react";
import { savedLines } from "../models/frontOffice.mjs";
import { WorkspaceDialog } from "./WorkspacePanels";
import type { League } from "../types";
import { useClubView } from "../state/clubView";
import { Avatar } from "./Artwork";
import { RotatingPanel } from "./RotatingPanel";
import {
  sessionBoards,
  keyOf,
  depth,
  slots,
  blank,
  issues,
  propose,
  type Boards,
  type Lines,
} from "../models/rosterModel.mjs";
/** Even-strength places as the save stores them, under this board's names. */
function storedBoard(d: League, club: "NHL" | "AHL", pool: League["players"]): Lines | null {
  const team = club === "NHL" ? d.controlledTeam : d.overview.affiliate;
  const saved = team == null ? {} : savedLines(d, team);
  const board: Lines = {};
  for (const slot of slots.slice(0, 20)) {
    const [line, place] = slot.split(" ");
    const key = line === "Starter" ? "g1" : line === "Backup" ? "g2" : "l" + line[1] + place.toLowerCase();
    const player = pool.find((p) => p.playerId === saved[key]);
    if (player) board[slot] = keyOf(player);
  }
  return Object.keys(board).length ? board : null;
}
export function LineBoards({ d }: { d: League }) {
  const club = useClubView((state) => state.level);
  const [history, set] = useState<Boards[]>([sessionBoards.get(d) ?? blank()]);
  const [selection, setSelection] = useState({ club, slot: "" });
  const swap = selection.club === club ? selection.slot : "";
  const select = (slot: string) => setSelection({ club, slot });
  const current = history[history.length - 1],
    lines = current[club];
  const pool = useMemo(
    () =>
      depth(d)
        .filter((r) => r.group.startsWith(club))
        .map((r) => r.p)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [d, club],
  );
  const warnings = issues(pool, lines);
  function apply(next: Boards) {
    set([...history.slice(-39), next]);
    select("");
    sessionBoards.set(d, next);
  }
  function update(next: Lines) {
    apply({ ...current, [club]: next });
  }
  function assign(slot: string, id: string) {
    const next = { ...lines };
    if (id) next[slot] = id;
    else delete next[slot];
    update(next);
  }
  function exchange(slot: string) {
    if (!swap) {
      select(slot);
      return;
    }
    if (swap === slot) {
      select("");
      return;
    }
    const next = { ...lines, [slot]: lines[swap], [swap]: lines[slot] };
    if (!next[slot]) delete next[slot];
    if (!next[swap]) delete next[swap];
    update(next);
  }
  const suggested = !Object.keys(lines).length;
  const stored = useMemo(() => storedBoard(d, club, pool), [d, club, pool]);
  const preview = suggested ? stored ?? propose(pool, lines) : lines;
  function dragSlot(event: DragEvent, slot: string) {
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("application/x-blueline-lineup", JSON.stringify([club, slot]));
  }
  function allowDrop(event: DragEvent) {
    if (!event.dataTransfer.types.includes("application/x-blueline-lineup")) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
  }
  function dropSlot(event: DragEvent, target: string, board: Lines) {
    const value = event.dataTransfer.getData("application/x-blueline-lineup");
    if (!value) return;
    event.preventDefault();
    try {
      const [sourceClub, source] = JSON.parse(value);
      if (sourceClub !== club || source === target || !slots.includes(source) || !board[source]) return;
      const next = { ...board, [target]: board[source] };
      if (board[target]) next[source] = board[target];
      else delete next[source];
      update(next);
    } catch {
      // Ignore data from outside the lineup.
    }
  }
  return (
    <div className="lineup-preview">
    <RotatingPanel key={club} label={club + " lineup"} tabs={["Forwards", "Defence", "Goalies"]}>
      {(index) => <div className={"line-preview-group line-preview-" + index}>
        {slots.slice(...([[0,12], [12,18], [18,20]][index] as [number, number])).map((slot) => {
          const player = pool.find((candidate) => keyOf(candidate) === preview[slot]);
          return <div className="line-preview-player" key={slot} draggable={!!player}
            onDragStart={(event) => dragSlot(event, slot)} onDragOver={allowDrop}
            onDrop={(event) => dropSlot(event, slot, preview)}>
            {player && <Avatar p={player} />}
            <div><small>{slot}</small><strong>{player?.name ?? "Open slot"}</strong>
            {player && <span>{player.bio.overall ?? "—"} OVR</span>}</div>
          </div>;
        })}
      </div>}
    </RotatingPanel>
    <div className="lineup-preview-actions">
      <small>{suggested ? (stored ? "Lineup in your save" : "Suggested lineup") : "Local lineup draft"}</small>
      <WorkspaceDialog label="Edit lineup" title={`Edit ${club} lineup`}>
    <section className="clubTools lineup-board">
      <p>
        Uses saved club assignments. Separate from roster moves and native line
        edits. Best lines fills open even-strength slots by overall and exact
        position, skipping injured or assigned players. Special units are
        optional local proposals.
      </p>
      <BoardPreflight
        version={d.version}
        raw={currentDraft(d, current)}
        label="Check current boards against save"
      />
      <LineReview d={d} boards={current} apply={apply} />
      <DraftShelf d={d} current={current} apply={apply} />
      <div className="clubFields">
        <button
          onClick={() => update(propose(pool, lines))}
          disabled={!pool.length}
        >
          Best lines · Fill gaps
        </button>
        <button
          disabled={history.length < 2}
          onClick={() => {
            select("");
            set(history.slice(0, -1));
            sessionBoards.set(d, history[history.length - 2]);
          }}
        >
          Undo
        </button>
        <button
          onClick={() => {
            if (confirm("Clear all " + club + " slots?")) update({});
          }}
        >
          Reset {club}
        </button>
      </div>
      <p role="status">
        {club} · {pool.length} eligible · {Object.keys(warnings).length} slots
        need attention{" "}
        {swap &&
          " · Swap " + swap + " with another slot or select it again to cancel"}
      </p>
      {!pool.length && <p>No confirmed players for this club.</p>}
      {[
        [0, 12],
        [12, 20],
        [20, 28],
        [28, 38],
        [38, 46],
        [46, 50],
      ].map(([from, to], index) => (
        <details key={from} open={index === 0}>
          <summary>
            {
              [
                "Forwards",
                "Pairs and goalies",
                "Scratches",
                "Power play",
                "Penalty kill",
                "3-on-3 and extra attacker",
              ][index]
            }{" "}
            · {slots.slice(from, to).filter((s) => lines[s]).length}/{to - from}
          </summary>
          <div className={index === 0 ? "lineup-grid lineup-forwards" : "lineup-grid"}>
          {slots.slice(from, to).map((s) => {
            const player = pool.find((candidate) => keyOf(candidate) === lines[s]);
            return (
            <article key={s} className="clubFields lineup-tile" data-selected={swap === s}
              onDragOver={allowDrop} onDrop={(event) => dropSlot(event, s, lines)}>
              <small>{s}</small>
              {player && <Avatar p={player} />}
              <strong draggable={!!player} onDragStart={(event) => dragSlot(event, s)}>{player?.name ?? (lines[s] ? "Unavailable" : "Open slot")}</strong>
              <span>{player ? `${player.position} · ${player.bio.overall ?? "—"} OVR` : " "}</span>
              <label>
                <select
                  aria-label={club + " " + s}
                  value={lines[s] || ""}
                  onChange={(e) => assign(s, e.target.value)}
                >
                  <option value="">Unassigned</option>
                  {lines[s] && !pool.some((p) => keyOf(p) === lines[s]) && (
                    <option value={lines[s]}>Unavailable</option>
                  )}
                  {pool.map((p) => (
                    <option key={p.offset} value={keyOf(p)}>
                      {p.position} · {p.name} · {p.bio.overall ?? "—"} · #
                      {p.playerId || p.offset}
                      {p.injury ? " · Injured" : ""}
                    </option>
                  ))}
                </select>
              </label>
              <button
                aria-label={"Swap " + s}
                aria-pressed={swap === s}
                onClick={() => exchange(s)}
              >
                {swap === s ? "Cancel swap" : "Swap"}
              </button>
              <button
                aria-label={"Clear " + s}
                disabled={!lines[s]}
                onClick={() => assign(s, "")}
              >
                Clear
              </button>
              <span>{warnings[s]}</span>
            </article>
          );})}
          </div>
        </details>
      ))}
    </section>
      </WorkspaceDialog>
    </div>
    </div>
  );
}
