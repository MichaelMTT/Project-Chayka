"""Observations between snapshots. No assumptions about trades, waivers or exact event dates."""
from typing import Literal
from pydantic import BaseModel

from progression import matched_players


class ObservedChange(BaseModel):
    playerId: int
    name: str
    oldTeam: int
    newTeam: int
    field: Literal["Club", "Signed status", "Salary", "Years left", "Contract type",
                   "Injury recorded", "Injury cleared", "Injury updated"]
    before: str
    after: str


def health(record):
    if record is None:
        return "No injury recorded"
    details = [f"Type {record.kind}", f"severity {record.severity}"]
    if record.start:
        details.append(f"since {record.start}")
    if record.back:
        details.append(f"return {record.back}")
    return ", ".join(details)


def compare_changes(previous, current):
    events = []
    types = {0: "One-way", 1: "Two-way"}
    for old, p in matched_players(previous, current):
        def add(field, before, after):
            events.append(ObservedChange(playerId=p.playerId, name=p.name, oldTeam=old.team,
                          newTeam=p.team, field=field, before=before, after=after))

        if old.team != p.team:
            add("Club", previous.teams.get(old.team, f"Club {old.team}"),
                current.teams.get(p.team, f"Club {p.team}"))
        if (old.statusCode == 0) != (p.statusCode == 0):
            add("Signed status", "Signed" if old.statusCode == 0 else "No signed record",
                "Signed" if p.statusCode == 0 else "No signed record")
        if old.statusCode == p.statusCode == 0:
            if old.salary != p.salary and min(old.salary, p.salary) > 0:
                add("Salary", f"${old.salary:,}", f"${p.salary:,}")
            if old.term != p.term and min(old.term, p.term) > 0:
                add("Years left", str(old.term), str(p.term))
            if old.typeCode != p.typeCode and {old.typeCode, p.typeCode} <= types.keys():
                add("Contract type", types[old.typeCode], types[p.typeCode])
        before, after = health(old.injury), health(p.injury)
        if before != after:
            label = ("Injury recorded" if old.injury is None else
                     "Injury cleared" if p.injury is None else "Injury updated")
            add(label, before, after)
    return events
