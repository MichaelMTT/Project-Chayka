import { useMemo, useState } from "react";
import { agentFor, agentsOf, viewOf, type Agent, type View } from "../franchise/agents.mts";
import { byVisibleOverall } from "../franchise/viewerKnowledge.mts";
import { shortDate } from "../franchise/core.mts";
import type { League, Player } from "../franchise/types.mts";
import { styles } from "../franchise/wants.mts";
import { Person } from "../ui/bits";
import { Grid, Panel } from "../ui/Layout";
import { Points } from "../ui/parts";
import { Table, type Col } from "../ui/Table";

type Row = { agent: Agent; view: View; mine: Player[]; clients: number };

/** Who represents the players, and what they think of the user's club */
export function Agents({ l }: { l: League }) {
  const rows = useMemo(() => {
    const all = new Map(
      agentsOf(l).map((agent): [string, Row] => [
        agent.id,
        { agent, view: viewOf(l, agent), mine: [], clients: 0 },
      ]),
    );
    for (const p of Object.values(l.players)) {
      if (p.status === "retired" || p.status === "pool") continue;
      const row = all.get(agentFor(l, p).id)!;
      row.clients++;
      if (p.clubId === l.user) row.mine.push(p);
    }
    for (const r of all.values()) r.mine.sort((a, b) => byVisibleOverall(l, a, b));
    return [...all.values()];
  }, [l]);
  const [id, setId] = useState("");
  // Until one is chosen: the agent with the strongest opinion, or else with most of your players
  const chosen =
    rows.find((r) => r.agent.id === id) ??
    [...rows].sort(
      (a, b) =>
        Math.abs(b.view.score) - Math.abs(a.view.score) ||
        b.mine.length - a.mine.length ||
        a.agent.name.localeCompare(b.agent.name),
    )[0];
  const cols: Col<Row>[] = [
    {
      key: "name",
      label: "Agent",
      text: true,
      value: (r) => r.agent.name,
      show: (r) => (
        <button className="fx-name" aria-pressed={r === chosen} onClick={() => setId(r.agent.id)}>
          {r.agent.name}
        </button>
      ),
    },
    { key: "style", label: "Style", text: true, value: (r) => r.agent.style },
    { key: "mine", label: "Your players", value: (r) => r.mine.length },
    { key: "clients", label: "All clients", value: (r) => r.clients },
    {
      key: "view",
      label: "View of you",
      value: (r) => r.view.score,
      show: (r) => r.view.word,
    },
  ];
  const { agent, view, mine } = chosen;
  return (
    <Grid cols="minmax(0,3fr) minmax(16rem,1fr)" className="fx-room">
      <Table
        label="Agents"
        rows={rows}
        id={(r) => r.agent.id}
        sort={{ key: "mine", dir: -1 }}
        selected={(r) => r === chosen}
        cols={cols}
      />
      <Panel title={agent.name}>
        <div className="fx-mocknotes" tabIndex={0} role="group" aria-label={agent.name}>
          <p>
            {agent.style}. <span className="fx-muted">{styles[agent.style].about}</span>
          </p>
          <p>
            View of you: <strong>{view.word}</strong>
          </p>
          {view.why.length ? (
            <Points
              rows={view.why.map((w) => [
                `${w.label}, ${shortDate(w.date)} ${w.date.slice(0, 4)}`,
                w.by,
                (w.by > 0 ? "+" : "") + w.by,
              ])}
            />
          ) : (
            <p className="fx-muted">Nothing has happened between you yet.</p>
          )}
          {mine.length > 0 && (
            <>
              <h3>Your players</h3>
              <ul className="fx-close">
                {mine.map((p) => (
                  <li key={p.id}>
                    <Person l={l} id={p.id} />
                  </li>
                ))}
              </ul>
            </>
          )}
          <p className="fx-muted">
            Agents remember kept and broken promises, insulting offers, failed negotiations and
            contracts agreed within three offers. It fades over two years. A good view lowers what
            their players ask you for by 2%, a very good one by 3%. A poor view raises it as much.
          </p>
        </div>
      </Panel>
    </Grid>
  );
}
