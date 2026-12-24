/** Says whether a tool only plans, or writes to the franchise save. */
export const Scope = ({ writes = false }: { writes?: boolean }) => (
  <span
    className="scope"
    data-writes={writes}
    title={writes ? "Reviewed changes are written to your save." : "Kept in Blue Line. Your save does not change."}
  >
    {writes ? "Changes your save" : "Plan"}
  </span>
);
