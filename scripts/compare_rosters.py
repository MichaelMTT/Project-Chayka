"""Read-only comparison of a proposed NHL/AHL move with a later manual save."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "python"))

import argparse
import json
from pathlib import Path

from adapter import read
from editor import Target
from roster_checks import preflight, verify_clubs
from nhl_db_schema import tables


def club_rows(table, clubs):
    result = {}
    for index in table.active_indices():
        row = table.row(index)
        if table.fields["dXSB"].read_int(row) not in clubs:
            continue
        player_id = table.fields["XSWT"].read_int(row)
        if player_id in result:
            raise ValueError("Duplicate registration in comparison.")
        result[player_id] = {name: field.read_int(row) for name, field in table.fields.items()}
    return result


def row_differences(expected, actual):
    if expected.keys() != actual.keys():
        raise ValueError("Club player sets differ.")
    differences = []
    for pid in sorted(expected):
        left, right = expected[pid], actual[pid]
        if left.keys() != right.keys():
            raise ValueError("Roster field layouts differ.")
        for field in sorted(left):
            if left[field] != right[field]:
                differences.append(dict(playerId=pid, field=field, planned=left[field], observed=right[field]))
    return differences


def compare_fields(staged, later, clubs):
    planned = tables(staged.roster_plan().database, {"YQgr"})["YQgr"]
    return row_differences(club_rows(planned, clubs), club_rows(later.roster_table(), clubs))



def compare_move(old, new, source, later, player_id, *, audit_fields=False):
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
    audit = {}
    if audit_fields:
        differences = compare_fields(staged, later, (old.controlledTeam, old.overview.affiliate))
        audit = {"rowFieldsMatch": not differences, "rowDifferences": differences}
    return {**audit, "matched": True, "scope": "Both clubs, player IDs and jersey numbers only",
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
    print(json.dumps(compare_move(old, new, *docs, args.player_id, audit_fields=True), indent=2))
