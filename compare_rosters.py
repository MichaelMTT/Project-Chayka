"""Read-only comparison of a proposed NHL/AHL move with a later manual save."""
import argparse
import json
from pathlib import Path

from adapter import read
from editor import Target
from roster_checks import preflight, verify_clubs


def compare_move(old, new, source, later, player_id):
    if old.controlledTeam is None or (old.controlledTeam, old.overview.affiliate) != (
            new.controlledTeam, new.overview.affiliate):
        raise ValueError("Choose checkpoints for the same organization.")
    a, b = old.overview.simulationDate, new.overview.simulationDate
    if not a or not b or b < a:
        raise ValueError("Check the save dates and order.")
    players = []
    for league in (old, new):
        matches = [p for p in league.players if p.playerId == player_id]
        if len(matches) != 1 or player_id <= 0:
            raise ValueError("Choose one unambiguous player ID.")
        players.append(matches[0])
    before, after = players
    if not before.bio.birth or (before.name, before.bio.birth, before.owner) != (
            after.name, after.bio.birth, after.owner):
        raise ValueError("The player identity or owner changed.")
    target = Target(offset=before.offset, playerId=player_id, values={"roster_team": after.team})
    staged, review = preflight(source, [target])
    verify_clubs(staged, later)
    source.check_source()
    later.check_source()
    return {"matched": True, "scope": "Both clubs, player IDs and jersey numbers only",
            "changes": review["changes"], "registrations": review["registrations"],
            "reviewOnly": review["reviewOnly"]}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("before", type=Path)
    parser.add_argument("after", type=Path)
    parser.add_argument("player_id", type=int)
    args = parser.parse_args()
    docs = []
    old = read(args.before, docs.append)
    new = read(args.after, docs.append)
    print(json.dumps(compare_move(old, new, *docs, args.player_id), indent=2))
