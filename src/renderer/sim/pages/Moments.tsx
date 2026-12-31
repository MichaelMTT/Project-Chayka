import { useEffect, useRef, useState, type CSSProperties } from "react";
import { clubName, clubOf, money, overall, seasonLabel } from "../franchise/core.mts";
import { honours, type Moment } from "../franchise/moments.mts";
import { payroll, payText } from "../franchise/market.mts";
import { roleAt } from "../franchise/tradeRole.mts";
import type { League } from "../franchise/types.mts";
import { Feature, Figures } from "../ui/Feature";
import { Badge, known } from "../ui/PlayerCard";
import { Crest } from "../ui/parts";
import { closeMoment, openPlayer } from "../ui/store";

const nth = (n: number) =>
  n + (n % 100 > 10 && n % 100 < 14 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th"));
/** First name over last name, so a long one stays off the photo */
function Name({ of }: { of: string }) {
  const [first, ...rest] = of.split(" ");
  return (
    <>
      {first} <span className="fx-lastname">{rest.join(" ")}</span>
    </>
  );
}
/** A page of its own for something that does not happen every day. Enter goes on. */
export function Moments({ l, m }: { l: League; m: Moment }) {
  if (m.kind === "awards") return <AwardsNight l={l} year={m.year} />;
  const p = l.players[m.id],
    club = clubOf(l, l.user);
  const go = (
    <div className="fx-actions">
      <button className="primary" autoFocus onClick={closeMoment}>
        Continue
      </button>
      <button onClick={() => openPlayer(p.id)}>Full profile</button>
    </div>
  );
  if (m.kind === "pick") {
    const { now, ceiling, confidence } = known(l, p),
      d = p.drafted;
    return (
      <main className="work fx-page fx-moment">
        <Feature
          l={l}
          p={p}
          label={`${p.name} drafted`}
          title={
            <>
              <small>
                With the {d ? nth(d.overall) : "next"} pick, {clubName(club)} select
              </small>
              <Name of={p.name} />
            </>
          }
        >
          <Figures
            rows={[
              ["Position", p.position],
              ["Overall now", now],
              ["Potential", ceiling],
              ...(confidence ? ([["Confidence", confidence]] as [string, string][]) : []),
            ]}
          />
          <p>
            You hold the rights now. Offer a contract in Contracts &amp; Cap under Draft rights.
          </p>
          {go}
        </Feature>
      </main>
    );
  }
  const role = roleAt(l, p, l.user).text;
  const structure = payText((m.how === "stays" ? p.contract?.next : p.contract) ?? {});
  return (
    <main className="work fx-page fx-moment">
      <Feature
        l={l}
        p={p}
        label={`${p.name} signed`}
        title={
          <>
            <small>
              {m.how === "stays"
                ? `Staying in ${club.city}`
                : m.how === "starts"
                  ? "First contract signed"
                  : `Welcome to ${club.city}`}
            </small>
            <Name of={p.name} />
          </>
        }
      >
        <Figures
          rows={[
            ["NHL salary", money(m.salary)],
            [m.years > 1 ? "Years" : "Year", m.years],
            ["Overall", overall(p)],
            ["By rating", role === "Extra" ? "Affiliate" : role],
          ]}
        />
        <p>
          {structure && <strong>{structure}. </strong>}
          {m.how === "stays"
            ? "The new contract starts when this one ends."
            : `You have ${money(payroll(l, l.user).space)} of cap space left.`}
        </p>
        {go}
      </Feature>
    </main>
  );
}
/** The awards of a season, one at a time: who could win, and then who does. The user sets the pace. */
function AwardsNight({ l, year }: { l: League; year: number }) {
  const list = honours(l, year);
  const [at, setAt] = useState(0),
    [open, setOpen] = useState(false);
  const next = useRef<HTMLButtonElement>(null);
  useEffect(() => next.current?.focus({ preventScroll: true }), [at, open]);
  const a = list[at];
  if (!a) return null;
  const shown = open || !a.nominees.length,
    last = at === list.length - 1,
    p = l.players[a.winner];
  const own = p.clubId === l.user;
  return (
    <main className="work fx-page fx-moment fx-gala">
      <header>
        <h1>{seasonLabel(year)} awards</h1>
        <ol aria-label="Awards tonight">
          {list.map((x, i) => (
            <li
              key={x.name}
              aria-current={i === at ? "step" : undefined}
              data-done={i < at || undefined}
            >
              {i < at || (i === at && shown) ? (
                <Badge l={l} p={l.players[x.winner]} size="small" />
              ) : (
                <span className="fx-badge" data-small />
              )}
              <span>{x.name}</span>
            </li>
          ))}
        </ol>
        <button onClick={closeMoment}>Close</button>
      </header>
      <div className="fx-gala-stage" role="status" key={a.name + shown}>
        {shown ? (
          <Feature
            l={l}
            p={p}
            className="fx-gold"
            label={a.name}
            title={
              <>
                <small>{a.name}</small>
                <Name of={p.name} />
              </>
            }
          >
            <Figures rows={[[p.clubId ? clubName(clubOf(l, p.clubId)) : "No club", a.value]]} />
            {own && <p>One of yours. Everyone in {clubOf(l, l.user).city} saw it.</p>}
          </Feature>
        ) : (
          <>
            <h2>{a.name}</h2>
            <ul className="fx-nominees">
              {a.nominees.map((x, i) => {
                const q = l.players[x],
                  club = q.clubId ? clubOf(l, q.clubId) : null;
                return (
                  <li key={x} style={{ "--at": i } as CSSProperties}>
                    <Feature l={l} p={q} label={q.name} title={q.name}>
                      {year === l.season && a.name === "Playoff MVP" && l.playoffStats[x] && (
                        <strong>
                          {l.playoffStats[x].g} G · {l.playoffStats[x].a} A
                        </strong>
                      )}
                      <p>
                        {club && <Crest club={club} size={30} />}{" "}
                        {club ? clubName(club) : "No club"}
                      </p>
                    </Feature>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>
      <footer>
        <span className="fx-muted">
          Award {at + 1} of {list.length}
        </span>
        <button
          ref={next}
          className="primary"
          onClick={() => {
            if (!shown) return setOpen(true);
            if (last) return closeMoment();
            setAt(at + 1);
            setOpen(false);
          }}
        >
          {!shown ? "Open the envelope" : last ? "End the evening" : "Next award"}
        </button>
      </footer>
    </main>
  );
}
