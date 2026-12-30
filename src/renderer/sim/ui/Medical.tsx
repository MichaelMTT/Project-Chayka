import { useState } from "react";
import { mainOf } from "../franchise/affiliate.mts";
import { healthy, shortDate } from "../franchise/core.mts";
import { medical, talk, windowText, type Medical, type Opinion } from "../franchise/medical.mts";
import { specialOf } from "../franchise/specialities.mts";
import { ratingOf } from "../franchise/staff.mts";
import type { League, Player, Staff } from "../franchise/types.mts";
import { basicCols, clubCol, nameCol } from "./bits";
import { Grid, Panel } from "./Layout";
import { Badge } from "./PlayerCard";
import { Empty } from "./parts";
import { openPlayer, setLevel } from "./store";
import { Table } from "./Table";

type Row = { p: Player; m: Medical };
const about = (o: Opinion) => `about ${o.days} day${o.days > 1 ? "s" : ""}`;

/** Said where it counts: a trainer who judges injuries better or worse than the rating */
const note = (l: League, s: Staff) => {
  const { strong, weak } = specialOf(l, s);
  return strong === "injury estimates"
    ? ", good at estimates"
    : weak === "injury estimates"
      ? ", weak at estimates"
      : "";
};
/** What the staff think of one injured player of the user's club */
function Report({ l, p, m }: Row & { l: League }) {
  const trainer = l.staff.find((s) => s.clubId === l.user && s.role === "Trainer");
  const { wish, advice } = talk(p, m);
  const facts: [string, string][] = [
    [m.conditions.length > 1 ? "Injuries" : "Injury", m.conditions.join(", ")],
    [
      trainer
        ? `Trainer, rated ${trainer.rating}${note(l, trainer)}`
        : `No trainer, stand-in ${ratingOf(l, l.user, "Trainer")}`,
      `${windowText(m.main.window)}, ${about(m.main)}`,
    ],
    ["Team doctor", `${windowText(m.doctor!.window)}, ${about(m.doctor!)}`],
    ...(m.split ? [["Do they agree?", "No, they are days apart"] as [string, string]] : []),
    ["Could play through it", m.cleared ? "Yes, at the last check" : "No"],
    ["Player", wish],
    ["Answer", advice],
    ["Medical checks", `Last ${shortDate(m.checked)}, next ${shortDate(m.next)}`],
  ];
  return (
    <Panel title={p.name} more={<button onClick={() => openPlayer(p.id)}>Full profile</button>}>
      <dl className="fx-facts">
        {facts.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
    </Panel>
  );
}
/** The user's injured players with a report, and everyone else who is hurt */
export function Injuries({ l: shown }: { l: League }) {
  const [picked, setPicked] = useState("");
  // The staff treat everyone in the organization, so reports come from the career itself.
  const l = mainOf(shown),
    farm = !!shown.level;
  const hurt = Object.values(l.players).filter((p) => p.clubId && !healthy(l, p));
  const there = hurt.filter((p) => p.clubId === l.user && (p.status === "minors") !== farm).length;
  const all = hurt
    .filter((p) => (p.status === "minors") === farm)
    .map((p): Row => ({ p, m: medical(l, p)! }));
  const own = all
    .filter((r) => r.p.clubId === l.user)
    .sort((a, b) => a.m.main.days - b.m.main.days);
  const row = own.find((r) => r.p.id === picked) ?? own[0];
  const team = farm ? "affiliate" : "club";
  const elsewhere = there > 0 && (
    <p className="fx-muted">
      {there} more {there > 1 ? "players are" : "player is"} hurt {farm ? "on" : "with"}{" "}
      {farm ? "your NHL club" : "your affiliate"}.{" "}
      <button onClick={() => setLevel(farm ? "NHL" : "AHL")}>Show them</button>
    </p>
  );
  const others = (
    <Table
      label="Injuries around the league"
      rows={all.filter((r) => r.p.clubId !== l.user)}
      id={(r) => r.p.id}
      sort={{ key: "club", dir: 1 }}
      empty="Every other club is healthy."
      cols={[
        nameCol(l),
        clubCol(shown),
        ...basicCols<Row>(l),
        { key: "what", label: "Injury", text: true, value: (r) => r.p.injury!.description },
        {
          key: "back",
          label: "Expected back",
          title: "What is known outside the club. Less certain than a report on your own players.",
          value: (r) => r.m.main.days,
          show: (r) => windowText(r.m.main.window),
        },
      ]}
    />
  );
  if (!row)
    return (
      <Grid>
        <Panel title={`Nobody on your ${team} is hurt. Around the league`}>
          {elsewhere}
          {others}
        </Panel>
      </Grid>
    );
  return (
    <Grid rows="minmax(0,1.25fr) minmax(0,1fr)">
      <Grid cols="minmax(0,1fr) minmax(0,1.2fr)">
        <Panel title="Your injured players">
          <ul className="fx-minis">
            {own.map(({ p, m }) => (
              <li key={p.id}>
                <button aria-current={p === row.p || undefined} onClick={() => setPicked(p.id)}>
                  <Badge l={l} p={p} />
                  <span>
                    <strong>{p.name}</strong>
                    <small>
                      {p.position}, {m.conditions[0].toLowerCase()}, {m.term.toLowerCase()}
                    </small>
                  </span>
                  <b>{windowText(m.main.window)}</b>
                </button>
              </li>
            ))}
          </ul>
          {elsewhere}
          <p className="fx-muted">
            Return dates are estimates and can be wrong. A better trainer gives a narrower one.
            Injured players sit out until they are healed.
          </p>
        </Panel>
        <Report l={l} {...row} />
      </Grid>
      <Panel title="Around the league">{others}</Panel>
    </Grid>
  );
}
