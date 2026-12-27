import { useState } from "react";
import { money } from "../franchise/core.mts";
import { payroll } from "../franchise/market.mts";
import { staffBudget } from "../franchise/office.mts";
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
import { MoneyInput } from "../ui/MoneyInput";
import { Pick, Points, Rating, StaffFace } from "../ui/parts";
import { Sure } from "../ui/Sure";
import { act } from "../ui/store";
import { Table, type Col } from "../ui/Table";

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
    <section className="fx-stafftalks">
      <h2>
        {own ? "Extend" : "Talk to"} {s.name}
      </h2>
      <div className="fx-columns">
        <div>
          <p className="fx-muted">
            {s.role}, rated {s.rating}.{" "}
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
                label="Post"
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
            <button onClick={() => close()}>Close</button>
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
    </section>
  );
}
export function StaffPage({ l }: { l: League }) {
  const [open, show] = useState<string | null>(null),
    [signed, setSigned] = useState("");
  const setOpen = (id: string | null, said = "") => {
    show(id);
    setSigned(said);
  };
  const mine = l.staff.filter((s) => s.clubId === l.user),
    place = placesOf(l).get(l.user) ?? 0.5,
    talking = l.staff.find(
      (s) => s.id === open && (!s.clubId || (s.clubId === l.user && s.years === 1)),
    );
  /** Whom a new person would replace: the only one in that post, or the weakest of the scouts */
  const now = (s: Staff) => {
    const same = mine.filter((x) => x.role === s.role).map((x) => x.rating);
    return s.role === "Scout" && same.length < 3 ? 0 : same.length ? Math.min(...same) : STAND_IN;
  };
  const cols = (label: string, title: string, against: (s: Staff) => number): Col<Staff>[] => [
    {
      key: "name",
      label: "Name",
      text: true,
      value: (s) => s.name,
      show: (s) => (
        <>
          <StaffFace s={s} />
          {s.name}
        </>
      ),
    },
    { key: "role", label: "Role", text: true, value: (s) => s.role },
    {
      key: "rating",
      label: "Rating",
      value: (s) => s.rating,
      show: (s) => <Rating v={s.rating} />,
    },
    {
      key: "does",
      label,
      title,
      text: true,
      value: (s) => (against(s) ? text(brings(s.role, s.rating, against(s))) : "One more scout"),
    },
  ];
  const mood = (s: Staff) =>
    s.talks?.until && s.talks.until > l.date
      ? "Ended the talks"
      : moods[interest(s, l.user, place)];
  return (
    <main className="work fx-page">
      <div className="fx-head">
        <h1>Staff</h1>
        <span className="fx-muted">
          {money(payroll(l, l.user).staff)} of the {money(staffBudget(l))} a season the owner
          allows. Staff do not count against the cap.
        </span>
      </div>
      <p className="fx-muted">
        The head coach works with skaters and moves their potential until 24. The assistant coach
        helps skaters grow, the goalie coach goalies. Goals against are for one game.
      </p>
      {talking && (
        <Talks
          key={talking.id}
          l={l}
          s={talking}
          place={place}
          close={(said) => setOpen(null, said)}
        />
      )}
      {signed && <p role="status">{signed}</p>}
      <Table
        label="Your staff"
        rows={mine}
        id={(s) => s.id}
        empty="You employ nobody."
        cols={[
          ...cols(
            "Against an average club",
            `Compared with a rating of ${AVERAGE}, which is usual. Goals against were measured in simulated games.`,
            () => AVERAGE,
          ),
          { key: "salary", label: "Salary", value: (s) => s.salary, show: (s) => money(s.salary) },
          {
            key: "years",
            label: "Years",
            title: "Seasons left, with this one",
            value: (s) => s.years,
          },
          {
            key: "x",
            label: "",
            value: () => null,
            show: (s) => (
              <>
                {s.years === 1 && <button onClick={() => setOpen(s.id)}>Extend</button>}
                <Sure
                  ask={`Release ${s.name}?`}
                  yes="Release"
                  run={() => act((x) => dismiss(x, s.id), `${s.name} released.`)}
                >
                  Release
                </Sure>
              </>
            ),
          },
        ]}
      />
      <h2>Available</h2>
      <Table
        label="Available staff"
        rows={l.staff.filter((s) => !s.clubId)}
        id={(s) => s.id}
        sort={{ key: "rating", dir: -1 }}
        empty="Nobody is available."
        cols={[
          ...cols(
            "Against the one you have",
            "What changes if this person takes over. An empty post counts as a rating of " +
              STAND_IN +
              ".",
            now,
          ),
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
            show: (s) => <button onClick={() => setOpen(s.id)}>Talk</button>,
          },
        ]}
      />
    </main>
  );
}
