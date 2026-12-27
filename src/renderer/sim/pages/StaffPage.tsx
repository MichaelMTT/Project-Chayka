import { money } from "../franchise/core.mts";
import { payroll } from "../franchise/market.mts";
import { staffBudget } from "../franchise/office.mts";
import { dismiss, hire } from "../franchise/season.mts";
import { AVERAGE, brings, STAND_IN } from "../franchise/staff.mts";
import type { League, Staff } from "../franchise/types.mts";
import { Rating, StaffFace } from "../ui/parts";
import { Sure } from "../ui/Sure";
import { act } from "../ui/store";
import { Table, type Col } from "../ui/Table";

const text = (list: string[]) => {
  const line = list.join(", ");
  return line ? line[0].toUpperCase() + line.slice(1) : "No difference";
};
export function StaffPage({ l }: { l: League }) {
  const mine = l.staff.filter((s) => s.clubId === l.user);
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
    { key: "salary", label: "Salary", value: (s) => s.salary, show: (s) => money(s.salary) },
    { key: "years", label: "Years", value: (s) => s.years },
  ];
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
          {
            key: "x",
            label: "",
            value: () => null,
            show: (s) => (
              <Sure
                ask={`Release ${s.name}?`}
                yes="Release"
                run={() => act((x) => dismiss(x, s.id), `${s.name} released.`)}
              >
                Release
              </Sure>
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
            key: "x",
            label: "",
            value: () => null,
            show: (s) => (
              <button onClick={() => act((x) => hire(x, s.id), `${s.name} hired.`)}>Hire</button>
            ),
          },
        ]}
      />
    </main>
  );
}
