import { useState } from "react";
import { clauseNames, clauseText, editClause } from "../franchise/clauses.mts";
import { clubName } from "../franchise/core.mts";
import type { ClauseKind, League, Player } from "../franchise/types.mts";
import { Pick } from "./parts";
import { act } from "./store";

/** Commissioner tool. It changes the contract itself. A manager asks for a waiver in a trade instead. */
export function ClauseEditor({ l, p }: { l: League; p: Player }) {
  const now = p.contract!.clause;
  const [kind, setKind] = useState<ClauseKind | "none">(now?.kind ?? "none");
  const [clubs, setClubs] = useState<string[] | null>(now?.clubs ?? null);
  const unknown = now?.kind === "M-NTC" && !now.clubs;
  return (
    <section>
      <h2>Edit the clause</h2>
      <p className="fx-muted">
        Commissioner tool. This changes the contract for good. Now: {clauseText(l, p)}
      </p>
      <form
        className="fx-form"
        onSubmit={(e) => {
          e.preventDefault();
          const { size: _, clubs: __, ...rest } = now ?? { kind: "NTC" as ClauseKind };
          const next =
            kind === "none"
              ? null
              : kind === "M-NTC"
                ? {
                    ...rest,
                    kind,
                    ...(clubs ? { clubs } : now?.size ? { size: now.size } : { clubs: [] }),
                  }
                : { ...rest, kind };
          act((n) => editClause(n, p.id, next), `${p.name}'s clause is changed.`);
        }}
      >
        <Pick
          label="Clause"
          value={kind}
          list={["none", "M-NTC", "NTC", "NMC"] as const}
          names={{ none: "No clause", ...clauseNames }}
          onChange={setKind}
        />
        {kind === "M-NTC" && (
          <fieldset className="fx-clubs">
            <legend>
              Clubs the player can block
              {unknown && !clubs && ". The list is not recorded. Tick clubs to record it"}
            </legend>
            {l.clubs
              .filter((c) => c.id !== p.clubId)
              .map((c) => (
                <label key={c.id} className="fx-check">
                  <input
                    type="checkbox"
                    checked={!!clubs?.includes(c.id)}
                    onChange={(e) =>
                      setClubs(
                        e.target.checked
                          ? [...(clubs ?? []), c.id]
                          : (clubs ?? []).filter((x) => x !== c.id),
                      )
                    }
                  />
                  {clubName(c)}
                </label>
              ))}
          </fieldset>
        )}
        <button className="primary">Save clause</button>
      </form>
    </section>
  );
}
