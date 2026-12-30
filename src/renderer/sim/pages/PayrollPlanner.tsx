import { useMemo, useState } from "react";
import { clubName, money, roster, seasonLabel } from "../franchise/core.mts";
import { paths, payrollPlan, type Path, type Scenario } from "../franchise/payrollPlanner.mts";
import type { League, Player } from "../franchise/types.mts";
import { Grid, Panel } from "../ui/Layout";
import { MoneyInput } from "../ui/MoneyInput";

export function PayrollPlanner({ l }: { l: League }) {
  const [path, setPath] = useState<Path>("Base");
  const [kind, setKind] = useState<Scenario["kind"]>("Recall");
  const [id, setId] = useState("");
  const [other, setOther] = useState("");
  const [incoming, setIncoming] = useState("");
  const [salary, setSalary] = useState(l.config.minimum);
  const [term, setTerm] = useState(1);
  const [move, setMove] = useState<Scenario>();
  const [year, setYear] = useState(0);
  const baseline = useMemo(() => payrollPlan(l, path), [l, path]);
  const result = useMemo(() => {
    if (!move) return { plan: baseline, message: "" };
    try {
      return {
        plan: payrollPlan(l, path, move),
        message: "Hypothetical move applied to this projection.",
      };
    } catch (e) {
      return {
        plan: baseline,
        message: e instanceof Error ? e.message : "The move could not be applied.",
      };
    }
  }, [l, path, move, baseline]);
  const season = result.plan.seasons[year];
  const candidates =
    kind === "Recall"
      ? roster(l, l.user, "minors")
      : [...roster(l, l.user), ...roster(l, l.user, "minors")].filter((p) => p.contract);
  const options = (players: Player[]) =>
    players.map((p) => (
      <option key={p.id} value={p.id}>
        {p.name} · {p.position}
      </option>
    ));
  return (
    <Grid cols="minmax(0,2fr) minmax(0,1fr)">
      <Panel title="Five-season outlook">
        <label>
          Cap scenario{" "}
          <select value={path} onChange={(e) => setPath(e.target.value as Path)}>
            {paths.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
        </label>
        <p className="fx-muted">
          Low uses a flat cap. Base uses configured growth and High doubles it. Signed deals and
          current assignments carry forward, with unsigned places left open. Future injury relief
          and pending claims are excluded.
        </p>
        <ul className="fx-list">
          {result.plan.seasons.map((s, i) => (
            <li key={s.year}>
              <button aria-pressed={year === i} onClick={() => setYear(i)}>
                {seasonLabel(s.year)}
              </button>
              <span>
                {money(s.used)} used · {money(s.space)} space
                {move && s.space !== baseline.seasons[i].space
                  ? ` · ${money(s.space - baseline.seasons[i].space)} change`
                  : ""}
              </span>
            </li>
          ))}
        </ul>
        <h3>{seasonLabel(season.year)} lineup and commitments</h3>
        <p>
          {money(season.cap)} cap · {season.contracts} contracts · {money(season.dead)} buyouts ·{" "}
          {money(season.retained)} retained
        </p>
        <p>
          Vacancies by position group: {season.vacancies.forwards} forwards,{" "}
          {season.vacancies.defence} defensemen, {season.vacancies.goalies} goalies.
        </p>
        {season.forwards.length ? (
          <ol>
            {season.forwards.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ol>
        ) : (
          <p>The projected roster cannot dress a full lineup.</p>
        )}
        {season.defence.map((pair, i) => (
          <p key={i}>{pair}</p>
        ))}
        <p>Goalies: {season.goalies.join(" / ") || "Vacant"}</p>
        <p>
          Draft picks:{" "}
          {season.picks.map((p) => `Round ${p.round}${p.locked ? " (reserved)" : ""}`).join(", ") ||
            "None in the current inventory."}
        </p>
        <details>
          <summary>Affiliate roster and waiver status</summary>
          <ul>
            {season.affiliate.map((p) => (
              <li key={p.id}>
                {p.name} · {p.position} ·{" "}
                {p.waivers ? "Waivers required to assign" : "Waiver exempt"} · Staff peak{" "}
                {p.range.join("–")}
              </li>
            ))}
          </ul>
        </details>
        <details>
          <summary>Prospects, rights and qualifying offers</summary>
          <ul>
            {result.plan.rights.map((p) => (
              <li key={p.id}>
                {p.name} · {p.position} · {p.until} · Staff peak estimate {p.range.join("–")}
                {p.confidence ? ` (${p.confidence})` : ""}
              </li>
            ))}
          </ul>
          {!result.plan.rights.length && <p>No rights or qualifying decisions in this snapshot.</p>}
        </details>
      </Panel>
      <Panel title="Preview a move">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setMove(
              kind === "Trade"
                ? {
                    kind,
                    deal: {
                      id: "payroll-preview",
                      date: l.date,
                      clubs: [l.user, other],
                      players: [[id], [incoming]],
                      picks: [[], []],
                    },
                  }
                : kind === "Extension"
                  ? { kind, id, salary, years: term }
                  : { kind, id },
            );
          }}
        >
          <p>
            <label>
              Move{" "}
              <select
                value={kind}
                onChange={(e) => {
                  setKind(e.target.value as typeof kind);
                  setId("");
                }}
              >
                {["Recall", "Trade", "Extension", "Buyout"].map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            </label>
          </p>
          <p>
            <label>
              Player{" "}
              <select required value={id} onChange={(e) => setId(e.target.value)}>
                <option value="">Choose player</option>
                {options(candidates)}
              </select>
            </label>
          </p>
          {kind === "Trade" && (
            <>
              <p>
                <label>
                  Trade partner{" "}
                  <select
                    required
                    value={other}
                    onChange={(e) => {
                      setOther(e.target.value);
                      setIncoming("");
                    }}
                  >
                    <option value="">Choose club</option>
                    {l.clubs
                      .filter((c) => c.id !== l.user)
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {clubName(c)}
                        </option>
                      ))}
                  </select>
                </label>
              </p>
              <p>
                <label>
                  Incoming player{" "}
                  <select required value={incoming} onChange={(e) => setIncoming(e.target.value)}>
                    <option value="">Choose player</option>
                    {options(
                      [...roster(l, other), ...roster(l, other, "minors")].filter(
                        (p) => p.contract,
                      ),
                    )}
                  </select>
                </label>
              </p>
            </>
          )}
          {kind === "Extension" && (
            <>
              <p>Assumes the player accepts these terms.</p>
              <MoneyInput
                label="Extension salary"
                min={l.config.minimum}
                max={l.config.cap * 0.2}
                value={salary}
                onChange={setSalary}
              />
              <p>
                <label>
                  Years{" "}
                  <input
                    type="number"
                    min={1}
                    max={8}
                    required
                    value={term}
                    onChange={(e) => setTerm(e.target.valueAsNumber)}
                  />
                </label>
              </p>
            </>
          )}
          <button type="submit">Preview</button>{" "}
          <button type="button" onClick={() => setMove(undefined)}>
            Clear
          </button>
        </form>
        <p role="status">{result.message}</p>
      </Panel>
    </Grid>
  );
}
