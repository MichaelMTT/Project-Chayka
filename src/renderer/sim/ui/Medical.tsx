import { useState } from "react";
import { mainOf } from "../franchise/affiliate.mts";
import { available, healthy, shortDate } from "../franchise/core.mts";
import { medical, talk, windowText, type Medical, type Opinion } from "../franchise/medical.mts";
import { recoveryStatus, setRecoveryWatch } from "../franchise/recoveryWatch.mts";
import { restPreview } from "../franchise/restPreview.mts";
import { specialOf } from "../franchise/specialities.mts";
import { ratingOf } from "../franchise/staff.mts";
import type { League, Player, Staff } from "../franchise/types.mts";
import { basicCols, clubCol, nameCol } from "./bits";
import { Grid, Panel } from "./Layout";
import { Badge } from "./PlayerCard";
import { Empty } from "./parts";
import { act, openPlayer, setLevel } from "./store";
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
const units = {
  forwards: "Forward line",
  defence: "Defensive pair",
  powerPlay: "Power play unit",
  penaltyKill: "Penalty kill unit",
  extra: "Extra attacker unit",
};

function BenchCoverage({ shown, playerId }: { shown: League; playerId: string }) {
  const preview = restPreview(shown, playerId);
  if (!preview) return null;
  if (preview.problems.length) return <p className="fx-muted">{preview.problems[0]}</p>;
  return (
    <section aria-label="Current lineup cover">
      <h4>Current lineup cover</h4>
      {preview.goalies.length > 0 ? (
        <p>
          Available goalie pair: {preview.goalies.map((id) => shown.players[id].name).join(" and ")}
        </p>
      ) : preview.cover.length > 0 ? (
        <ul>
          {preview.cover.map(({ unit, row, slot, playerId: id }) => (
            <li key={unit + row + ":" + slot}>
              {units[unit]}
              {unit !== "extra" && " " + (row + 1)},{" "}
              {unit === "forwards"
                ? ["LW", "C", "RW"][slot]
                : unit === "defence"
                  ? ["LD", "RD"][slot]
                  : "spot " + (slot + 1)}{" "}
              — {shown.players[id].name}
            </li>
          ))}
        </ul>
      ) : (
        <p>The current lineup has no recorded spot for this player.</p>
      )}
    </section>
  );
}

function Recovered({ l, farm }: { l: League; farm: boolean }) {
  const bench = farm ? "minors" : "club";
  const players = Object.values(l.players).filter(
    (p) => p.status === bench && recoveryStatus(l, p) === "recovered",
  );
  if (!players.length) return null;
  return (
    <section aria-label="Recovery updates">
      <h4>Recovery updates</h4>
      <ul className="fx-minis">
        {players.map((p) => (
          <li key={p.id}>
            <button onClick={() => openPlayer(p.id)}>
              <span>
                <strong>{p.name}</strong>
                <small>
                  {available(l, p)
                    ? "Recovered and available"
                    : "Recovered, other roster restrictions apply"}
                </small>
              </span>
            </button>
            <button
              aria-label={"Dismiss recovery update for " + p.name}
              onClick={() => act((live) => setRecoveryWatch(live, p.id, bench, false))}
            >
              Dismiss
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** What the staff think of one injured player of the user's club */
function Report({ l, shown, p, m }: Row & { l: League; shown: League }) {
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
    ["Game eligibility", "Out until recovered"],
    ["Player", wish],
    ["Trainer advice", m.cleared ? "Wait for full recovery." : advice],
    ["Medical checks", `Last ${shortDate(m.checked)}, next ${shortDate(m.next)}`],
  ];
  const bench = shown.level ? "minors" : "club";
  const status = recoveryStatus(l, p);
  const onFollow = (follow: boolean) => act((live) => setRecoveryWatch(live, p.id, bench, follow));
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
      {p.status === bench && (
        <>
          <p className="fx-muted">
            {status === "updated"
              ? "The medical report has been updated since you last reviewed it."
              : status === "following"
                ? "Following recovery for this player."
                : "Follow recovery to keep track of new medical reports and the player's return here."}
          </p>
          <div className="fx-actions fx-stick">
            {status !== "following" && (
              <button onClick={() => onFollow(true)}>
                {status === "updated" ? "Mark report reviewed" : "Follow recovery"}
              </button>
            )}
            {status && <button onClick={() => onFollow(false)}>Stop following</button>}
          </div>
          <BenchCoverage shown={shown} playerId={p.id} />
        </>
      )}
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
      <button className="fx-after" onClick={() => setLevel(farm ? "NHL" : "AHL")}>
        Show them
      </button>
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
          <Recovered l={l} farm={farm} />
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
                      {recoveryStatus(l, p) === "updated" ? " · New report" : ""}
                    </small>
                  </span>
                  <b>{windowText(m.main.window)}</b>
                </button>
              </li>
            ))}
          </ul>
          {elsewhere}
          <Recovered l={l} farm={farm} />
          <p className="fx-muted">
            Return dates are estimates and can be wrong. A better trainer gives a narrower one.
            Injured players sit out until they are healed.
          </p>
        </Panel>
        <Report l={l} shown={shown} {...row} />
      </Grid>
      <Panel title="Around the league">{others}</Panel>
    </Grid>
  );
}
