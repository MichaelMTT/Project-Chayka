import { useState } from "react";
import type { Player, League } from "./main";
type Value = string | number;
type Field = {
  label: string;
  group: string;
  value: Value;
  min: number;
  max: number;
  step: number;
  choices: Record<string, string> | null;
};
type Review = {
  ticket: string;
  changes: { label: string; before: Value; after: Value }[];
  base: number;
  growth: number;
  mirrors: number;
  payroll: number;
};
type Export = { slot: string; folder: string; checksums: number };
type Values = Record<string, Value>;

export default function PlayerEditor({
  d,
  p,
  initial,
}: {
  d: League;
  p: Player;
  initial?: Values;
}) {
  const [fields, setFields] = useState<Record<string, Field>>();
  const [values, set] = useState<Values>({});
  const [review, show] = useState<Review>();
  const [busy, wait] = useState(false);
  const [group, tab] = useState("Biography");
  const [error, fail] = useState("");
  const [done, finish] = useState<Export>();
  async function request(action: "fields" | "preview" | "export") {
    wait(true);
    fail("");
    try {
      const result = await window.ice.edit(action, {
        version: d.version,
        offset: p.offset,
        playerId: p.playerId,
        values,
        ticket: review?.ticket,
      });
      if (action === "fields") {
        const spec = result as Record<string, Field>;
        setFields(spec);
        if (initial)
          set(
            Object.fromEntries(
              Object.entries(initial).filter(
                ([key, value]) => spec[key] && spec[key].value !== value,
              ),
            ),
          );
      }
      if (action === "preview") show(result as Review);
      if (action === "export") {
        finish(result as Export);
        show(undefined);
        set({});
      }
    } catch (e) {
      fail(String(e));
      show(undefined);
    } finally {
      wait(false);
    }
  }
  function update(key: string, v: Value) {
    if (!fields) return;
    const next = { ...values };
    if (fields[key].value === v) delete next[key];
    else next[key] = v;
    set(next);
    show(undefined);
    finish(undefined);
  }
  const count = Object.keys(values).length;
  return (
    <section className="editbox">
      <div className="flex gap-4 items-center justify-between">
        <strong>Player editor</strong>
        {!fields ? (
          <button
            className="primary"
            disabled={busy}
            onClick={() => request("fields")}
          >
            Edit a copy
          </button>
        ) : (
          <button
            disabled={busy}
            onClick={() => {
              show(undefined);
              set({});
              setFields(undefined);
              fail("");
            }}
          >
            Discard & close editor
          </button>
        )}
      </div>
      {fields && (
        <>
          <p>
            Changes apply to a new {d.slot} export only. The loaded franchise
            stays unchanged. Closing this profile discards unexported edits.
          </p>
          <div className="tools">
            {[...new Set(Object.values(fields).map((f) => f.group))].map(
              (g) => (
                <button
                  key={g}
                  disabled={busy}
                  className={group === g ? "primary" : ""}
                  onClick={() => tab(g)}
                >
                  {g}
                </button>
              ),
            )}
          </div>
          {group === "Equipment" && (
            <p>
              Experimental skater equipment. Only tested options are available.
              Gloves, sticks, skates and other unmapped gear remain locked.
            </p>
          )}
          {group === "Contract" && (
            <p>
              Use $5,000 increments. Payroll validation applies. Terms and
              contract types are experimental. The game may recalculate totals
              after loading.
            </p>
          )}
          {group === "Attributes" && (
            <p>
              Ratings use the selected position’s field map. Stored overall is
              separate. Overall and category stars can stay unchanged after edits. Trade value and development effects are unverified.
            </p>
          )}
          {group === "Role" && (
            <p>
              Position changes are limited to compatible player types. Changing
              between skater and goalie is blocked.
            </p>
          )}
          {group === "Portrait" && (
            <p>
              These are game portrait IDs, separate from local profile photos.
            </p>
          )}
          <div className="editgrid">
            {Object.entries(fields)
              .filter(([, f]) => f.group === group)
              .map(([k, f]) => {
                const v = values[k] ?? f.value;
                return (
                  <label key={k} className={k in values ? "modified" : ""}>
                    {f.label}
                    {f.choices ? (
                      <select
                        disabled={busy}
                        value={v}
                        onChange={(e) => update(k, +e.target.value)}
                      >
                        {Object.entries(f.choices).map(([id, label]) => (
                          <option key={id} value={id}>
                            {label}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        disabled={busy}
                        type={typeof f.value === "string" ? "text" : "number"}
                        min={f.min}
                        max={f.max}
                        step={f.step}
                        value={v}
                        onChange={(e) =>
                          update(
                            k,
                            typeof f.value === "string" || e.target.value === ""
                              ? e.target.value
                              : +e.target.value,
                          )
                        }
                      />
                    )}
                    {k in values && (
                      <button
                        disabled={busy}
                        onClick={() => update(k, f.value)}
                      >
                        Undo
                      </button>
                    )}
                  </label>
                );
              })}
          </div>
          <div className="tools">
            <button
              disabled={!count || busy}
              onClick={() => {
                set({});
                show(undefined);
              }}
            >
              Reset all
            </button>
            <button
              className="primary"
              disabled={!count || busy}
              onClick={() => request("preview")}
            >
              Review changes ({count})
            </button>
          </div>
          {review && (
            <>
              <h2>Review · {p.name}</h2>
              {review.changes.map((c) => (
                <div key={c.label} className="event">
                  {c.label}　{c.before} → <b>{c.after}</b>
                </div>
              ))}
              <p>
                Linked updates · {review.base} base or limit values ·{" "}
                {review.growth} growth values · {review.mirrors} overall mirrors
                · {review.payroll} payroll records
              </p>
              <button
                className="primary"
                disabled={busy}
                onClick={() => request("export")}
              >
                Export verified copy
              </button>
            </>
          )}
        </>
      )}
      {busy && (
        <p role="status">
          {review
            ? "Rebuilding and verifying DATA and INDEX. Keep the app open."
            : "Checking save and field mappings…"}
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      {done && (
        <p role="status">
          Verified {done.checksums} table checksums. Export and paired backup
          saved in {done.folder}. The active slot is unchanged. For an active
          manual slot, use Results → Apply latest export.
        </p>
      )}
    </section>
  );
}
