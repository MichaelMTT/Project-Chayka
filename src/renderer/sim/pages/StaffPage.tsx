import { money } from "../franchise/core.mts";
import { payroll } from "../franchise/market.mts";
import { staffBudget } from "../franchise/office.mts";
import { dismiss, hire } from "../franchise/season.mts";
import type { League, Staff, StaffRole } from "../franchise/types.mts";
import { Rating } from "../ui/parts";
import { act } from "../ui/store";
import { Table, type Col } from "../ui/Table";

const effect: Record<StaffRole, string> = {
  "Head coach": "Skater development",
  "Assistant coach": "Skater development",
  "Goalie coach": "Goalie development",
  Scout: "How fast prospects are scouted",
  Trainer: "How fast injuries heal",
};
export function StaffPage({ l }: { l: League }) {
  const cols: Col<Staff>[] = [
    { key: "name", label: "Name", text: true, value: (s) => s.name },
    { key: "role", label: "Role", text: true, value: (s) => s.role },
    {
      key: "rating",
      label: "Rating",
      value: (s) => s.rating,
      show: (s) => <Rating v={s.rating} />,
    },
    { key: "does", label: "Helps", text: true, value: (s) => effect[s.role] },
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
      <Table
        label="Your staff"
        rows={l.staff.filter((s) => s.clubId === l.user)}
        id={(s) => s.id}
        empty="You employ nobody."
        cols={[
          ...cols,
          {
            key: "x",
            label: "",
            value: () => null,
            show: (s) => (
              <button
                onClick={() =>
                  confirm(`Release ${s.name}?`) &&
                  act((x) => dismiss(x, s.id), `${s.name} released.`)
                }
              >
                Release
              </button>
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
          ...cols,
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
