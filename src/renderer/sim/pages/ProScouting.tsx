import { useLayoutEffect, useRef, useMemo, useState } from "react";
import { ageOf, clubOf, money, shortDate } from "../franchise/core.mts";
import { clock } from "../franchise/records.mts";
import {
  roleContext,
  alternatives,
  proReport,
  proTargets,
  reviewBlock,
  reviewPro,
  type ProFilter,
} from "../franchise/proScouting.mts";
import type { League, Player } from "../franchise/types.mts";
import { Grid, Panel } from "../ui/Layout";
import { Empty, Pick, Face, Crest } from "../ui/parts";
import { act, openPlayer, propose, useFranchise } from "../ui/store";
import { Table } from "../ui/Table";
import { Badge } from "../ui/PlayerCard";
import { DrawnFace } from "../ui/DrawnFace";
import { portraitOf } from "../franchise/people.mts";
import { lookOf } from "../franchise/look.mts";
import "./proScouting.css";

/** Face owns exact custom/photo lookup and broken-image handling. For a missing
 * real photo, visibly label a synthetic placeholder. Never treat it as a match. */
function ScoutFace({ l, p }: { l: League; p: Player }) {
  const club = clubOf(l, p.clubId!);
  // Repaint cached thumbnails when the game scales the row. Electron can
  // otherwise present a blank canvas after changing the UI scale.
  const box = useRef<HTMLSpanElement>(null);
  const [size, setSize] = useState(0);
  useLayoutEffect(() => {
    const el = box.current!;
    let width = el.clientWidth;
    const resize = new ResizeObserver(() => {
      if (el.clientWidth === width) return;
      width = el.clientWidth;
      if (el.querySelector("canvas")) setSize(width);
    });
    resize.observe(el);
    return () => resize.disconnect();
  }, []);
  return (
    <span className="pro-face" ref={box}>
      <span className="pro-crop" key={size}>
        {portraitOf(l, p) ? (
          <Badge l={l} p={p} />
        ) : (
          <Face l={l} p={p} size={64}>
            <DrawnFace
              of={{
                look: lookOf("pro avatar " + l.config.seed + " " + p.id, "Team sweater"),
                age: ageOf(l, p),
                field: club.field,
                trim: club.trim,
              }}
              size={64}
            >
              <Crest club={club} size={40} />
            </DrawnFace>
          </Face>
        )}
      </span>
      <small title="Generated placeholder, not a photograph">Avatar</small>
    </span>
  );
}

export function ProScouting({ l }: { l: League }) {
  const [filters, setFilters] = useState<ProFilter>({});
  const [query, search] = useState("");
  const [picked, select] = useState("");
  const [saved, showSaved] = useState(false);
  const draft = useFranchise((s) => s.draft);
  const update = (change: ProFilter) => setFilters({ ...filters, ...change });
  const all = useMemo(() => proTargets(l, filters), [l, filters]);
  const rows = all.filter(
    (r) => (!saved || r.watched) && r.name.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const row = rows.find((r) => r.id === picked) ?? rows[0];
  const report = row && proReport(l, row.id);
  const reason = row && reviewBlock(l, l.players[row.id]);
  const otherOffer =
    draft &&
    row &&
    draft.clubs[1] !== row.teamId &&
    (draft.players.flat().length > 0 || draft.picks.flat().length > 0);
  const peers = row ? alternatives(all, row) : [];
  return (
    <Grid cols="minmax(0,1.7fr) minmax(19rem,1fr)">
      <div className="fx-fill pro-results">
        <div className="fx-actions" style={{ flexWrap: "wrap" }}>
          <input
            type="search"
            aria-label="Find a pro"
            placeholder="Find a pro"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          <Pick
            label="Role"
            list={["Any", "PK", "F", "D", "G"] as const}
            value={filters.role ?? "Any"}
            names={{ PK: "Penalty kill", F: "Forward", D: "Defense", G: "Goalie" }}
            onChange={(v) => update({ role: v === "Any" ? undefined : v })}
          />
          <Pick
            label="Shot"
            list={["Any", "R", "L"] as const}
            value={filters.shot ?? "Any"}
            names={{ R: "Right", L: "Left" }}
            onChange={(v) => update({ shot: v === "Any" ? undefined : v })}
          />
          <Pick
            label="Cap hit"
            list={["Any", "2", "4", "6", "8"]}
            value={filters.maxHit ? String(filters.maxHit / 1e6) : "Any"}
            names={{ 2: "Under $2M", 4: "Under $4M", 6: "Under $6M", 8: "Under $8M" }}
            onChange={(v) => update({ maxHit: v === "Any" ? undefined : Number(v) * 1e6 })}
          />
          <Pick
            label="Min per game"
            list={["Any", "10", "15", "20"]}
            value={String(filters.minMinutes ?? "Any")}
            onChange={(v) => update({ minMinutes: v === "Any" ? undefined : Number(v) })}
          />
          <Pick
            label="Years signed"
            list={["Any", "2", "3", "4"]}
            value={String(filters.minYears ?? "Any")}
            names={{ 2: "2+", 3: "3+", 4: "4+" }}
            onChange={(v) => update({ minYears: v === "Any" ? undefined : Number(v) })}
          />
          <label>
            <input type="checkbox" checked={saved} onChange={(e) => showSaved(e.target.checked)} />{" "}
            Reviewed
          </label>
          <button
            onClick={() => {
              setFilters({});
              search("");
              showSaved(false);
            }}
          >
            Reset
          </button>
        </div>
        <p className="fx-muted">
          Penalty kill requires 10 NHL games and at least a minute shorthanded per game this regular
          season.
        </p>
        <Table
          label="Pro targets"
          size={12}
          rows={rows}
          id={(r) => r.id}
          filter={JSON.stringify([filters, saved, query])}
          selected={(r) => r === row}
          empty="No players fit these filters. Reset them or check again after more games."
          wide
          tight
          cols={[
            {
              key: "player",
              label: "Player",
              text: true,
              value: (r) => r.name,
              show: (r) => {
                const p = l.players[r.id],
                  seen = r.watched ? proReport(l, r.id) : null;
                return (
                  <button
                    className="fx-name pro-summary"
                    aria-pressed={row === r}
                    onClick={() => select(r.id)}
                  >
                    <ScoutFace l={l} p={p} />
                    <span className="pro-bio">
                      <strong title={p.name}>{p.name}</strong>
                      <small>
                        Age {ageOf(l, p)} · {r.games} GP
                      </small>
                      <small>
                        {seen
                          ? "At review " + seen.now + " · Peak " + seen.range.join("–")
                          : "No report"}
                      </small>
                    </span>
                  </button>
                );
              },
            },
            { key: "team", label: "Club", text: true, value: (r) => clubOf(l, r.teamId).short },
            { key: "pos", label: "Pos", text: true, value: (r) => r.position + " " + r.shot },
            { key: "cost", label: "Hit", value: (r) => r.cost, show: (r) => money(r.cost) },
            { key: "years", label: "Yrs", value: (r) => r.years },
            {
              key: "toi",
              label: "TOI",
              value: (r) => r.minutes,
              show: (r) => (r.minutes === null ? "—" : clock(r.minutes * 60)),
            },
            {
              key: "pk",
              label: "PK",
              value: (r) => r.pk,
              show: (r) => (r.pk === null ? "—" : clock(r.pk)),
            },
            {
              key: "view",
              label: "Seen",
              text: true,
              value: (r) => r.watched,
              show: (r) => {
                const seen = proReport(l, r.id);
                return seen ? (
                  <span className="pro-seen">
                    <b>{shortDate(seen.watched)}</b>
                    <small>{seen.stale ? "Low · stale" : seen.confidence}</small>
                    <small>{seen.estimate ?? "No estimate"}</small>
                  </span>
                ) : (
                  "—"
                );
              },
            },
          ]}
        />
      </div>
      <Panel title="Pro scouting" label="Pro report">
        {!row ? (
          <Empty>Choose another search to find a player.</Empty>
        ) : (
          <>
            <button
              className="fx-name pro-detail"
              onClick={() => openPlayer(row.id)}
              title={"Open profile of " + row.name}
            >
              <ScoutFace l={l} p={l.players[row.id]} />
              <strong>{row.name}</strong>
            </button>
            <p>
              {clubOf(l, row.teamId).short} · {row.position} · {row.shot === "R" ? "Right" : "Left"}{" "}
              shot · {money(row.cost)} · {row.years} {row.years === 1 ? "year" : "years"} signed
            </p>
            <p>
              {row.games
                ? row.games + " games · " + clock(row.minutes! * 60) + " per game"
                : "No current NHL minutes"}
              {row.pk !== null ? " · " + clock(row.pk) + " on the PK" : ""}
            </p>
            {row.killer && <p>{roleContext(l, row)}</p>}
            <div aria-live="polite">
              {report ? (
                <>
                  <p>
                    <strong>{report.advice}</strong>
                  </p>
                  <dl className="fx-facts">
                    <div>
                      <dt>Club scouts</dt>
                      <dd>
                        {shortDate(report.watched)} · {report.looks}{" "}
                        {report.looks === 1 ? "look" : "looks"}
                      </dd>
                    </div>
                    <div>
                      <dt>Report age</dt>
                      <dd>
                        {report.age} {report.age === 1 ? "day" : "days"}
                        {report.stale ? " · stale" : ""}
                      </dd>
                    </div>
                    <div>
                      <dt>Games reviewed</dt>
                      <dd>{report.games}</dd>
                    </div>
                    <div>
                      <dt>Confidence</dt>
                      <dd>{report.confidence}</dd>
                    </div>
                    <div>
                      <dt>Projected peak</dt>
                      <dd>{report.range.join("–")}</dd>
                    </div>
                    <div>
                      <dt>Estimated cost</dt>
                      <dd>{report.estimate ?? "Too uncertain"}</dd>
                    </div>
                  </dl>
                  <p className="fx-muted">
                    Depth, regular and premium refer to the asset you might need. Scouts weigh
                    upside and term. The other club makes its own decision.
                  </p>
                </>
              ) : (
                <p>Request a staff review to estimate upside and acquisition cost.</p>
              )}
            </div>
            <div className="fx-actions" style={{ flexWrap: "wrap" }}>
              <button
                className="primary"
                disabled={!!reason || (!!report && !report.canReview)}
                onClick={() => act((n) => reviewPro(n, row.id))}
              >
                {report ? "Review again" : "Request report"}
              </button>
              {!otherOffer && <button onClick={() => propose(row.id)}>Add to trade</button>}
            </div>
            {otherOffer && (
              <p>Finish the proposal with the other club before changing trade partners.</p>
            )}
            {reason ? (
              <p>{reason}</p>
            ) : (
              <p className="fx-muted">
                {report && !report.canReview
                  ? report.age < 45
                    ? "Next review from " + shortDate(report.next) + ". "
                    : "Needs new games. "
                  : ""}
                Reviews are 45 days apart, go stale at 90 and expire at camp. Cost requires 10 games
                and at least moderate confidence.
              </p>
            )}
            <h3>Similar options</h3>
            {peers.length ? (
              peers.map((q) => (
                <p key={q.id}>
                  <button
                    className="link"
                    onClick={() => {
                      select(q.id);
                      search("");
                      showSaved(false);
                    }}
                  >
                    {q.name}
                  </button>{" "}
                  · {money(q.cost)} · {q.years} yr
                </p>
              ))
            ) : (
              <p>No other match for position, shot and penalty-kill usage under these filters.</p>
            )}
          </>
        )}
      </Panel>
    </Grid>
  );
}
