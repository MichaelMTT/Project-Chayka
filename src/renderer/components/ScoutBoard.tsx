import { reassociate } from "../models/scoutModel.mjs";
import { MockDraft } from "./MockDraft";
import { BoardActions } from "./BoardActions";
import { useMemo, useState } from "react";
import type { Props } from "../types";
import type { Player } from "../types";
import {
  boards,
  storageKey,
  overdue,
  parseBoard,
  indexClass,
  prospectKey,
  states,
  type Board,
  type Entry,
} from "../models/scoutModel.mjs";
export type Tools = Props & {
  reveal: boolean;
  b: Board;
  index: Map<string, Player | null>;
  save: (next: Board) => void;
};
export function ScoutBoard({
  d,
  open,
  year,
  players,
  reveal,
  visible,
}: Props & {
  reveal: boolean;
  year: number;
  players: Player[];
  visible: Player[];
}) {
  const index = useMemo(() => indexClass(players), [players]);
  const [career, setCareer] = useState(""),
    [name, setName] = useState(""),
    [message, tell] = useState(""),
    [history, set] = useState<Board[]>([]);
  const b = history.at(-1);
  const saved = useMemo(
    () => boards().filter((x) => x.year === year),
    [year, history.length],
  );
  function commit(next: Board, undo = false) {
    try {
      const key = storageKey(next),
        prior = localStorage.getItem(key);
      if (prior !== (b ? JSON.stringify(b) : null))
        throw Error("Already saved or changed elsewhere. Reopen the list.");
      const data = JSON.stringify({ ...next, revision: d.version });
      const checked = parseBoard(data);
      localStorage.setItem(key, data);
      set(
        undo
          ? [...history.slice(0, -2), checked]
          : [...history.slice(-29), checked],
      );
      tell("");
    } catch (e) {
      tell(String(e));
    }
  }
  function patch(e: Entry, changes: Partial<Entry>) {
    if (b)
      commit({
        ...b,
        entries: b.entries.map((item) =>
          item === e ? { ...item, ...changes } : item,
        ),
      });
  }
  const late =
    b?.entries.filter((e) => overdue(e, d.overview.simulationDate)) ?? [];
  return (
    <details>
      <summary>
        Personal assignments and draft board ·{" "}
        {b ? b.career + " / " + b.name : "Choose a career"}
      </summary>
      <p>
        Select your career and class explicitly on each load. Lists save locally
        as you edit. Use a new career name for a replacement save.
      </p>
      {message && <p role="alert">{message}</p>}
      {!b ? (
        <div className="clubFields">
          <label>
            Career name
            <input
              maxLength={60}
              list="scout-careers"
              value={career}
              onChange={(e) => setCareer(e.target.value)}
            />
          </label>
          <datalist id="scout-careers">
            {Array.from(new Set(saved.map((x) => x.career))).map((c) => (
              <option key={c}>{c}</option>
            ))}
          </datalist>
          <label>
            List name
            <input
              maxLength={60}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <button
            disabled={!career.trim() || !name.trim()}
            onClick={() =>
              commit({
                schema: 1,
                career: career.trim(),
                name: name.trim(),
                year,
                revision: d.version,
                entries: [],
                order: [],
                picks: [],
              })
            }
          >
            Create list
          </button>
          {saved
            .filter((x) => x.career === career.trim())
            .map((x) => (
              <button
                key={x.name}
                onClick={() => {
                  set([x]);
                  tell("");
                }}
              >
                Open {x.name}
              </button>
            ))}
        </div>
      ) : (
        <>
          <button
            onClick={() => {
              set([]);
              tell("");
            }}
          >
            Switch list
          </button>
          {b.revision !== d.version && (
            <p role="alert">
              Snapshot changed. Review identities before editing. Missing or
              ambiguous records remain on this list.
            </p>
          )}
          <div className="clubFields">
            <label>
              Assign from filtered class
              <select
                value=""
                onChange={(e) => {
                  const id = e.target.value;
                  if (id)
                    commit({
                      ...b,
                      entries: [
                        ...b.entries,
                        {
                          id,
                          status: "Assigned",
                          priority: 2,
                          due: "",
                          notes: "",
                          pin: false,
                        },
                      ],
                    });
                }}
              >
                <option value="">Choose prospect</option>
                {visible
                  .filter(
                    (p) =>
                      index.get(prospectKey(p)) &&
                      !b.entries.some((e) => e.id === prospectKey(p)),
                  )
                  .map((p) => (
                    <option key={p.offset} value={prospectKey(p)}>
                      {p.name} · {p.position} · {p.bio.birth} · #{p.playerId}
                    </option>
                  ))}
              </select>
            </label>
            <button
              disabled={history.length < 2}
              onClick={() => commit(history[history.length - 2], true)}
            >
              Undo board edit
            </button>
          </div>
          <MockDraft
            b={b}
            d={d}
            open={open}
            reveal={reveal}
            index={index}
            save={commit}
          />
          <BoardActions
            b={b}
            index={index}
            save={commit}
            d={d}
            open={open}
            reveal={reveal}
          />
          <p>Overdue reviews · {late.length}</p>
          {late.map((e) => (
            <button
              key={e.id}
              onClick={() =>
                document
                  .getElementById("review-" + b.entries.indexOf(e))
                  ?.focus()
              }
            >
              {JSON.parse(e.id)[2]} · {e.due}
            </button>
          ))}
          {b.entries.map((e, i) => {
            const p = index.get(e.id);
            return (
              <fieldset key={e.id}>
                <legend>
                  {i + 1}. {JSON.parse(e.id)[2]} {e.pin ? "★" : ""}
                </legend>
                <div className="clubFields">
                  <button
                    aria-pressed={e.pin}
                    onClick={() => patch(e, { pin: !e.pin })}
                  >
                    {e.pin ? "Unpin" : "Pin favorite"}
                  </button>
                  {[-1, 1].map((delta) => (
                    <button
                      key={delta}
                      disabled={!b.entries[i + delta]}
                      onClick={() => {
                        const entries = [...b.entries];
                        entries.splice(i, 1);
                        entries.splice(i + delta, 0, e);
                        commit({ ...b, entries });
                      }}
                    >
                      {delta < 0 ? "Move up" : "Move down"}
                    </button>
                  ))}
                  <button
                    onClick={() => {
                      if (confirm("Remove this assessment and notes?"))
                        commit({
                          ...b,
                          entries: b.entries.filter((x) => x !== e),
                        });
                    }}
                  >
                    Remove assessment
                  </button>
                </div>
                {p ? (
                  <button onClick={() => open(p)}>
                    Profile · {p.position}
                    {reveal && <> · {p.bio.overall ?? "—"} OVR</>}
                  </button>
                ) : (
                  <>
                    <p role="alert">
                      Missing or ambiguous · {e.id} · Notes retained
                    </p>
                    <label>
                      Reconcile with filtered prospect
                      <select
                        value=""
                        onChange={(ev) => {
                          const id = ev.target.value;
                          if (
                            !id ||
                            !confirm(
                              "Move these notes and any matching practice pick to " +
                                JSON.parse(id)[2] +
                                "?",
                            )
                          )
                            return;
                          try {
                            commit(reassociate(b, e.id, id, index));
                          } catch (error) {
                            tell(String(error));
                          }
                        }}
                      >
                        <option value="">Keep unresolved</option>
                        {visible
                          .filter(
                            (p) =>
                              index.get(prospectKey(p)) &&
                              !b.entries.some(
                                (item) => item.id === prospectKey(p),
                              ),
                          )
                          .map((p) => (
                            <option key={p.offset} value={prospectKey(p)}>
                              {p.name} · {p.bio.birth} · #{p.playerId}
                            </option>
                          ))}
                      </select>
                    </label>
                  </>
                )}
                <div className="clubFields">
                  <label>
                    Review state
                    <select
                      id={"review-" + i}
                      value={e.status}
                      onChange={(ev) => patch(e, { status: ev.target.value })}
                    >
                      {states.map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Priority (1 highest)
                    <select
                      value={e.priority}
                      onChange={(ev) =>
                        patch(e, { priority: +ev.target.value })
                      }
                    >
                      {[1, 2, 3].map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Due date
                    <input
                      type="date"
                      value={e.due}
                      onChange={(ev) => patch(e, { due: ev.target.value })}
                    />
                  </label>
                  <label>
                    Personal notes
                    <textarea
                      maxLength={2000}
                      value={e.notes}
                      onChange={(ev) => patch(e, { notes: ev.target.value })}
                    />
                  </label>
                </div>
              </fieldset>
            );
          })}
        </>
      )}
    </details>
  );
}
