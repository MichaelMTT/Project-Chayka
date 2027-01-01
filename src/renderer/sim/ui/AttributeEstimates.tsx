import { attributeEvidence } from "../franchise/attributeEvidence.mts";
import type { League, Player } from "../franchise/types.mts";
export function AttributeEstimates({ l, p }: { l: League; p: Player }) {
  const report = attributeEvidence(l, p);
  if (!report) return <p className="fx-muted">Individual skills unavailable.</p>;
  return (
    <section aria-label="Estimated attributes" className="pro-attribute-estimates">
      <small>
        {report.source} &middot; {report.date} &middot; {report.games} GP
      </small>
      <dl>
        {report.rows.map((row) => (
          <div key={row.name}>
            <dt>
              {row.name} <small>{row.detail}</small>
            </dt>
            <dd>
              {row.label}
              <small style={{ display: "block" }}>
                {row.label === "?"
                  ? "Unrated"
                  : row.label.startsWith("~")
                    ? "Best estimate"
                    : row.label.length === 1
                      ? "Low"
                      : "Range"}
              </small>
            </dd>
          </div>
        ))}
      </dl>
      <small>
        Other skills and intangibles unknown.{" "}
        {report.rows.some((r) => r.label.startsWith("~")) ? "~ indicates an estimate." : ""}
      </small>
    </section>
  );
}
