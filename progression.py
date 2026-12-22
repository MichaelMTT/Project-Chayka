"""Observed rating differences between adjacent imports, independent of save offsets."""
from collections import Counter
from pydantic import BaseModel


class RatingDelta(BaseModel):
    playerId: int
    field: str
    before: int
    after: int


class Progression(BaseModel):
    compared: int
    unmatched: int
    deltas: list[RatingDelta]


def matched_players(previous, current):
    old_counts = Counter(p.playerId for p in previous.players)
    new_counts = Counter(p.playerId for p in current.players)
    by_id = {p.playerId: p for p in previous.players}
    for p in current.players:
        pid = p.playerId
        old = by_id.get(pid)
        if (pid <= 0 or old_counts[pid] != 1 or new_counts[pid] != 1
                or not p.bio.birth or p.bio.birth != old.bio.birth or p.name != old.name
                or (old.position == "G") != (p.position == "G")):
            continue
        yield old, p


def compare_ratings(previous, current):
    result = Progression(compared=0, unmatched=len(current.players), deltas=[])
    for old, p in matched_players(previous, current):
        pid = p.playerId
        result.unmatched -= 1
        result.compared += 1
        before = {**old.bio.attributes, "Stored overall": old.bio.overall}
        after = {**p.bio.attributes, "Stored overall": p.bio.overall}
        for key in sorted(before.keys() & after.keys()):
            a, b = before[key], after[key]
            if a is not None and b is not None and a != b:
                result.deltas.append(RatingDelta(playerId=pid, field=key, before=a, after=b))
    return result
