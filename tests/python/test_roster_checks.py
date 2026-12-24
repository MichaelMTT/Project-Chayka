from types import SimpleNamespace as Obj
import struct

import pytest

import editor
import roster_checks as checks


@pytest.fixture
def clubs(monkeypatch):
    monkeypatch.setattr(checks, "annual_estimate", lambda d, team: state.payroll)
    monkeypatch.setattr(checks, "live_rows", lambda d: {1:(0, b"row"), 2:(1, b"row")})
    stream = bytearray(500)
    struct.pack_into("<H", stream, 140, 1)
    struct.pack_into("<H", stream, 340, 2)
    state = Obj(affiliate=3, capEnabled=True, floor=50, cap=100, payroll=75)
    monkeypatch.setattr(checks, "overview", lambda _: (2, state))
    monkeypatch.setattr(checks, "registrations", lambda d, teams: d.registry.copy())
    doc = Obj(players={0: Obj(full_name="A"), 200: Obj(full_name="B")},
              registry={1: (3, 9), 2: (2, 11)}, pending={}, stream=stream,
              team_ids=lambda off: (3 if off == 0 else 2, 2),
              contract_status=lambda _: 0, original=lambda *_: 0,
              team_name=str, roster_system=lambda _: (2, 3),
              payroll_plan=lambda: [], check_source=lambda: None)
    doc.roster_table = lambda: Obj(fields={})
    doc.roster_plan = lambda: Obj(player_values={
        0: dict(roster_team=2, roster_number=9),
        200: dict(roster_team=3, roster_number=11)})
    up = editor.Target(offset=0, playerId=1, values={"roster_team": 2})
    down = editor.Target(offset=200, playerId=2, values={"roster_team": 3})
    return doc, state, up, down


def test_swap_cannot_be_exported(clubs):
    doc, _, up, down = clubs
    session = editor.Editor()
    session.bind(doc, "now")
    req = editor.Edit(offset=0, playerId=1, version="now", mode="roster", batch=[up,down])
    result = session.handle("preview", req, None)
    assert result["ticket"] is None and "waiver" in result["reviewOnly"][0]
    assert len(result["changes"]) == 2 and doc.pending == {}
    with pytest.raises(ValueError, match="Review"):
        session.handle("export", req, None)
    with pytest.raises(ValueError, match="Snapshot"):
        session.handle("preview", req.model_copy(update={"version": "old"}), None)


@pytest.mark.parametrize("issue", ["injury", "registration", "contract", "affiliate", "owner"])
def test_per_player_failures(clubs, issue):
    doc, _, up, _ = clubs
    if issue == "injury": doc.original = lambda *_: 1
    if issue == "registration": doc.registry.clear()
    if issue == "contract": doc.contract_status = lambda _: 1
    if issue == "affiliate": up.values["roster_team"] = 5
    if issue == "owner": doc.team_ids = lambda _: (3, 8)
    with pytest.raises(ValueError, match="^A "):
        checks.preflight(doc, [up])
    assert not doc.pending


def test_recall_and_constraints(clubs):
    doc, state, up, _ = clubs
    assert not checks.preflight(doc, [up])[1]["reviewOnly"]
    state.payroll = None
    assert checks.preflight(doc, [up])[1]["reviewOnly"]
    state.payroll = 101
    assert "cap range" in checks.preflight(doc, [up])[1]["reviewOnly"][0]
    assert checks.conflicts({1:(2,7), 2:(2,7)}, 2)
    assert checks.conflicts({i:(2,i) for i in range(1,25)}, 2)
    with pytest.raises(ValueError, match="twice"):
        checks.preflight(doc, [up, up])


def test_verify_both_clubs(clubs):
    doc, _, up, down = clubs
    staged, _ = checks.preflight(doc, [up, down])
    decoded = Obj(registry={1:(2,9), 2:(3,11)})
    checks.verify_clubs(staged, decoded)
    decoded.registry[2] = (3,22)
    with pytest.raises(ValueError, match="registrations"):
        checks.verify_clubs(staged, decoded)

def test_annual_estimate_requires_verified_formula(monkeypatch):
    doc = Obj()
    monkeypatch.setattr(checks, "verified_teams", lambda d: {2})
    monkeypatch.setattr(checks, "totals", lambda d, state: {2: 99})
    assert checks.annual_estimate(doc, 2) == 99
    assert checks.annual_estimate(doc, 3) is None


def test_injured_teammate_stays_registered(clubs):
    doc, _, up, _ = clubs
    doc.original = lambda off, key: int(off == 200 and key == "injury_type")
    _, report = checks.preflight(doc, [up])
    assert report["registrations"] == [
        dict(club="2", injured=["B"], before=1, after=2),
        dict(club="3", injured=[], before=1, after=0)]


def test_observed_move_requires_identity_and_matches_both_clubs(clubs):
    from compare_rosters import compare_move
    doc, _, _, _ = clubs
    overview = Obj(affiliate=3, simulationDate="2026-11-02")
    def league(team, name="A"):
        p = Obj(playerId=1, name=name, bio=Obj(birth="2000-01-01"), offset=0, team=team, owner=2)
        return Obj(controlledTeam=2, overview=overview, players=[p])
    doc.roster_plan = lambda: Obj(player_values={0: dict(roster_team=2, roster_number=9)})
    later = Obj(registry={1:(2,9), 2:(2,11)}, check_source=lambda: None)
    assert compare_move(league(3), league(2), doc, later, 1)["matched"]
    with pytest.raises(ValueError, match="identity"):
        compare_move(league(3), league(2, "Other"), doc, later, 1)
    later.registry[2]=(2,13)
    with pytest.raises(ValueError, match="registrations"):
        compare_move(league(3), league(2), doc, later, 1)


def test_secondary_roster_differences_are_reported_independently():
    from compare_rosters import row_differences
    expected = {1: {"dXSB": 20, "sVRt": 34, "flag": 0}, 2: {"flag": 0}}
    assert row_differences(expected, expected) == []
    actual = {**expected, 2: {"flag": 1}}
    assert row_differences(expected, actual) == [
        dict(playerId=2, field="flag", planned=0, observed=1)]
    with pytest.raises(ValueError, match="layouts"):
        row_differences(expected, {**actual, 2: {"other": 1}})
    with pytest.raises(ValueError, match="sets"):
        row_differences(expected, {1: expected[1]})


def test_unmapped_roster_data_blocks_ticket(clubs):
    doc, _, up, _ = clubs
    doc.roster_table = lambda: Obj(fields={
        "sVRt": Obj(read_int=lambda row: 9),
        "toWX": Obj(read_int=lambda row: 820),
        "JykA": Obj(read_int=lambda row: 1),
        "unused": Obj(read_int=lambda row: 0),
    })
    assert checks.cleared_fields(doc, [up]) == {0: ["JykA"]}
    session = editor.Editor()
    session.bind(doc, "v")
    req = editor.Edit(offset=0, playerId=1, version="v", mode="roster", batch=[up])
    review = session.handle("preview", req, None)
    assert review["ticket"] is None and "unverified roster" in review["reviewOnly"][0]
    assert not doc.pending
