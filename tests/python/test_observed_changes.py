from datetime import date
from types import SimpleNamespace as NS

import pytest
from observed_changes import compare_changes


def player(**updates):
    data = dict(playerId=825, name="Stephen Halliday", bio=NS(birth=date(2002,1,1)),
                position="C", team=34, statusCode=0, salary=900000, term=2,
                typeCode=1, injury=None, offset=10)
    return NS(**{**data, **updates})


def compare(old, new):
    def league(ps):
        return NS(players=ps, teams={34:"Belleville",20:"Ottawa"})
    return compare_changes(league(old), league(new))


def test_observed_move_and_contract_across_offsets():
    result = compare([player()], [player(offset=500,team=20,salary=905000,term=3,typeCode=0)])
    assert [(r.field,r.before,r.after) for r in result] == [
        ("Club","Belleville","Ottawa"), ("Salary","$900,000","$905,000"),
        ("Years left","2","3"), ("Contract type","Two-way","One-way")]
    assert all((r.playerId,r.oldTeam,r.newTeam)==(825,34,20) for r in result)


def test_health_ignores_daily_countdown():
    injury = dict(kind=4,severity=2,start=date(2026,10,1),back=date(2026,10,9))
    hurt = player(injury=NS(**injury,days=8))
    later = player(injury=NS(**injury,days=6))
    assert compare([player()],[hurt])[0].field=="Injury recorded"
    assert compare([hurt],[later])==[]
    later.injury.back=None
    assert compare([hurt],[later])[0].field=="Injury updated"
    assert compare([later],[player()])[0].field=="Injury cleared"


def test_signed_status_and_unknown_terms():
    assert [r.field for r in compare([player()],[player(statusCode=1,term=0,salary=0)])]==["Signed status"]
    assert compare([player()],[player(term=0,salary=0,typeCode=255)])==[]


@pytest.mark.parametrize("change",["identity","duplicate","unknown","unmatched"])
def test_uncertain_movement(change):
    old,new=[player()],[player(team=20)]
    if change=="identity": new[0].name="Changed"
    if change=="duplicate": old.append(player())
    if change=="unknown": new[0].bio.birth=None
    if change=="unmatched": new[0].playerId=12
    assert compare(old,new)==[]
