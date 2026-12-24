from types import SimpleNamespace as NS
import struct

import pytest
import editor


@pytest.fixture
def club(monkeypatch):
    stream = bytearray(500)
    struct.pack_into("<H", stream, 140, 1)
    struct.pack_into("<H", stream, 340, 2)
    rules = NS(minimum=850000, cap=104000000, floor=76000000, capEnabled=True)
    monkeypatch.setattr(editor, "overview", lambda doc: (20, rules))
    doc = NS(players={0:NS(full_name="A"),200:NS(full_name="B")}, stream=stream,
             team_ids=lambda off: (20,20), team_league=lambda team:0,
             contract_status=lambda off:0, check_source=lambda:None, pending={})
    return doc,rules


def row(values, pid=1):
    return editor.Target(offset=(pid-1)*200, playerId=pid, values=values)


@pytest.mark.parametrize("values", [
    {}, {"salary":849999}, {"salary":845000}, {"salary":855001}, {"salary":104005000},
    {"salary":"900000"}, {"term":0}, {"term":9}, {"contract_type":2},
    {"salary":900000,"active_speed":90}, {"roster_team":34}])
def test_contract_bounds(club,values):
    with pytest.raises(ValueError):
        editor.validate_contract_batch(club[0],[row(values)])


def test_signed_same_club_only(club):
    doc,rules = club
    rows = [row({"term":8,"salary":855000}),row({"contract_type":1},2)]
    assert editor.validate_contract_batch(doc,rows)==(20,rules)
    with pytest.raises(ValueError,match="Duplicate"):
        editor.validate_contract_batch(doc,[rows[0],rows[0]])
    for pair in [(34,20),(10,10),(-1,-1)]:
        doc.team_ids = lambda off:(20,20) if off==0 else pair
        with pytest.raises(ValueError,match="signed"):
            editor.validate_contract_batch(doc,rows)
    doc.team_ids = lambda off:(20,20)
    doc.contract_status = lambda off:1
    with pytest.raises(ValueError,match="signed"):
        editor.validate_contract_batch(doc,rows)


@pytest.mark.parametrize("total,allowed",[(None,False),(75000000,False),(85000000,True),(105000000,False)])
def test_review_ticket_requires_verified_estimate(monkeypatch,club,total,allowed):
    doc,rules=club
    monkeypatch.setattr(editor, "annual_estimate", lambda doc,owner:total)
    monkeypatch.setattr(editor, "stage", lambda doc,off,values:dict(changes=[dict(label="Salary")]))
    session=editor.Editor()
    session.bind(doc,"v")
    req=editor.Edit(offset=0,playerId=1,version="v",mode="contracts",
                    batch=[row({"salary":900000}),row({"salary":950000},2)])
    review=session.handle("preview",req,None)
    assert bool(review["ticket"])==allowed
    assert len(review["changes"])==2
    if not allowed:
        assert review["reviewOnly"]
        with pytest.raises(ValueError,match="Review"):
            session.handle("export",req,None)
    assert not doc.pending
