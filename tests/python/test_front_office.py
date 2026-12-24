"""Front office rules, plus an export round trip when a disposable slot is supplied."""
from pathlib import Path
from types import SimpleNamespace
import os

import pytest

import adapter  # noqa: F401  (adds the vendored parser to the path)
import front_office as fo


def fake(**saved):
    return SimpleNamespace(original=lambda _, key: saved.get(key, 0), contract_status=lambda _: saved.get("status", 0))


EMPTY = {f"xf_id_{i}": fo.NONE for i in range(3)}
RULES = SimpleNamespace(minimum=850000, cap=104000000)


def test_ability_and_tier_match():
    doc = fake(**EMPTY)
    fo.check_abilities(doc, 0, {"xf_id_0": 0, "xf_tier_0": 3})
    for values in ({"xf_id_0": 0}, {"xf_tier_0": 1}, {"xf_id_0": 1, "xf_tier_0": 1, "xf_id_1": 1, "xf_tier_1": 2}):
        with pytest.raises(ValueError):
            fo.check_abilities(doc, 0, values)


def test_clause_sizes():
    result = fo.clause_values(fake(clause_teams_1=5), 0, [1, 2, 3, 4, 0], 1)
    assert [result[f"clause_{i}"] for i in range(1, 6)] == [1, 2, 3, 4, 0]
    assert [result[f"clause_teams_{i}"] for i in range(1, 6)] == [5, fo.DEFAULT_LIST, 0, 0, 0]
    for codes, start in (([5], 0), ([True], 0), ([0, 0], 9)):
        with pytest.raises(ValueError):
            fo.clause_values(fake(), 0, codes, start)


def test_extension():
    offer = fo.ExtensionOffer(salary=4000000, term=2, clauses=[4, 0])
    values = fo.extension_values(fake(term=1), 0, offer, 45000, RULES)
    assert (values["extension_salary"], values["extension_term"], values["clause_1"], values["clause_2"]) == (4000000, 2, 4, 0)
    assert "clause_0" not in values


@pytest.mark.parametrize("saved,offer", [
    (dict(term=2), dict(salary=4000000, term=2)),
    (dict(term=1, status=1), dict(salary=4000000, term=2)),
    (dict(term=1, extension_salary=1), dict(salary=4000000, term=2)),
    (dict(term=1), dict(salary=4000001, term=2)),
    (dict(term=1), dict(salary=500000, term=2)),
    (dict(term=1), dict(salary=105000000, term=2)),
    (dict(term=1), dict(salary=4000000, term=9)),
    (dict(term=1), dict(salary=4000000, term=2, clauses=[4])),
])
def test_extension_refusals(saved, offer):
    with pytest.raises(ValueError):
        fo.extension_values(fake(**saved), 0, fo.ExtensionOffer(**offer), 45000, RULES)


# --- Real save -----------------------------------------------------------------
# Separate several slots with ";". Cover a one-piece save and a split one, because the export path differs.
SLOTS = [s for s in os.getenv("BLUE_OFFICE_SLOT", "").split(";") if s]
slot_only = pytest.mark.skipif(not SLOTS, reason="needs a disposable franchise slot")


@pytest.fixture(scope="module", params=SLOTS or [None], ids=lambda s: Path(s).name if s else "no slot")
def saved(request):
    from adapter import read
    source = Path(request.param).resolve(strict=True)
    assert any(part.startswith("blueline-") for part in source.parts), "Use a disposable trial copy."
    docs = []
    league = read(source, capture=docs.append)
    return league, docs[0]


def export(saved, root, lead, **request):
    from adapter import read
    from editor import Edit, Editor
    league, doc = saved
    editor = Editor()
    editor.bind(doc, league.version, league)
    base = dict(offset=lead.offset, playerId=lead.playerId, version=league.version, **request)
    review = editor.handle("preview", Edit(**base), root)
    assert review["ticket"] and review["changes"]
    result = editor.handle("export", Edit(**base, ticket=review["ticket"]), root)
    docs = []
    return read(Path(result["folder"]), capture=docs.append), docs[0]


def changed(before, after):
    old = {p.offset: p for p in before.players}
    return {p.offset for p in after.players if p != old[p.offset]}


def level(league, club):
    return [p for p in league.players if p.team == club and p.owner == club and p.statusCode == 0]


@slot_only
def test_extension_round_trip(saved, tmp_path):
    league, _ = saved
    p = next(p for p in level(league, league.controlledTeam) if p.term == 1 and p.file.extension is None)
    after, _ = export(saved, tmp_path, p, offer=dict(salary=4000000, term=2, clauses=[4, 0]))
    new = next(x for x in after.players if x.offset == p.offset)
    assert (new.file.extension.salary, new.file.extension.term, new.file.extensionClauses) == (4000000, 2, [4, 0])
    assert changed(league, after) == {p.offset}


@slot_only
def test_trade_round_trip(saved, tmp_path):
    league, _ = saved
    home = league.controlledTeam
    away = next(r.team for r in league.overview.season.records if r.team != home)
    dressed = {r.playerId for r in league.office.lines if r.slots}
    scratch = lambda club: next(p for p in level(league, club) if p.playerId not in dressed and p.position != "G")
    a, b = scratch(home), scratch(away)
    pick = next(p for p in league.office.picks if p.owner == home and p.round == 7)
    after, doc = export(saved, tmp_path, a, trade=dict(clubs=[home, away], players=[[a.offset], [b.offset]], picks=[[pick.row], []]))
    new = {p.offset: p for p in after.players}
    assert (new[a.offset].team, new[a.offset].owner, new[b.offset].team, new[b.offset].owner) == (away, away, home, home)
    assert next(p.owner for p in after.office.picks if p.row == pick.row) == away
    assert changed(league, after) == {a.offset, b.offset}
    assert doc.registered_team(a.offset) == away


@slot_only
def test_lines_round_trip(saved, tmp_path):
    league, _ = saved
    club = league.controlledTeam
    slots = {s: r.playerId for r in league.office.lines if r.team == club for s in r.slots}
    lead = next(p for p in league.players if p.playerId == slots["l1lw"])
    after, _ = export(saved, tmp_path, lead, lines=dict(team=club, slots={"l1lw": slots["l3lw"], "l3lw": slots["l1lw"]}))
    now = {s: r.playerId for r in after.office.lines if r.team == club for s in r.slots}
    assert (now["l1lw"], now["l3lw"]) == (slots["l3lw"], slots["l1lw"])
    assert {s for s in slots if now[s] != slots[s]} == {"l1lw", "l3lw"}
    assert changed(league, after) == set()


@slot_only
def test_ability_round_trip(saved, tmp_path):
    league, _ = saved
    p = next(p for p in level(league, league.controlledTeam) if p.position != "G" and p.file.abilities == [])
    after, _ = export(saved, tmp_path, p, values=dict(xf_id_0=0, xf_tier_0=3))
    new = next(x for x in after.players if x.offset == p.offset)
    assert [(a.name, a.tier) for a in new.file.abilities] == [("Wheels", 3)]


@slot_only
def test_clause_round_trip(saved, tmp_path):
    league, _ = saved
    p = next(p for p in level(league, league.controlledTeam) if p.position != "G")
    code = 0 if p.file.clauses[0] else 4
    after, _ = export(saved, tmp_path, p, values=dict(clause_0=code))
    assert next(x for x in after.players if x.offset == p.offset).file.clauses[0] == code
    assert changed(league, after) == {p.offset}
