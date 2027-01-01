import { useMemo, useState } from "react";
import { clubName, clubOf, shortDate } from "../franchise/core.mts";
import { mockDays, mockers, mocksBy, outcome, stages } from "../franchise/mocks.mts";
import type { League, Mock, MockPick } from "../franchise/types.mts";
import { ClubCell } from "../ui/bits";
import { Grid, Panel } from "../ui/Layout";
import { Empty, Face, Flag, Pick } from "../ui/parts";
import { openPage, openPlayer } from "../ui/store";
import { Table, type Col } from "../ui/Table";

const sides: Record<Mock["by"], string> = { Media: "The media", Staff: "Your staff" };
const names: Record<Mock["stage"], string> = {
  Midseason: "Midseason",
  Deadline: "After the deadline",
  Draft: "Draft day",
};
type Row = { place: number; pick: MockPick };
/** Where a mock has a prospect, by id */
const places = (m?: Mock) => new Map(m?.picks.map(([, , id], i) => [id, i + 1]));

function Name({ l, id }: { l: League; id: string }) {
  const p = l.players[id];
  return p ? (
    <button className="fx-name" onClick={() => openPlayer(id)}>
      <Face l={l} p={p} size={40} />
      <Flag nation={p.nation} size={22} />
      {p.name}
    </button>
  ) : (
    <>—</>
  );
}
function People({ l, title, ids }: { l: League; title: string; ids: string[] }) {
  if (!ids.length) return null;
  return (
    <>
      <h3>{title}</h3>
      <ul className="fx-list" aria-label={title}>
        {ids.map((id) => (
          <li key={id}>
            <Name l={l} id={id} />
          </li>
        ))}
      </ul>
    </>
  );
}
/** Who is expected in the first round, as it was written on the day, and what came of it */
export function MockDraft({ l }: { l: League }) {
  const all = l.scouting.mocks ?? [];
  const [by, setBy] = useState<Mock["by"]>("Media");
  const [chosen, setChosen] = useState<Mock["stage"] | null>(null);
  const list = mocksBy(l, by);
  const m = list.find((x) => x.stage === chosen) ?? list.at(-1);
  const real = useMemo(() => (m ? outcome(l, m) : null), [l, m]);
  if (!all.length) {
    const next = stages.map((s) => mockDays(l.season)[s]).find((d) => d > l.date);
    return (
      <Panel title="Mock drafts" className="fx-fill">
        <Empty>
          {next && l.phase !== "Free agency"
            ? `Nobody has written a mock draft yet. The next ones come on ${shortDate(next)}.`
            : "The next mock drafts come in the middle of next season."}
        </Empty>
        {l.phase !== "Free agency" && (
          <div className="fx-actions">
            <button onClick={() => openPage("Draft", "Boards")}>Scout rankings</button>
            <button onClick={() => openPage("Draft", "Shortlist")}>Prospect Watchlist</button>
          </div>
        )}
      </Panel>
    );
  }
  const other: Mock["by"] = by === "Media" ? "Staff" : "Media";
  const before = m && list[list.indexOf(m) - 1],
    was = places(before),
    theirs = places(mocksBy(l, other).find((x) => x.stage === m?.stage)),
    now = places(m);
  const cols: Col<Row>[] = [
    { key: "place", label: "Pick", value: (r) => -r.place, show: (r) => r.place },
    {
      key: "club",
      label: "Club",
      text: true,
      value: (r) => clubName(clubOf(l, r.pick[1])),
      show: ({ pick: [from, owner] }) => (
        <span title={from === owner ? undefined : `From ${clubName(clubOf(l, from))}`}>
          <ClubCell l={l} id={owner} />
        </span>
      ),
    },
    {
      key: "name",
      label: "Player",
      text: true,
      value: (r) => l.players[r.pick[2]]?.name,
      show: (r) => <Name l={l} id={r.pick[2]} />,
    },
    {
      key: "pos",
      label: "Pos",
      text: true,
      value: (r) => l.players[r.pick[2]]?.position,
      show: (r) => (
        <span title={r.pick[3] ? "The club looked thin at this position" : undefined}>
          {l.players[r.pick[2]]?.position ?? "—"}{" "}
          {!!r.pick[3] && <small className="fx-need">Need</small>}
        </span>
      ),
    },
    ...(theirs.size
      ? [
          {
            key: "other",
            label: other,
            title: `Where ${sides[other].toLowerCase()} had this player on the same day`,
            value: (r: Row) => (theirs.has(r.pick[2]) ? -theirs.get(r.pick[2])! : null),
            show: (r: Row) => theirs.get(r.pick[2]) ?? "—",
          },
        ]
      : []),
    ...(before
      ? [
          {
            key: "was",
            label: "Before",
            title: `Place in the version of ${shortDate(before.date)}`,
            value: (r: Row) => (was.has(r.pick[2]) ? -was.get(r.pick[2])! : null),
            show: (r: Row) => was.get(r.pick[2]) ?? "New",
          },
        ]
      : []),
    ...(real
      ? [
          {
            key: "went",
            label: "Went",
            title: "Where the player was drafted",
            value: (r: Row) => -(real.went.get(r.pick[2])?.overall ?? 999),
            show: (r: Row) => {
              const at = real.went.get(r.pick[2]);
              return at ? (
                <span className="fx-went" data-right={at.clubId === r.pick[1] || undefined}>
                  {at.overall} <ClubCell l={l} id={at.clubId} />
                </span>
              ) : (
                "Not drafted"
              );
            },
          },
        ]
      : []),
  ];
  const mine = m?.picks.flatMap((k, i) => (k[1] === l.user ? [{ place: i + 1, id: k[2] }] : []));
  return (
    <Grid cols="minmax(0,3fr) minmax(15rem,1fr)" className="fx-room">
      <div className="fx-fill">
        <div className="fx-actions">
          <Pick label="By" value={by} list={mockers} names={sides} onChange={setBy} />
          {m && (
            <Pick
              label="Version"
              value={m.stage}
              list={list.map((x) => x.stage)}
              names={Object.fromEntries(
                list.map((x) => [x.stage, `${names[x.stage]}, ${shortDate(x.date)}`]),
              )}
              onChange={setChosen}
            />
          )}
          <span className="fx-muted">
            {by === "Media"
              ? "What the public knew that day."
              : "What your scouts' reports said that day."}
          </span>
        </div>
        {m ? (
          <Table
            wide
            key={by + m.stage}
            label="Mock draft"
            rows={m.picks.map((pick, i) => ({ place: i + 1, pick }))}
            id={(r) => r.pick[2]}
            size={m.picks.length}
            selected={(r) => r.pick[1] === l.user}
            sort={{ key: "place", dir: -1 }}
            cols={cols}
          />
        ) : (
          <Empty>Your staff had no reports to write a mock draft from.</Empty>
        )}
      </div>
      <Panel title={real ? "How it turned out" : "Your first round"}>
        <div className="fx-mocknotes" tabIndex={0} role="group" aria-label="About this mock draft">
          {real && (
            <ul className="fx-needs">
              {all.map((x) => {
                const o = outcome(l, x)!;
                return (
                  <li key={x.by + x.stage}>
                    <div>
                      <b>{sides[x.by]}</b>
                      <strong>
                        {o.first} of {o.picks}
                      </strong>
                    </div>
                    <small className="fx-muted">
                      {names[x.stage]}. {o.club} to the right club.
                    </small>
                  </li>
                );
              })}
            </ul>
          )}
          {real ? (
            <p className="fx-muted">
              Counts players who really went in the first round. A right club is underlined, and
              mostly luck.
            </p>
          ) : (
            m &&
            (mine!.length ? (
              <ul className="fx-list" aria-label="Your picks">
                {mine!.map((k) => (
                  <li key={k.id}>
                    <span>{k.place}</span>
                    <Name l={l} id={k.id} />
                  </li>
                ))}
              </ul>
            ) : (
              <p>You have no pick in this first round.</p>
            ))
          )}
          {before && m && (
            <>
              <People
                l={l}
                title={`New since ${shortDate(before.date)}`}
                ids={[...now.keys()].filter((id) => !was.has(id))}
              />
              <People
                l={l}
                title="Dropped out"
                ids={[...was.keys()].filter((id) => !now.has(id))}
              />
            </>
          )}
          {!real && (
            <p className="fx-muted">
              A guess at what clubs will do. Your boards say whom you should want. Each version
              stays as it was written.
            </p>
          )}
        </div>
      </Panel>
    </Grid>
  );
}
