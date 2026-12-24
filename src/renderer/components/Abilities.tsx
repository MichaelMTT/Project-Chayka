import { describeAbility, tiers } from "../models/abilities.mjs";
import type { Player } from "../types";

/** X-Factors as the save stores them. The full effect appears on hover and to screen readers. */
export function Abilities({ p, detailed = false }: { p: Player; detailed?: boolean }) {
  const list = p.file.abilities;
  if (!list) return <span>Unavailable</span>;
  if (!list.length) return <span>None</span>;
  return (
    <span className={"abilities" + (detailed ? " abilities-detailed" : "")}>
      {list.map((a) => {
        const effect = describeAbility(a.id, a.tier);
        const text = effect ? effect.rows.map((r) => `${r.label} ${r.value}`).join(", ") : "Effect not recorded";
        return (
          <span key={a.id} className="ability" data-tier={a.tier} title={`${a.name}, ${tiers[a.tier]}. ${text}`}>
            <i aria-hidden="true" />
            <span><b>{a.name}</b><small>{tiers[a.tier]}</small></span>
            {detailed && effect && <span className="ability-effects">{effect.rows.map((r) => <span key={r.label}>{r.label} <b>{r.value}</b></span>)}</span>}
          </span>
        );
      })}
    </span>
  );
}
const short = ["", "M-NTC", "M-NTC + NMC", "NTC", "NMC"];
export const Clause = ({ code }: { code: number | undefined }) =>
  code ? <span className="clause-chip" data-clause={code}>{short[code]}</span> : null;
