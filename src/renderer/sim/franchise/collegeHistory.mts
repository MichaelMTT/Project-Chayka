import { openingCollege } from "./collegeOpening.mts";
import { draftEvidence } from "./draftEvidence.mts";
import type { League, Player } from "./types.mts";
import type { Watch } from "./worldWatch.mts";

// Only the two documented NCAA identity paths may carry a listing review.
// Never match by name, draft owner or the club signing the player.
function listing(l: League, p: Player) {
  const origin = p.worldOrigin;
  if (
    !p.real ||
    origin?.league !== "NCAA" ||
    !l.realCompetitions ||
    Object.values(l.players).some((q) => q.id !== p.id && q.worldOrigin?.id === origin.id)
  )
    return;
  const opening = openingCollege().find((r) => "person/" + r.unsignedId === origin.id);
  const prospect = draftEvidence.find(
    (r) => r.league === "NCAA" && "person/" + r.key === origin.id,
  );
  if (prospect && prospect.league !== "NCAA") return;
  const row = opening ?? prospect;
  if (!row || row.name !== p.name || row.birth !== p.birth || row.team !== origin.team) return;
  const position = opening?.position ?? prospect?.listedPosition;
  if (
    !position ||
    !(
      position === p.position ||
      (position === "D" && p.position.endsWith("D")) ||
      (position === "F" && ["C", "LW", "RW"].includes(p.position))
    )
  )
    return;
  return (w: Watch) =>
    !w.career &&
    w.league === "local-d1" &&
    w.season === 2026 &&
    w.team === String(row.school) &&
    w.name === row.name &&
    w.birth === row.birth &&
    (!w.collegeModel ||
      (w.collegeModel.id === origin.id &&
        w.collegeModel.role === (opening ? "first round" : "regular"))) &&
    (w.position === position || (position === "C" && w.position === "F")) &&
    w.id === row.key + "/" + row.school + "/" + w.position;
}

function observed(w: Watch, date: string) {
  return (
    !!w.visits &&
    !!w.last &&
    /^\d{4}-\d{2}-\d{2}$/.test(w.last) &&
    Number.isFinite(Date.parse(w.last)) &&
    new Date(w.last).toISOString().slice(0, 10) === w.last &&
    w.last <= date &&
    w.last >= "2026-09-16" &&
    w.last < "2027-09-16" &&
    (w.visits === 3 ? w.completed === w.last : !w.completed)
  );
}

// Called after acceptance only. Keep each club's own dated evidence outside
// live career scouting. A partial visit never grants a completed report.
export function archiveCollege(l: League, p: Player) {
  if (!l.worldWatch?.length || p.worldOrigin?.league !== "NCAA" || !p.contract) return;
  const matches = listing(l, p);
  if (!matches) return;
  const rows = l.worldWatch.filter(matches);
  if (!rows.length) return;
  l.worldWatch = l.worldWatch.map((w) => {
    if (w.unavailable || !rows.includes(w)) return w;
    const { scout: _, ...record } = w;
    const unique = rows.filter((other) => other.club === w.club).length === 1;
    return {
      ...record,
      unavailable: true,
      ...(unique && observed(w, l.date) && { collegePlayer: p.id }),
    };
  });
}

export function collegeHistory(l: League, p: Player): Watch | undefined {
  if (!p.firstDeal && !p.contract) return;
  const rows = l.worldWatch?.filter((w) => w.club === l.user && w.collegePlayer === p.id);
  if (rows?.length !== 1) return;
  const [w] = rows;
  if (w.unavailable && observed(w, l.date) && listing(l, p)?.(w)) return w;
}
