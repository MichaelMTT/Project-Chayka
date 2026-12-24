"""Read-only validator for the schema 1 organization draft in PR #6."""
from collections import defaultdict
from pathlib import Path
import argparse
import json

from adapter import read

EVEN = {f"F{i} {p}": p for i in range(1, 5) for p in ("LW", "C", "RW")}
EVEN.update({f"D{i} {p}": p for i in range(1, 4) for p in ("LD", "RD")})
EVEN.update({"Starter G": "G", "Backup G": "G"})
SPECIAL = {f"PP{i} {p}": p for i in (1, 2) for p in ("LW", "C", "RW", "LD", "RD")}
SPECIAL.update({f"PK{i} {p}": p for i in (1, 2) for p in ("F1", "F2", "LD", "RD")})
SPECIAL.update({"3-on-3 F1": "F1", "3-on-3 F2": "F2", "3-on-3 D": "D",
                "Extra attacker": "skater"})
SCRATCH = {f"Scratch {i}" for i in range(1, 9)}


def key(player):
    birth = player.bio.birth.isoformat() if player.bio.birth else None
    return json.dumps([player.playerId, birth, None if player.playerId > 0 else player.name],
                      separators=(",", ":"), ensure_ascii=False)


def fits(position, role):
    if role in ("F1", "F2"):
        return position in ("LW", "RW", "C")
    if role == "D":
        return position in ("LD", "RD")
    if role == "skater":
        return position in ("LW", "RW", "C", "LD", "RD")
    return position == role


def board_issues(lines, team, players, parent):
    if team is None:
        return ["Unverified club"]
    if not isinstance(lines, dict) or set(lines) - EVEN.keys() - SPECIAL.keys() - SCRATCH:
        return ["Invalid lineup or unknown slot"]
    if any(not isinstance(k, str) or len(k) > 384 for k in lines.values()):
        return ["Invalid player key"]
    errors = []
    seen = defaultdict(set)
    for slot in EVEN:
        if slot not in lines:
            errors.append(f"{slot} missing")
    for slot, k in lines.items():
        candidates = players.get(k, [])
        if len(candidates) != 1:
            errors.append(f"{slot} missing or ambiguous player")
            continue
        p = candidates[0]
        if p.team != team or p.owner != parent or p.statusCode != 0 or p.term <= 0:
            errors.append(f"{slot} wrong club or unsigned")
        if slot not in SCRATCH:
            if p.injury:
                errors.append(f"{slot} injured")
            if not fits(p.position, EVEN.get(slot) or SPECIAL[slot]):
                errors.append(f"{slot} position mismatch")
        unit = slot.split()[0] if slot in SPECIAL else "primary"
        if k in seen[unit]:
            errors.append(f"{slot} duplicate assignment")
        seen[unit].add(k)
    dressed = {lines[s] for s in EVEN if s in lines and EVEN[s] != "G"}
    for slot in SPECIAL:
        if slot in lines and lines[slot] not in dressed:
            errors.append(f"{slot} requires a dressed skater")
    for unit in ("PP1", "PP2", "PK1", "PK2", "3-on-3"):
        slots = {s for s in SPECIAL if s.startswith(unit + " ")}
        if slots.intersection(lines) and slots.difference(lines):
            errors.append(f"{unit} incomplete")
    return errors


def validate(league, draft):
    if (not isinstance(draft, dict) or type(draft.get("schema")) is not int
            or draft["schema"] != 1 or type(draft.get("team")) is not int
            or draft["team"] != league.controlledTeam or draft.get("revision") != league.version
            or not isinstance(draft.get("boards"), dict) or set(draft["boards"]) != {"NHL", "AHL"}):
        raise ValueError("Check draft version, revision, organization and boards.")
    for field in ("name", "career"):
        value = draft.get(field)
        if not isinstance(value, str) or not value.strip() or value != value.strip() or len(value) > 60:
            raise ValueError("Expected a named draft and career.")
    players = defaultdict(list)
    for player in league.players:
        players[key(player)].append(player)
    return {label: board_issues(draft["boards"][label], team, players, league.controlledTeam)
            for label, team in (("NHL", league.controlledTeam), ("AHL", league.overview.affiliate))}


def parse_draft(raw):
    if len(raw.encode("utf-8")) > 65536:
        raise ValueError("Draft exceeds 64 KiB.")

    def unique_pairs(pairs):
        if len(dict(pairs)) != len(pairs):
            raise ValueError("Duplicate field in lineup draft.")
        return dict(pairs)

    try:
        return json.loads(raw, object_pairs_hook=unique_pairs)
    except (json.JSONDecodeError, RecursionError) as exc:
        raise ValueError("Choose a valid line-plan JSON export.") from exc


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("slot", type=Path)
    parser.add_argument("proposal", type=Path)
    args = parser.parse_args()
    with args.proposal.open("rb") as stream:
        raw = stream.read(65537)
    if len(raw) > 65536:
        parser.error("Draft exceeds 64 KiB.")
    result = validate(read(args.slot), parse_draft(raw.decode("utf-8-sig")))
    print(json.dumps(result, indent=2))
    raise SystemExit(int(any(result.values())))
