import { clubName, clubOf } from "../franchise/core.mts";
import { declineInvitation, transferBlocker } from "../franchise/jobTransfer.mts";
import type { League } from "../franchise/types.mts";
import { Crest } from "../ui/parts";
import { act, askFirst, changeClub, useFranchise } from "../ui/store";

export function JobInvitation({ l }: { l: League }) {
  const busy = useFranchise((s) => s.busy);
  const offer = l.employment?.offer;
  if (!offer || offer.issued !== l.date || l.level) return null;
  const club = clubOf(l, offer.clubId),
    from = clubOf(l, l.user);
  const blocked = transferBlocker(l, offer.id);
  return (
    <section
      className="fx-actions"
      aria-label="GM invitation"
      style={{
        background: "var(--raised)",
        borderLeft: "4px solid var(--bl-accent)",
        padding: "0.7rem",
        flexWrap: "wrap",
      }}
    >
      <Crest club={club} size={42} />
      <div style={{ flex: "1 1 21rem", lineHeight: 1.35 }}>
        <strong>{clubName(club)} · GM opening</strong>
        <div>
          After finishing last and missing the playoffs, the owner wants a finalist to lead the
          rebuild. Decide today. Advancing keeps you with {from.short}.
        </div>
        {blocked && <div role="status">{blocked}</div>}
      </div>
      <button
        disabled={!!busy}
        onClick={() => act((current) => (current === l ? declineInvitation(l, offer.id) : current))}
      >
        Decline
      </button>
      <button
        className="primary"
        disabled={!!blocked || !!busy}
        onClick={() =>
          askFirst({
            text: `Leave ${clubName(from)} and join ${clubName(club)} at camp tomorrow? Your GM and career history continue. Club reports stay behind and staff permissions reset. A backup will be saved. Choose Continue from the main menu to resume.`,
            yes: "Accept job",
            run: () => changeClub(l, offer.id),
          })
        }
      >
        Review offer
      </button>
    </section>
  );
}
