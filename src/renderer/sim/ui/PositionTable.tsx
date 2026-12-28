import type { ComponentProps } from "react";
import { atPosition, positions, type PositionFilter } from "../franchise/positions.mts";
import type { Player } from "../franchise/types.mts";
import { keep, useFranchise } from "./store";
import { Pick } from "./parts";
import { Table } from "./Table";

export function usePosition(scope: string) {
  const key = "Position:" + scope;
  const saved = useFranchise((s) => s.tab[key]);
  return {
    value: positions.find((p) => p === saved) ?? "All",
    onChange: (p: PositionFilter) => keep(key, p),
  };
}

export function PositionPick({
  label = "Position",
  value,
  onChange,
  compact = false,
  skaters = false,
  omitGoalies = false,
}: {
  label?: string;
  value: PositionFilter;
  onChange: (p: PositionFilter) => void;
  compact?: boolean;
  skaters?: boolean;
  omitGoalies?: boolean;
}) {
  return (
    <Pick
      label={label}
      hide={compact}
      value={value}
      list={omitGoalies ? positions.filter((p) => p !== "G") : positions}
      onChange={onChange}
      names={
        compact
          ? { All: "All pos.", W: "Wings" }
          : {
              All: skaters ? "All skaters" : "All positions",
              C: "Centres",
              LW: "Left wings",
              RW: "Right wings",
              W: "Wings",
              D: "Defence",
              LD: "Left defence",
              RD: "Right defence",
              G: "Goalies",
            }
      }
    />
  );
}

export function PositionTable<T extends { p: Player }>({
  scope,
  ...props
}: ComponentProps<typeof Table<T>> & { scope?: string }) {
  const pos = usePosition(scope ?? props.label);
  const rows = props.rows.filter((r) => atPosition(r.p, pos.value));
  return (
    <div className="fx-fill">
      <div className="fx-actions">
        <PositionPick {...pos} />
        <span className="fx-muted" aria-live="polite">
          {rows.length} of {props.rows.length}
        </span>
      </div>
      <Table
        {...props}
        rows={rows}
        empty={props.rows.length ? "No players at this position." : props.empty}
      />
    </div>
  );
}
