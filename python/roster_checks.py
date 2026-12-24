"""Validate the final roster, never an intermediate half of a swap."""
from collections import Counter
from copy import copy
import struct

from franchise import overview
from nhl27_rosters import live_rows
from nhl27_payroll import verified_teams, totals, effective_state


def annual_estimate(doc, parent):
    # The stored payroll may be prorated. Use annual contributions only when
    # the original club has a verified payroll formula.
    if parent not in verified_teams(doc):
        return None
    return totals(doc, effective_state).get(parent)


def registrations(doc, clubs):
    table = doc.roster_table()
    result = {}
    for pid, (_, row) in live_rows(doc).items():
        team = table.fields["dXSB"].read_int(row)
        if team in clubs:
            result[pid] = (team, table.fields["sVRt"].read_int(row))
    return result


def conflicts(final, parent):
    reasons = []
    if any(count > 1 for count in Counter(final.values()).values()):
        reasons.append("Duplicate jersey number in the proposed roster.")
    counts = Counter(team for team, _ in final.values())
    if max(counts.values(), default=0) > 40:
        reasons.append("A club exceeds the 40 stored roster slots.")
    if counts[parent] > 23:
        reasons.append("More than 23 NHL registrations. Confirm seasonal limits in game.")
    return reasons


def registration_summary(doc, before, after, clubs):
    injuries = {team: [] for team in clubs}
    for off, player in doc.players.items():
        pid = struct.unpack_from("<H", doc.stream, off + 0x8C)[0]
        if pid not in before:
            continue
        team = before[pid][0]
        if doc.team_ids(off)[0] != team:
            continue
        if doc.original(off, "injury_type") or doc.original(off, "injury_date"):
            injuries[team].append(player.full_name)
    return [dict(club=doc.team_name(team), injured=sorted(injuries[team]),
                 before=sum(t == team for t, _ in before.values()),
                 after=sum(t == team for t, _ in after.values())) for team in clubs]


def cleared_fields(doc, batch):
    # The native planner starts each transferred row from zero and populates
    # only the player, club, role, jersey and roster order fields.
    preserved = {"XSWT", "dXSB", "QgFs", "sVRt", "toWX"}
    table = doc.roster_table()
    rows = live_rows(doc)
    result = {}
    for player in batch:
        _, raw = rows[player.playerId]
        changed = sorted(name for name, field in table.fields.items()
                         if name not in preserved and field.read_int(raw) != 0)
        if changed:
            result[player.offset] = changed
    return result


def preflight(doc, batch):
    parent, state = overview(doc)
    farm = state.affiliate
    if parent is None or farm is None or doc.roster_system(parent) != (parent, farm):
        raise ValueError("Cannot verify the controlled NHL club and affiliate.")
    if len({r.playerId for r in batch}) != len(batch):
        raise ValueError("A player appears twice in the roster request.")
    baseline = registrations(doc, (parent, farm))
    issues, notices, changes = [], [], []
    staged = copy(doc)
    staged.pending = {}
    for row in batch:
        off = row.offset
        if off not in doc.players or struct.unpack_from("<H", doc.stream, off+0x8C)[0] != row.playerId:
            raise ValueError("Player no longer matches this snapshot.")
        name = doc.players[off].full_name
        team, owner = doc.team_ids(off)
        target = row.values.get("roster_team")
        if (set(row.values) != {"roster_team"} or type(target) is not int
                or {team, target} != {parent, farm}):
            issues.append(f"{name} must move between the controlled club and its affiliate.")
            continue
        if owner != parent or doc.contract_status(off) != 0:
            issues.append(f"{name} lacks a signed contract with this organization.")
        if baseline.get(row.playerId, (None,))[0] != team:
            issues.append(f"{name} has no matching registration.")
        if doc.original(off, "injury_type") or doc.original(off, "injury_date"):
            issues.append(f"{name} has an injury record. Resolve it in game.")
        if target == farm:
            notices.append(f"{name} needs an in-game waiver eligibility check.")
        staged.pending[off, "roster_team"] = target
        changes.append(dict(player=name, label="Assignment", before=doc.team_name(team),
                            after=doc.team_name(target)))
    if issues:
        raise ValueError(" ".join(issues))
    for off, fields in cleared_fields(doc, batch).items():
        name = doc.players[off].full_name
        notices.append(f"Moving {name} would clear {len(fields)} unverified roster fields. "
                       "Complete this move in game.")
    plan = staged.roster_plan()
    final = baseline.copy()
    for row, change in zip(batch, changes):
        values = plan.player_values[row.offset]
        number = values["roster_number"]
        final[row.playerId] = (values["roster_team"], number)
        change["after"] += f" · #{number}"
    notices.extend(conflicts(final, parent))
    payroll = staged.payroll_plan()
    if state.capEnabled is not False:
        projected = annual_estimate(staged, parent)
        if state.capEnabled is None or None in (state.floor, state.cap, projected):
            notices.append("Cap eligibility is unavailable.")
        elif not state.floor <= projected <= state.cap:
            notices.append("Estimated annual commitments fall outside the stored cap range.")
    review = dict(changes=changes, payroll=len(payroll), base=0, growth=0, mirrors=0,
                  registrations=registration_summary(doc, baseline, final, (parent, farm)),
                  reviewOnly=notices)
    return staged, review


def verify_clubs(doc, decoded):
    parent, farm = doc.roster_system(next(v for (_, k), v in doc.pending.items() if k == "roster_team"))
    expected = registrations(doc, (parent, farm))
    for off, values in doc.roster_plan().player_values.items():
        pid = struct.unpack_from("<H", doc.stream, off+0x8C)[0]
        expected[pid] = values["roster_team"], values["roster_number"]
    if expected != registrations(decoded, (parent, farm)):
        raise ValueError("Reopened club registrations or jersey numbers differ from the plan.")
