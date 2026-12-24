from types import SimpleNamespace as Obj
import pytest
from lineup_validation import EVEN, key, validate


@pytest.fixture
def draft():
    league = Obj(controlledTeam=20, overview=Obj(affiliate=34), version="v", players=[])
    plan = dict(schema=1, name="Opening", career="Ottawa", revision="v", team=20, boards={})
    for club, team in (("NHL",20), ("AHL",34)):
        lines = plan["boards"][club] = {}
        for slot, position in {**EVEN, "Scratch 1":"C"}.items():
            p = Obj(playerId=len(league.players)+1, position=position, team=team,
                    bio=Obj(birth=None), owner=20, term=1, statusCode=0, injury=None)
            league.players.append(p)
            lines[slot] = key(p)
        for i in (1,2):
            for role in ("LW","C","RW","LD","RD"):
                lines[f"PP{i} {role}"] = lines[("D1 " if role.endswith("D") else "F1 ") + role]
        for role, source in zip(("F1","F2","LD","RD"),("F1 LW","F1 C","D1 LD","D1 RD")):
            lines["PK1 "+role] = lines[source]
    return league, plan


def test_special_reuse(draft):
    assert validate(*draft) == {"NHL":[], "AHL":[]}


@pytest.mark.parametrize("slot,source,reason", [
    ("Starter G","Backup G","duplicate"), ("F2 LW","F1 LW","duplicate"),
    ("PP1 C","Scratch 1","dressed"), ("PK1 F2","F1 LW","duplicate"),
    ("Scratch 1","Starter G","duplicate"), ("Extra attacker","Starter G","position"),
    ("3-on-3 D","D1 LD","incomplete"), ("F1 C","F1 LW","position")])
def test_independent_units(draft, slot, source, reason):
    board = draft[1]["boards"]["AHL"]
    board[slot] = board[source]
    result = validate(*draft)
    assert not result["NHL"] and any(reason in e for e in result["AHL"])


def test_missing_injured_and_stale(draft):
    league, plan = draft
    league.players[0].injury = True
    league.players[1].team = 34
    del plan["boards"]["NHL"]["Backup G"]
    errors = str(validate(*draft))
    assert all(s in errors for s in ("injured","wrong club","missing"))
    plan["revision"] = "old"
    with pytest.raises(ValueError):
        validate(*draft)


def test_unsigned_and_wrong_owner(draft):
    league, plan = draft
    league.players[0].term = 0
    league.players[1].owner = 3
    assert len([s for s in validate(league,plan)["NHL"] if "unsigned" in s]) >= 2


def test_review_api_is_read_only_and_revision_bound(draft,monkeypatch):
    import json
    import service
    from editor import Editor
    from fastapi.testclient import TestClient
    league, plan = draft
    session = Editor()
    source = Obj(check_source=lambda:None)
    session.bind(source,league.version,league)
    marker = object()
    session.preview = marker
    monkeypatch.setattr(service,"token","test")
    monkeypatch.setattr(service,"editor",session)
    client = TestClient(service.app)
    def send(raw,version="v",auth="Bearer test"):
        return client.post("/lineup/review", json=dict(raw=raw,version=version),
                           headers={"Authorization":auth})
    raw=json.dumps(plan)
    assert send(raw,auth="").status_code==401
    assert send(raw,"wrong").status_code==409
    assert send(raw).json()["issues"]=={"NHL":[], "AHL":[]}
    for bad in ["x"*65537, '{"team":1,"team":2}', "[]", "{", json.dumps({**plan,"revision":"old"})]:
        assert send(bad).status_code==422
    def stale():
        raise ValueError("changed")
    source.check_source=stale
    assert send(raw).status_code==409
    assert session.preview is marker
