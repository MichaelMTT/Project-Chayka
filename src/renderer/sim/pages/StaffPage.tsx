import { UserRound } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { beCoach, coachProblem, isYou, type Coach } from "../franchise/coach.mts";
import { clubOf, money } from "../franchise/core.mts";
import { payroll } from "../franchise/market.mts";
import { staffBudget } from "../franchise/office.mts";
import { playedText, playerOf } from "../franchise/secondCareers.mts";
import { EDGE, plain, specialOf, specialText, worthOf } from "../franchise/specialities.mts";
import { AVERAGE, brings, STAND_IN } from "../franchise/staff.mts";
import {
  approach,
  asks,
  dismiss,
  hindered,
  interest,
  LONGEST,
  placesOf,
  posts,
  weigh,
  type Answer,
  type Terms,
} from "../franchise/staffMarket.mts";
import type { League, Staff } from "../franchise/types.mts";
import { Grid, Panel, Top } from "../ui/Layout";
import { MoneyInput } from "../ui/MoneyInput";
import { Empty, Pick, Points, Rating, StaffFace } from "../ui/parts";
import { CoachEditor, newCoach } from "../ui/CoachEditor";
import { Sure } from "../ui/Sure";
import { act } from "../ui/store";
import { byWord } from "../franchise/filters.mts";
import { FilterBar, NoneLeft, useFilter } from "../ui/Filters";
import { Table, type Col } from "../ui/Table";
import { Person } from "../ui/bits";

const text = (list: string[]) => {
  const line = list.join(", ");
  return line ? line[0].toUpperCase() + line.slice(1) : "No difference";
};
const moods: Record<Answer["kind"], string> = {
  Signs: "Would come",
  Counters: "Wants more",
  Refuses: "Not interested",
};
const years = Array.from({ length: LONGEST }, (_, i) => String(i + 1));

/** A former player opens on their own page, with the career they had */
const StaffName = ({ l, s }: { l: League; s: Staff }) =>
  playerOf(l, s) ? <Person l={l} id={s.playerId!} /> : <>{s.name}</>;

/** An offer to one person, with what speaks for and against it */
function Talks({
  l,
  s,
  place,
  close,
}: {
  l: League;
  s: Staff;
  place: number;
  close: (said?: string) => void;
}) {
  const [terms, setTerms] = useState<Terms>(asks(s)),
    [said, setSaid] = useState<Answer | null>(null);
  const own = s.clubId === l.user,
    no = hindered(l, s, terms),
    reasons = weigh(s, l.user, terms, place);
  const change = (some: Partial<Terms>) => setTerms({ ...terms, ...some });
  const offer = () => {
    let heard: Answer | null = null;
    const done = act((x) => {
      const { league, answer } = approach(x, s.id, terms);
      heard = answer;
      return league;
    });
    if (!done || !heard) return;
    const { kind, terms: wish } = heard as Answer;
    if (kind === "Signs") return close((heard as Answer).text);
    setSaid(heard);
    if (kind === "Counters" && wish) setTerms(wish);
  };
  return (
    <Panel
      className="fx-stafftalks"
      title={`${own ? "Extend" : "Talk to"} ${s.name}`}
      more={
        <button autoFocus onClick={() => close()}>
          Close
        </button>
      }
    >
      <div>
        <div>
          <p className="fx-muted">
            {s.role}, rated {s.rating}. {specialText(l, s)}.{" "}
            {playerOf(l, s) && `${playedText(playerOf(l, s)!)}. `}
            {own ? "The pay changes now, and the years follow this contract." : ""}
          </p>
          <MoneyInput
            label="Salary"
            value={terms.salary}
            min={250_000}
            max={10_000_000}
            onChange={(salary) => change({ salary })}
          />
          <div className="fx-actions">
            <Pick
              label="Years"
              value={String(terms.years)}
              list={years}
              onChange={(v) => change({ years: +v })}
            />
            {posts(s).length > 1 && (
              <Pick
                label="Role"
                value={terms.role}
                list={posts(s)}
                onChange={(role) => setTerms(asks(s, role))}
              />
            )}
          </div>
          <div className="fx-actions">
            <button className="primary" disabled={!!no} onClick={offer}>
              Make the offer
            </button>
          </div>
          {said && <p role="status">{said.text}</p>}
          {no && <p className="fx-muted">{no}</p>}
        </div>
        <div>
          <h3>How they see it</h3>
          <Points
            rows={reasons.map((r) => [r.text, r.by, (r.by > 0 ? "+" : "") + r.by.toFixed(1)])}
          />
          <p className="fx-muted">
            They sign when this adds up to 0 or more. After three offers that are not enough, they
            stop listening for a month.
          </p>
        </div>
      </div>
    </Panel>
  );
}
export function StaffPage({ l, tabs }: { l: League; tabs?: ReactNode }) {
  const [open, show] = useState<string | null>(null),
    [signed, setSigned] = useState(""),
    [coach, setCoach] = useState<Coach | null>(null);
  // Extend is remounted when the staff list replaces the negotiation panel.
  const returnTo = useRef<string | null>(null);
  const restore = (id: string) => (button: HTMLButtonElement | null) => {
    if (button && returnTo.current === id) {
      returnTo.current = null;
      button.focus();
    }
  };
  const setOpen = (id: string | null, said = "") => {
    returnTo.current = !id && !said ? open : null;
    show(id);
    setSigned(said);
  };
  const mine = l.staff.filter((s) => s.clubId === l.user),
    place = placesOf(l).get(l.user) ?? 0.5,
    talking = l.staff.find(
      (s) => s.id === open && (!s.clubId || (s.clubId === l.user && s.years === 1)),
    );
  /** What changes with a new person against the only one in that post, or the weakest of the scouts */
  const change = (s: Staff) => {
    const [weakest, ...more] = mine
      .filter((x) => x.role === s.role)
      .sort((a, b) => a.rating - b.rating);
    if (s.role === "Scout" && more.length < 2) return "One more scout";
    return text(brings(s.role, worthOf(l, s), weakest ? worthOf(l, weakest) : plain(STAND_IN)));
  };
  /** How well a coach suits the players he would teach */
  const suits = (s: Staff) => {
    const { teach, players } = worthOf(l, s);
    return players
      ? `${Math.round(teach)} with your ${players} young ${s.role === "Goalie coach" ? "goalie" : "skater"}${players > 1 ? "s" : ""}`
      : "";
  };
  const cols: Col<Staff>[] = [
    {
      key: "name",
      label: "Name",
      text: true,
      value: (s) => s.name,
      show: (s) => (
        <>
          <StaffFace s={s} p={playerOf(l, s)} />
          <span className="fx-wrap">
            <StaffName l={l} s={s} />
            {playerOf(l, s) && <small className="fx-muted fx-played">Former player</small>}
          </span>
        </>
      ),
    },
    {
      key: "role",
      label: "Role",
      title: "The job, and what they are better and worse at than their rating",
      text: true,
      value: (s) => s.role,
      show: (s) => (
        <span className="fx-wrap">
          {s.role}
          <small className="fx-muted fx-special" title={specialText(l, s)}>
            <span>+ {specialOf(l, s).strong}</span>
            <span>− {specialOf(l, s).weak}</span>
          </small>
        </span>
      ),
    },
    {
      key: "rating",
      label: "Rating",
      value: (s) => s.rating,
      show: (s) => <Rating v={s.rating} />,
    },
    {
      key: "fit",
      label: "Fit",
      title:
        "What a coach's rating is worth with your own players up to 24, counting strengths and weaknesses",
      value: (s) => {
        const { teach, players } = worthOf(l, s);
        return players ? Math.round(teach) : null;
      },
      show: (s) => {
        const { teach, players } = worthOf(l, s);
        return players ? Math.round(teach) : "—";
      },
    },
    {
      key: "does",
      label: "Against the one you have",
      title: `What changes if this person takes over. A vacant role counts as a rating of ${STAND_IN}.`,
      text: true,
      value: change,
      show: (s) => <span className="fx-wrap">{change(s)}</span>,
    },
  ];
  const mood = (s: Staff) =>
    s.talks?.until && s.talks.until > l.date
      ? "Ended the talks"
      : moods[interest(s, l.user, place)];
  const free = l.staff.filter((s) => !s.clubId);
  const budget = staffBudget(l);
  const f = useFilter("Staff", free, {
    search: (s) => s.name,
    facets: [byWord("role", "Role", "All roles", free, (s) => s.role)],
    quick: [
      {
        key: "better",
        name: "Better than yours",
        title: "Rated above the person you have in that role, or you have nobody",
        fits: (s) => {
          const own = mine.filter((x) => x.role === s.role);
          return !own.length || own.some((x) => x.rating < s.rating);
        },
      },
      {
        key: "budget",
        name: "Fits the budget",
        title: "Asks for no more than the owner still allows. Whoever you release adds to that.",
        fits: (s) => payroll(l, l.user).staff + asks(s).salary <= budget,
      },
      {
        key: "come",
        name: "Would come",
        title: "Would sign for what they ask",
        fits: (s) => mood(s) === moods.Signs,
      },
    ],
  });
  if (coach)
    return (
      <main className="work fx-page">
        <Top title={l.coach ? "Your coach" : "Create your coach"}>
          <button onClick={() => setCoach(null)}>Cancel</button>
          <button
            className="primary"
            disabled={!!coachProblem(coach, l.date) && !l.coach}
            onClick={() => {
              const said = l.coach
                ? "Your coach is saved."
                : `${coach.name.trim()} is the head coach now.`;
              if (act((x) => beCoach(x, coach), said)) setCoach(null);
            }}
          >
            {l.coach ? "Save" : "Take the job"}
          </button>
        </Top>
        <CoachEditor
          value={coach}
          suggested={!l.coach}
          date={l.date}
          club={clubOf(l, l.user)}
          onChange={setCoach}
        />
      </main>
    );
  return (
    <main className="work fx-page">
      <Top
        title="Front Office"
        tabs={tabs}
        note={`${money(payroll(l, l.user).staff)} of the ${money(staffBudget(l))} a season the owner allows. Staff do not count against the cap.`}
      />
      {signed && <p role="status">{signed}</p>}
      <Grid cols="minmax(0,1fr) minmax(0,2fr)">
        {talking ? (
          <Talks
            key={talking.id}
            l={l}
            s={talking}
            place={place}
            close={(said) => setOpen(null, said)}
          />
        ) : (
          <Panel
            title="Your staff"
            more={
              !l.coach && (
                <button
                  className="primary"
                  onClick={() => setCoach(newCoach(+l.date.slice(0, 4)))}
                  title="You take over as head coach, with the rating of the one you have. They leave."
                >
                  Create your coach
                </button>
              )
            }
          >
            {mine.length ? (
              <ul className="fx-staff fx-spread">
                {mine.map((s) => (
                  <li key={s.id}>
                    <span className="fx-badge" data-big>
                      <StaffFace s={s} p={playerOf(l, s)} size={96} />
                      <UserRound size={26} aria-hidden="true" />
                    </span>
                    <div>
                      <small>{isYou(s) ? "You, head coach" : s.role}</small>
                      <strong>
                        <StaffName l={l} s={s} />
                      </strong>
                      <span className="fx-muted">
                        {playerOf(l, s) && `${playedText(playerOf(l, s)!)}. `}
                        {specialText(l, s)}.{suits(s) && ` Worth ${suits(s)}.`}{" "}
                        {text(brings(s.role, worthOf(l, s)))}. {money(s.salary)}
                        {!isYou(s) && `, ${s.years} season${s.years > 1 ? "s" : ""} left`}
                      </span>
                    </div>
                    <div className="fx-staff-do">
                      <Rating v={s.rating} />
                      {isYou(s) && l.coach && (
                        <button onClick={() => setCoach(l.coach!)}>Edit</button>
                      )}
                      {s.years === 1 && !isYou(s) && (
                        <button ref={restore(s.id)} onClick={() => setOpen(s.id)}>
                          Extend
                        </button>
                      )}
                      {!isYou(s) && (
                        <Sure
                          ask={`Release ${s.name}?`}
                          yes="Release"
                          run={() => act((x) => dismiss(x, s.id), `${s.name} released.`)}
                        >
                          Release
                        </Sure>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>You employ nobody.</Empty>
            )}
          </Panel>
        )}
        <Grid rows="minmax(0,3.4fr) minmax(0,1fr)">
          <Panel title="Available" className="fx-available">
            <FilterBar of={f} what={["person", "people"]} hint="Find a person" />
            <Table
              label="Available staff"
              rows={f.rows}
              filter={f.mark}
              id={(s) => s.id}
              sort={{ key: "rating", dir: -1 }}
              empty={<NoneLeft of={f} empty="Nobody is available." />}
              cols={[
                ...cols,
                {
                  key: "salary",
                  label: "Asking",
                  value: (s) => asks(s).salary,
                  show: (s) => money(asks(s).salary),
                },
                { key: "years", label: "Years", value: (s) => asks(s).years },
                {
                  key: "mood",
                  label: "Interest",
                  title: "How they answer an offer at the usual pay",
                  text: true,
                  value: mood,
                },
                {
                  key: "x",
                  label: "",
                  value: () => null,
                  show: (s) => (
                    <button ref={restore(s.id)} onClick={() => setOpen(s.id)}>
                      Talk
                    </button>
                  ),
                },
              ]}
            />
          </Panel>
          <Panel title="Staff responsibilities">
            <ul className="fx-notes">
              <li>
                The head coach and the assistant coach help skaters grow and move their potential
                until 24.
              </li>
              <li>The goalie coach does the same for goalies.</li>
              <li>Scouts watch prospects. You can employ three.</li>
              <li>
                Everyone is {EDGE} points better at one thing and {EDGE} worse at another. It
                changes teaching, scouting reports and injuries, not games or pay.
              </li>
              <li>
                Your list compares each person with an average club, a rating of {AVERAGE}. Goals
                against are for one game, measured in simulated games.
              </li>
              <li>A vacant role counts as a rating of {STAND_IN}.</li>
            </ul>
            <p className="fx-muted">
              Choose Talk or Extend to make an offer. It opens here with what the person thinks.
            </p>
          </Panel>
        </Grid>
      </Grid>
    </main>
  );
}
